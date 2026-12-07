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
import { StaffApi } from './staff.api';
import {
  type Department,
  type Designation,
  type Employee,
  type EmployeeInput,
  type EmployeeStatus,
  groupBySection,
  type SectionRef,
  type TeacherAssignment,
} from './staff.models';

interface State {
  id: string | null;
  employee: Employee | null;
  loading: boolean;
  error: string | null;
  notFound: boolean;
  departments: Department[];
  designations: Designation[];
  assignments: TeacherAssignment[];
  classTeacherOf: SectionRef[];
  teachingLoading: boolean;
  /** No permission to read teacher assignments (academics.structure.view). */
  teachingHidden: boolean;
}

/** /staff/:id: one employee, the lookups its drawers need, and what they teach this year. */
export const EmployeeStore = signalStore(
  withState<State>({
    id: null,
    employee: null,
    loading: false,
    error: null,
    notFound: false,
    departments: [],
    designations: [],
    assignments: [],
    classTeacherOf: [],
    teachingLoading: false,
    teachingHidden: false,
  }),
  withComputed((s) => ({
    teaching: computed(() => groupBySection(s.assignments())),
  })),
  withMethods((store, api = inject(StaffApi), ctx = inject(TenantContext)) => ({
    async loadTeaching(): Promise<void> {
      const id = store.id();
      if (!id) return;
      patchState(store, { teachingLoading: true });
      const year = ctx.academicYearId() ?? undefined;
      try {
        const [assignments, sections] = await Promise.all([
          firstValueFrom(api.assignments(id, year)),
          year
            ? firstValueFrom(api.sections(year, ctx.branchId() ?? undefined))
            : Promise.resolve([]),
        ]);
        patchState(store, {
          assignments,
          classTeacherOf: sections.filter((s) => s.class_teacher_id === id),
          teachingHidden: false,
        });
      } catch {
        patchState(store, { assignments: [], classTeacherOf: [], teachingHidden: true });
      } finally {
        patchState(store, { teachingLoading: false });
      }
    },
  })),
  withMethods((store, api = inject(StaffApi)) => ({
    async load(id: string): Promise<void> {
      patchState(store, { id, loading: true, error: null, notFound: false });
      try {
        const employee = await firstValueFrom(api.get(id));
        patchState(store, { employee, loading: false });
        void store.loadTeaching();
      } catch (e) {
        const p = toProblem(e);
        patchState(store, {
          loading: false,
          notFound: p.status === 404,
          error: p.detail ?? 'Could not load the employee',
        });
      }
    },

    async loadLookups(): Promise<void> {
      try {
        const [departments, designations] = await Promise.all([
          firstValueFrom(api.departments()),
          firstValueFrom(api.designations()),
        ]);
        patchState(store, { departments, designations });
      } catch {
        // The edit drawer falls back to the current values.
      }
    },

    /** Throws the HTTP error for the drawer. */
    async update(patch: EmployeeInput): Promise<void> {
      const employee = await firstValueFrom(api.update(store.id()!, patch));
      patchState(store, { employee });
    },

    /** Throws the HTTP error for the drawer. */
    async inviteLogin(roleId: string): Promise<void> {
      const employee = await firstValueFrom(api.inviteLogin(store.id()!, roleId));
      patchState(store, { employee });
    },

    async setStatus(status: EmployeeStatus, exitDate?: string): Promise<void> {
      const employee = await firstValueFrom(api.setStatus(store.id()!, status, exitDate));
      patchState(store, { employee });
    },
  })),
  withHooks({
    onInit(store, ctx = inject(TenantContext)) {
      void store.loadLookups();
      effect(() => {
        ctx.academicYearId();
        untracked(() => void store.loadTeaching());
      });
    },
  }),
);
