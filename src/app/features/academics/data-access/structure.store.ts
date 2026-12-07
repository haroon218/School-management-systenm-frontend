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
import { AuthService } from '../../../core/auth/auth.service';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { AcademicsApi } from './academics.api';
import {
  byClassOrder,
  type ClassInput,
  type ClassLevel,
  type CloneResult,
  type RoomOption,
  type SchoolClass,
  type Section,
  type SectionInput,
  type Teacher,
} from './academics.models';

interface State {
  classes: SchoolClass[];
  sections: Section[];
  levels: ClassLevel[];
  rooms: RoomOption[];
  teachers: Teacher[];
  loading: boolean;
  error: string | null;
}

export interface ClassRow {
  cls: SchoolClass;
  sections: Section[];
  seats: number | null;
}

/** /academics/classes: the switcher branch's classes with their sections in the switcher year. */
export const StructureStore = signalStore(
  withState<State>({
    classes: [],
    sections: [],
    levels: [],
    rooms: [],
    teachers: [],
    loading: false,
    error: null,
  }),
  withComputed((s, ctx = inject(TenantContext)) => ({
    rows: computed<ClassRow[]>(() =>
      [...s.classes()].sort(byClassOrder).map((cls) => {
        const sections = s
          .sections()
          .filter((x) => x.class_id === cls.id)
          .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
        const caps = sections.map((x) => x.capacity);
        return {
          cls,
          sections,
          seats:
            caps.length && caps.every((c) => c !== null) ? caps.reduce((a, b) => a! + b!, 0) : null,
        };
      }),
    ),
    readOnly: computed(() => ctx.academicYear()?.status === 'closed'),
    teacherName: computed(() => new Map(s.teachers().map((t) => [t.id, t.full_name]))),
    /** Other years of this branch to copy the structure from. */
    sourceYears: computed(() => ctx.yearsForBranch().filter((y) => y.id !== ctx.academicYearId())),
  })),
  withMethods(
    (
      store,
      api = inject(AcademicsApi),
      ctx = inject(TenantContext),
      auth = inject(AuthService),
    ) => ({
      async load(): Promise<void> {
        const branch = ctx.branchId() ?? undefined;
        const year = ctx.academicYearId() ?? undefined;
        patchState(store, { loading: true, error: null });
        try {
          const [classes, sections, levels, rooms] = await Promise.all([
            firstValueFrom(api.classes(branch)),
            year ? firstValueFrom(api.sections(year, branch)) : Promise.resolve([]),
            firstValueFrom(api.levels()),
            firstValueFrom(api.rooms(branch)).catch(() => [] as RoomOption[]),
          ]);
          patchState(store, { classes, sections, levels, rooms, loading: false });
        } catch (e) {
          patchState(store, {
            loading: false,
            error: toProblem(e).detail ?? 'Could not load classes',
          });
          return;
        }
        // Teacher names are optional (needs hr.employee.view); the page works without them.
        if (!auth.canAny(['hr.employee.view'])) {
          patchState(store, { teachers: [] });
          return;
        }
        try {
          patchState(store, { teachers: await firstValueFrom(api.teachers(branch)) });
        } catch {
          patchState(store, { teachers: [] });
        }
      },
    }),
  ),
  withMethods((store, api = inject(AcademicsApi), ctx = inject(TenantContext)) => ({
    /** These throw the HTTP error for the caller (drawers show it inline). */
    async saveClass(id: string | null, input: Partial<ClassInput>): Promise<void> {
      const saved = await firstValueFrom(
        api.saveClass(id, id ? input : { ...input, branch_id: ctx.branchId()! }),
      );
      const level = store.levels().find((l) => l.id === saved.class_level_id)?.name;
      const next = { ...saved, level_name: level };
      patchState(store, {
        classes: id
          ? store.classes().map((c) => (c.id === id ? next : c))
          : [...store.classes(), next],
        sections: id
          ? store.sections().map((s) => (s.class_id === id ? { ...s, class_name: saved.name } : s))
          : store.sections(),
      });
    },

    async deleteClass(id: string): Promise<void> {
      await firstValueFrom(api.deleteClass(id));
      patchState(store, { classes: store.classes().filter((c) => c.id !== id) });
    },

    async saveSection(id: string | null, input: Partial<SectionInput>): Promise<Section> {
      const saved = await firstValueFrom(
        api.saveSection(id, id ? input : { ...input, academic_year_id: ctx.academicYearId()! }),
      );
      const exists = store.sections().some((s) => s.id === saved.id);
      patchState(store, {
        sections: exists
          ? store.sections().map((s) => (s.id === saved.id ? saved : s))
          : [...store.sections(), saved],
      });
      return saved;
    },

    async setClassTeacher(sectionId: string, employeeId: string | null): Promise<void> {
      const saved = await firstValueFrom(api.setClassTeacher(sectionId, employeeId));
      patchState(store, {
        sections: store.sections().map((s) => (s.id === sectionId ? saved : s)),
      });
    },

    async deleteSection(id: string): Promise<void> {
      await firstValueFrom(api.deleteSection(id));
      patchState(store, { sections: store.sections().filter((s) => s.id !== id) });
    },

    async clone(fromYearId: string): Promise<CloneResult> {
      const res = await firstValueFrom(api.clone(fromYearId, ctx.academicYearId()!));
      await store.load();
      return res;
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
