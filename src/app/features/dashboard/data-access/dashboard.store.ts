import { HttpClient } from '@angular/common/http';
import { effect, inject } from '@angular/core';
import { patchState, signalStore, withHooks, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem, type ItemResponse } from '../../../core/http/api.models';
import type { AdminDashboard } from './dashboard.models';
import { DEMO_DASHBOARD } from './dashboard.demo';

interface State {
  data: AdminDashboard | null;
  loading: boolean;
  error: string | null;
}

/**
 * Reference implementation of the feature-store pattern (see docs/ARCHITECTURE.md §State):
 * state + methods in a SignalStore, provided at the page level, reloads when branch/year context changes.
 */
export const DashboardStore = signalStore(
  withState<State>({ data: null, loading: false, error: null }),
  withMethods(
    (
      store,
      http = inject(HttpClient),
      ctx = inject(TenantContext),
      auth = inject(AuthService),
    ) => ({
      async load(): Promise<void> {
        patchState(store, { loading: true, error: null });
        try {
          if (auth.isDemo()) {
            await new Promise((r) => setTimeout(r, 450)); // let skeletons show in demo mode
            patchState(store, { data: DEMO_DASHBOARD, loading: false });
            return;
          }
          const res = await firstValueFrom(
            http.get<ItemResponse<AdminDashboard>>(`${environment.apiUrl}/dashboards/admin`, {
              params: {
                branch_id: ctx.branchId() ?? '',
                academic_year_id: ctx.academicYearId() ?? '',
              },
            }),
          );
          patchState(store, { data: res.data, loading: false });
        } catch (e) {
          patchState(store, {
            loading: false,
            error: toProblem(e).detail ?? 'Could not load dashboard',
          });
        }
      },
    }),
  ),
  withHooks({
    onInit(store, ctx = inject(TenantContext)) {
      effect(() => {
        ctx.branchId();
        ctx.academicYearId();
        void store.load();
      });
    },
  }),
);
