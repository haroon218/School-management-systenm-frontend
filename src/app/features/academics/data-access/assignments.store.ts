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
  teacherLoad,
  type Assignment,
  type ClassSubject,
  type SchoolClass,
  type Section,
  type Teacher,
} from './academics.models';

interface State {
  classes: SchoolClass[];
  sections: Section[];
  assignments: Assignment[];
  teachers: Teacher[];
  teachersError: boolean;
  sectionId: string | null;
  subjects: ClassSubject[];
  loading: boolean;
  loadingSection: boolean;
  busy: string | null; // subject_id being saved
  error: string | null;
}

export interface SectionGroup {
  cls: SchoolClass;
  sections: (Section & { assigned: number })[];
}

/** /academics/assignments: pick a section → a teacher per subject; teacher load across the year. */
export const AssignmentsStore = signalStore(
  withState<State>({
    classes: [],
    sections: [],
    assignments: [],
    teachers: [],
    teachersError: false,
    sectionId: null,
    subjects: [],
    loading: false,
    loadingSection: false,
    busy: null,
    error: null,
  }),
  withComputed((s, ctx = inject(TenantContext)) => ({
    section: computed(() => s.sections().find((x) => x.id === s.sectionId()) ?? null),
    groups: computed<SectionGroup[]>(() => {
      const count = new Map<string, number>();
      for (const a of s.assignments()) count.set(a.section_id, (count.get(a.section_id) ?? 0) + 1);
      return [...s.classes()]
        .sort(byClassOrder)
        .map((cls) => ({
          cls,
          sections: s
            .sections()
            .filter((x) => x.class_id === cls.id)
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((x) => ({ ...x, assigned: count.get(x.id) ?? 0 })),
        }))
        .filter((g) => g.sections.length);
    }),
    /** subject_id → its primary assignment in the selected section. */
    current: computed(
      () =>
        new Map(
          s
            .assignments()
            .filter((a) => a.section_id === s.sectionId() && a.role === 'primary')
            .map((a) => [a.subject_id, a]),
        ),
    ),
    load: computed(() => teacherLoad(s.assignments())),
    readOnly: computed(() => ctx.academicYear()?.status === 'closed'),
  })),
  withMethods((store, api = inject(AcademicsApi), ctx = inject(TenantContext)) => ({
    async loadSection(): Promise<void> {
      const sec = store.section();
      if (!sec) {
        patchState(store, { subjects: [] });
        return;
      }
      patchState(store, { loadingSection: true });
      try {
        const c = await firstValueFrom(api.curriculum(sec.class_id, ctx.academicYearId()!));
        patchState(store, {
          subjects: [...c.subjects].sort((a, b) => a.sort - b.sort),
          loadingSection: false,
        });
      } catch (e) {
        patchState(store, {
          loadingSection: false,
          error: toProblem(e).detail ?? 'Could not load the subjects',
        });
      }
    },
  })),
  withMethods((store, api = inject(AcademicsApi), ctx = inject(TenantContext)) => ({
    async loadAll(): Promise<void> {
      const branch = ctx.branchId() ?? undefined;
      const year = ctx.academicYearId();
      if (!year) return;
      patchState(store, { loading: true, error: null });
      try {
        const [classes, sections, assignments] = await Promise.all([
          firstValueFrom(api.classes(branch)),
          firstValueFrom(api.sections(year, branch)),
          firstValueFrom(api.assignments(year)),
        ]);
        let teachers: Teacher[] = [];
        let teachersError = false;
        try {
          teachers = await firstValueFrom(api.teachers(branch));
        } catch {
          teachersError = true;
        }
        const keep = sections.some((x) => x.id === store.sectionId());
        const first = [...classes]
          .sort(byClassOrder)
          .map((c) => sections.find((x) => x.class_id === c.id))
          .find(Boolean);
        patchState(store, {
          classes,
          sections,
          assignments,
          teachers,
          teachersError,
          sectionId: keep ? store.sectionId() : (first?.id ?? null),
          loading: false,
        });
        await store.loadSection();
      } catch (e) {
        patchState(store, {
          loading: false,
          error: toProblem(e).detail ?? 'Could not load assignments',
        });
      }
    },
  })),
  withMethods((store, api = inject(AcademicsApi)) => ({
    async selectSection(id: string): Promise<void> {
      patchState(store, { sectionId: id });
      await store.loadSection();
    },

    /** Replaces the subject's primary teacher (null removes it). Throws the HTTP error for the caller. */
    async setTeacher(subjectId: string, employeeId: string | null): Promise<void> {
      const sectionId = store.sectionId()!;
      const old = store.current().get(subjectId);
      if (old?.employee_id === employeeId) return;
      patchState(store, { busy: subjectId });
      try {
        if (old) {
          await firstValueFrom(api.unassign(old.id));
          patchState(store, { assignments: store.assignments().filter((a) => a.id !== old.id) });
        }
        if (employeeId) {
          const a = await firstValueFrom(api.assign(sectionId, subjectId, employeeId));
          patchState(store, { assignments: [...store.assignments(), a] });
        }
      } finally {
        patchState(store, { busy: null });
      }
    },
  })),
  withHooks({
    onInit(store, ctx = inject(TenantContext)) {
      effect(() => {
        ctx.branchId();
        ctx.academicYearId();
        untracked(() => void store.loadAll());
      });
    },
  }),
);
