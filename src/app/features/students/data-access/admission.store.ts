import { effect, inject, untracked } from '@angular/core';
import { patchState, signalStore, withHooks, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { StudentsApi } from './students.api';
import type { ClassOption, SectionOption, Student, StudentCreateRequest } from './students.models';

interface State {
  classes: ClassOption[];
  sections: SectionOption[];
  lookupsError: boolean;
}

/** /students/new: class/section lookups for the switcher branch + year, and the admission call. */
export const AdmissionStore = signalStore(
  withState<State>({ classes: [], sections: [], lookupsError: false }),
  withMethods((store, api = inject(StudentsApi), ctx = inject(TenantContext)) => ({
    async loadLookups(): Promise<void> {
      const branch = ctx.branchId() ?? undefined;
      const year = ctx.academicYearId() ?? undefined;
      try {
        const [classes, sections] = await Promise.all([
          firstValueFrom(api.classes(branch)),
          year ? firstValueFrom(api.sections(year, branch)) : Promise.resolve([]),
        ]);
        patchState(store, {
          classes: [...classes].sort((a, b) => a.sort - b.sort),
          sections: [...sections].sort((a, b) => a.name.localeCompare(b.name)),
          lookupsError: false,
        });
      } catch {
        patchState(store, { lookupsError: true });
      }
    },

    /** Throws the HTTP error for the page. */
    admit(req: StudentCreateRequest): Promise<Student> {
      return firstValueFrom(api.create(req));
    },
  })),
  withHooks({
    onInit(store, ctx = inject(TenantContext)) {
      effect(() => {
        ctx.branchId();
        ctx.academicYearId();
        untracked(() => void store.loadLookups());
      });
    },
  }),
);
