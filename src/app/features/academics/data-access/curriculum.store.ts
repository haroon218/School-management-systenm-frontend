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
import { AcademicsApi } from './academics.api';
import {
  byClassOrder,
  checkCurriculum,
  toCurriculumInput,
  toRows,
  type CurriculumRow,
  type GroupRow,
  type SchoolClass,
  type Subject,
} from './academics.models';

interface State {
  classes: SchoolClass[];
  subjects: Subject[];
  classId: string | null;
  rows: CurriculumRow[];
  groups: GroupRow[];
  saved: string; // JSON of the last loaded/saved rows + groups (dirty check)
  loading: boolean;
  loadingClass: boolean;
  error: string | null;
}

const snapshot = (rows: CurriculumRow[], groups: GroupRow[]) => JSON.stringify({ rows, groups });

/** /academics/curriculum: one class's subjects for the switcher year, edited as a grid and saved as a whole. */
export const CurriculumStore = signalStore(
  withState<State>({
    classes: [],
    subjects: [],
    classId: null,
    rows: [],
    groups: [],
    saved: snapshot([], []),
    loading: false,
    loadingClass: false,
    error: null,
  }),
  withComputed((s, ctx = inject(TenantContext)) => ({
    cls: computed(() => s.classes().find((c) => c.id === s.classId()) ?? null),
    available: computed(() => {
      const used = new Set(s.rows().map((r) => r.subject_id));
      return s.subjects().filter((x) => !used.has(x.id));
    }),
    problems: computed(() => checkCurriculum(s.rows(), s.groups())),
    dirty: computed(() => snapshot(s.rows(), s.groups()) !== s.saved()),
    readOnly: computed(() => ctx.academicYear()?.status === 'closed'),
    totalPeriods: computed(() =>
      s.rows().reduce((n, r) => n + (/^\d+$/.test(r.periods.trim()) ? Number(r.periods) : 0), 0),
    ),
  })),
  withMethods((store, api = inject(AcademicsApi), ctx = inject(TenantContext)) => ({
    async loadClass(): Promise<void> {
      const classId = store.classId();
      const year = ctx.academicYearId();
      if (!classId || !year) {
        patchState(store, { rows: [], groups: [], saved: snapshot([], []) });
        return;
      }
      patchState(store, { loadingClass: true, error: null });
      try {
        const { rows, groups } = toRows(await firstValueFrom(api.curriculum(classId, year)));
        patchState(store, { rows, groups, saved: snapshot(rows, groups), loadingClass: false });
      } catch (e) {
        patchState(store, {
          loadingClass: false,
          error: toProblem(e).detail ?? 'Could not load the curriculum',
        });
      }
    },
  })),
  withMethods((store, api = inject(AcademicsApi), ctx = inject(TenantContext)) => ({
    async load(): Promise<void> {
      patchState(store, { loading: true, error: null });
      try {
        const [classes, subjects] = await Promise.all([
          firstValueFrom(api.classes(ctx.branchId() ?? undefined)),
          firstValueFrom(api.subjects()),
        ]);
        classes.sort(byClassOrder);
        const keep = classes.some((c) => c.id === store.classId());
        patchState(store, {
          classes,
          subjects,
          classId: keep ? store.classId() : (classes[0]?.id ?? null),
          loading: false,
        });
        await store.loadClass();
      } catch (e) {
        patchState(store, {
          loading: false,
          error: toProblem(e).detail ?? 'Could not load classes',
        });
      }
    },
  })),
  withMethods((store, api = inject(AcademicsApi), ctx = inject(TenantContext)) => ({
    async selectClass(id: string): Promise<void> {
      patchState(store, { classId: id });
      await store.loadClass();
    },

    discard(): void {
      const { rows, groups } = JSON.parse(store.saved()) as {
        rows: CurriculumRow[];
        groups: GroupRow[];
      };
      patchState(store, { rows, groups });
    },

    /** Replaces the unsaved rows with another class's curriculum (same year); the user still saves. */
    async copyFrom(sourceClassId: string): Promise<void> {
      const year = ctx.academicYearId();
      if (!year) return;
      patchState(store, { loadingClass: true, error: null });
      try {
        const { rows, groups } = toRows(await firstValueFrom(api.curriculum(sourceClassId, year)));
        patchState(store, { rows, groups, loadingClass: false });
      } catch (e) {
        patchState(store, {
          loadingClass: false,
          error: toProblem(e).detail ?? 'Could not copy the curriculum',
        });
      }
    },

    addSubjects(ids: string[]): void {
      const add = store
        .subjects()
        .filter((s) => ids.includes(s.id))
        .map<CurriculumRow>((s) => ({
          subject_id: s.id,
          subject_name: s.name,
          subject_code: s.code,
          periods: '',
          max: s.assessment_mode === 'marks' ? '100' : '',
          pass: s.assessment_mode === 'marks' ? '40' : '',
          optional: false,
          group: '',
        }));
      patchState(store, { rows: [...store.rows(), ...add] });
    },

    updateRow(i: number, patch: Partial<CurriculumRow>): void {
      patchState(store, { rows: store.rows().map((r, j) => (j === i ? { ...r, ...patch } : r)) });
    },

    removeRow(i: number): void {
      patchState(store, { rows: store.rows().filter((_, j) => j !== i) });
    },

    moveRow(i: number, by: -1 | 1): void {
      const rows = [...store.rows()];
      const j = i + by;
      if (j < 0 || j >= rows.length) return;
      [rows[i], rows[j]] = [rows[j], rows[i]];
      patchState(store, { rows });
    },

    addGroup(): void {
      const n = store.groups().length + 1;
      patchState(store, { groups: [...store.groups(), { name: `Group ${n}`, min: 1, max: 1 }] });
    },

    updateGroup(i: number, patch: Partial<GroupRow>): void {
      const old = store.groups()[i];
      const groups = store.groups().map((g, j) => (j === i ? { ...g, ...patch } : g));
      // Renaming a group carries its subjects along.
      const rows =
        patch.name !== undefined && patch.name !== old.name
          ? store.rows().map((r) => (r.group === old.name ? { ...r, group: patch.name! } : r))
          : store.rows();
      patchState(store, { groups, rows });
    },

    removeGroup(i: number): void {
      const name = store.groups()[i].name;
      patchState(store, {
        groups: store.groups().filter((_, j) => j !== i),
        rows: store.rows().map((r) => (r.group === name ? { ...r, group: '' } : r)),
      });
    },

    /** Throws the HTTP error for the caller. */
    async save(): Promise<void> {
      const classId = store.classId()!;
      const input = toCurriculumInput(ctx.academicYearId()!, store.rows(), store.groups());
      const { rows, groups } = toRows(await firstValueFrom(api.setCurriculum(classId, input)));
      patchState(store, { rows, groups, saved: snapshot(rows, groups) });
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
