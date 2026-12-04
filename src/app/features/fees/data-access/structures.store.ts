import { computed, effect, inject, untracked } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withState,
} from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { FeesApi } from './fees.api';
import {
  type ClassOption,
  type FeeHead,
  type FeeStructure,
  type InstallmentPlanInput,
  mergeLines,
} from './fees.models';

interface State {
  classes: ClassOption[];
  heads: FeeHead[];
  /** Every structure of the switcher year and branch, with lines and plans. */
  structures: FeeStructure[];
  /** Unsaved matrix amounts: `${classId}|${headId}` → minor units, or null to remove the line. */
  edits: Record<string, number | null>;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

export const cellKey = (classId: string, headId: string) => `${classId}|${headId}`;

/** /fees/setup/structures: the class × head matrix of class-default structures, plus category variants. */
export const StructuresStore = signalStore(
  withState<State>({
    classes: [],
    heads: [],
    structures: [],
    edits: {},
    loading: false,
    saving: false,
    error: null,
  }),
  withComputed((s, ctx = inject(TenantContext)) => ({
    /** Class → its default structure (no category). */
    byClass: computed(
      () =>
        new Map(
          s
            .structures()
            .filter((x) => !x.student_category)
            .map((x) => [x.class_id, x]),
        ),
    ),
    variants: computed(() =>
      s
        .structures()
        .filter((x) => x.student_category)
        .sort((a, b) => a.class_name.localeCompare(b.class_name, undefined, { numeric: true })),
    ),
    dirty: computed(() => Object.keys(s.edits()).length > 0),
    dirtyClasses: computed(() => new Set(Object.keys(s.edits()).map((k) => k.split('|')[0]))),
    readOnly: computed(() => ctx.academicYear()?.status === 'closed'),
    otherYears: computed(() => ctx.yearsForBranch().filter((y) => y.id !== ctx.academicYearId())),
  })),
  withMethods((store, api = inject(FeesApi), ctx = inject(TenantContext)) => ({
    async load(): Promise<void> {
      const year = ctx.academicYearId();
      const branch = ctx.branchId() ?? undefined;
      patchState(store, { loading: true, error: null, edits: {} });
      try {
        const [classes, heads, list] = await Promise.all([
          firstValueFrom(api.classes(branch)),
          firstValueFrom(api.heads()),
          year
            ? firstValueFrom(api.structures({ academic_year_id: year, branch_id: branch }))
            : Promise.resolve([]),
        ]);
        const structures = await Promise.all(list.map((x) => firstValueFrom(api.structure(x.id))));
        patchState(store, {
          classes: [...classes].sort((a, b) => a.sort - b.sort),
          heads,
          structures,
          loading: false,
        });
      } catch (e) {
        patchState(store, {
          loading: false,
          error: toProblem(e).detail ?? 'Could not load fee structures',
        });
      }
    },
  })),
  withMethods((store, api = inject(FeesApi), ctx = inject(TenantContext)) => ({
    /** The amount shown in a matrix cell: the unsaved edit, else the saved line. */
    amount(classId: string, headId: string): number | null {
      const k = cellKey(classId, headId);
      if (k in store.edits()) return store.edits()[k];
      return (
        store
          .byClass()
          .get(classId)
          ?.lines.find((l) => l.fee_head_id === headId)?.amount_minor ?? null
      );
    },

    setCell(classId: string, headId: string, minor: number | null): void {
      const k = cellKey(classId, headId);
      const saved =
        store
          .byClass()
          .get(classId)
          ?.lines.find((l) => l.fee_head_id === headId)?.amount_minor ?? null;
      const edits = { ...store.edits() };
      if (minor === saved) delete edits[k];
      else edits[k] = minor;
      patchState(store, { edits });
    },

    discard(): void {
      patchState(store, { edits: {} });
    },

    /** Saves every class with edits: replaces its lines, or creates its default structure. */
    async saveMatrix(): Promise<number> {
      const year = ctx.academicYear();
      const branch = ctx.branchId();
      if (!year || !branch) return 0;
      patchState(store, { saving: true });
      try {
        const byClass = new Map<string, Record<string, number | null>>();
        for (const [k, v] of Object.entries(store.edits())) {
          const [c, h] = k.split('|');
          byClass.set(c, { ...(byClass.get(c) ?? {}), [h]: v });
        }
        for (const [classId, amounts] of byClass) {
          const existing = store.byClass().get(classId);
          const lines = mergeLines(existing?.lines ?? [], amounts);
          if (existing) await firstValueFrom(api.replaceLines(existing.id, lines));
          else if (lines.length) {
            const cls = store.classes().find((c) => c.id === classId);
            await firstValueFrom(
              api.createStructure({
                branch_id: branch,
                academic_year_id: year.id,
                class_id: classId,
                name: `${cls?.name ?? 'Class'} ${year.name}`,
                lines,
              }),
            );
          }
        }
        await store.load();
        return byClass.size;
      } finally {
        patchState(store, { saving: false });
      }
    },

    /** Copies structures (with lines) from another year for classes/categories that have none yet. */
    async copyFrom(yearId: string): Promise<{ copied: number; skipped: number }> {
      const year = ctx.academicYear();
      const branch = ctx.branchId();
      if (!year || !branch) return { copied: 0, skipped: 0 };
      patchState(store, { saving: true });
      try {
        const source = await firstValueFrom(
          api.structures({ academic_year_id: yearId, branch_id: branch }),
        );
        const have = new Set(
          store.structures().map((s) => `${s.class_id}|${s.student_category ?? ''}`),
        );
        let copied = 0;
        let skipped = 0;
        for (const s of source) {
          if (have.has(`${s.class_id}|${s.student_category ?? ''}`)) {
            skipped++;
            continue;
          }
          const full = await firstValueFrom(api.structure(s.id));
          await firstValueFrom(
            api.createStructure({
              branch_id: branch,
              academic_year_id: year.id,
              class_id: s.class_id,
              ...(s.student_category ? { student_category: s.student_category } : {}),
              name: s.student_category ? s.name : `${s.class_name} ${year.name}`,
              is_active: s.is_active,
              lines: full.lines.map((l) => ({
                fee_head_id: l.fee_head_id,
                amount_minor: l.amount_minor,
                frequency: l.frequency,
                applicable_months: l.applicable_months,
                ...(l.due_day ? { due_day: l.due_day } : {}),
              })),
            }),
          );
          copied++;
        }
        await store.load();
        return { copied, skipped };
      } finally {
        patchState(store, { saving: false });
      }
    },

    /** Replaces one structure after a drawer saved it. */
    put(s: FeeStructure): void {
      const list = store.structures();
      patchState(store, {
        structures: list.some((x) => x.id === s.id)
          ? list.map((x) => (x.id === s.id ? s : x))
          : [...list, s],
      });
    },

    async refresh(id: string): Promise<void> {
      const s = await firstValueFrom(api.structure(id));
      const list = store.structures();
      patchState(store, { structures: list.map((x) => (x.id === id ? s : x)) });
    },

    async createVariant(classId: string, category: string, name: string): Promise<FeeStructure> {
      const base = store.byClass().get(classId);
      const s = await firstValueFrom(
        api.createStructure({
          branch_id: ctx.branchId()!,
          academic_year_id: ctx.academicYearId()!,
          class_id: classId,
          student_category: category,
          name,
          lines: (base?.lines ?? []).map((l) => ({
            fee_head_id: l.fee_head_id,
            amount_minor: l.amount_minor,
            frequency: l.frequency,
            applicable_months: l.applicable_months,
            ...(l.due_day ? { due_day: l.due_day } : {}),
          })),
        }),
      );
      patchState(store, { structures: [...store.structures(), s] });
      return s;
    },

    async remove(id: string): Promise<void> {
      await firstValueFrom(api.deleteStructure(id));
      patchState(store, { structures: store.structures().filter((x) => x.id !== id) });
    },

    async savePlan(
      structureId: string,
      planId: string | null,
      input: InstallmentPlanInput,
    ): Promise<void> {
      await firstValueFrom(api.savePlan(structureId, planId, input));
    },

    async deletePlan(id: string): Promise<void> {
      await firstValueFrom(api.deletePlan(id));
    },
  })),
  withHooks({
    onInit(store, ctx = inject(TenantContext)) {
      effect(() => {
        ctx.branchId();
        ctx.academicYearId();
        untracked(() => void store.load());
      });
    },
  }),
);
