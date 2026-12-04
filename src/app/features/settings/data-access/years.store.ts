import { effect, inject, untracked } from '@angular/core';
import { patchState, signalStore, withHooks, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { SettingsApi } from './settings.api';
import type { AcademicYear, Term, YearInput } from './settings.models';

interface State {
  branchId: string | null;
  items: AcademicYear[];
  loading: boolean;
  error: string | null;
}

const byStartDesc = (a: AcademicYear, b: AcademicYear) => b.start_date.localeCompare(a.start_date);

/**
 * /settings/academic-years for one branch (defaults to the branch in the switcher). Every change is mirrored
 * into TenantContext so the year switcher shows the new state at once.
 */
export const YearsStore = signalStore(
  withState<State>({ branchId: null, items: [], loading: false, error: null }),
  withMethods((store, api = inject(SettingsApi), ctx = inject(TenantContext)) => {
    const sync = (items: AcademicYear[]) => {
      const sorted = [...items].sort(byStartDesc);
      patchState(store, { items: sorted });
      const branch = store.branchId();
      ctx.academicYears.update((all) => [
        ...all.filter((y) => y.branch_id !== branch),
        ...sorted.map(({ id, branch_id, name, status, start_date, end_date }) => ({
          id,
          branch_id,
          name,
          status,
          start_date,
          end_date,
        })),
      ]);
    };
    const replace = (y: AcademicYear) => sync(store.items().map((x) => (x.id === y.id ? y : x)));

    return {
      async load(): Promise<void> {
        const branch = store.branchId();
        if (!branch) return;
        patchState(store, { loading: true, error: null });
        try {
          const items = await firstValueFrom(api.years(branch));
          patchState(store, { items: [...items].sort(byStartDesc), loading: false });
        } catch (e) {
          patchState(store, {
            loading: false,
            error: toProblem(e).detail ?? 'Could not load academic years',
          });
        }
      },

      selectBranch(id: string): void {
        patchState(store, { branchId: id, items: [] });
      },

      /** The following methods throw the HTTP error for the caller to show. */
      async create(input: Omit<YearInput, 'branch_id'>): Promise<AcademicYear> {
        const y = await firstValueFrom(api.createYear({ ...input, branch_id: store.branchId()! }));
        sync([...store.items(), y]);
        return y;
      },

      async update(id: string, input: Partial<YearInput>): Promise<AcademicYear> {
        const y = await firstValueFrom(api.updateYear(id, input));
        replace(y);
        return y;
      },

      async setTerms(id: string, terms: Term[]): Promise<AcademicYear> {
        const y = await firstValueFrom(api.setTerms(id, terms));
        replace(y);
        return y;
      },

      async activate(id: string, closeCurrent: boolean): Promise<void> {
        const y = await firstValueFrom(api.activateYear(id, closeCurrent));
        sync(
          store
            .items()
            .map((x) =>
              x.id === y.id
                ? y
                : closeCurrent && x.status === 'active'
                  ? { ...x, status: 'closed' as const }
                  : x,
            ),
        );
      },

      async close(id: string): Promise<void> {
        replace(await firstValueFrom(api.closeYear(id)));
      },
    };
  }),
  withHooks({
    onInit(store, ctx = inject(TenantContext)) {
      // Follow the branch switcher until the page picks a branch itself.
      patchState(store, { branchId: ctx.branchId() });
      effect(() => {
        store.branchId();
        untracked(() => void store.load());
      });
    },
  }),
);
