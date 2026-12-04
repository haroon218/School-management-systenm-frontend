import { HttpClient } from '@angular/common/http';
import { effect, inject, untracked } from '@angular/core';
import { patchState, signalStore, withHooks, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { TenantContext } from '../../../core/auth/tenant-context';
import { cleanParams, toProblem, type ItemResponse } from '../../../core/http/api.models';
import { demoAdminDashboard } from './dashboard.demo';
import type { AdminDashboard } from './dashboard.models';

interface State {
  data: AdminDashboard | null;
  loading: boolean;
  error: string | null;
}

/**
 * Reference implementation of the feature-store pattern (see docs/ARCHITECTURE.md §State):
 * state + methods in a SignalStore, provided at the page level, reloads when the branch changes.
 */
export const DashboardStore = signalStore(
  withState<State>({ data: null, loading: false, error: null }),
  withMethods(
    (store, http = inject(HttpClient), ctx = inject(TenantContext), auth = inject(AuthService)) => {
      let seq = 0;
      return {
        async load(): Promise<void> {
          const mine = ++seq;
          patchState(store, { loading: true, error: null });
          try {
            if (auth.isDemo()) {
              await new Promise((r) => setTimeout(r, 450)); // let skeletons show in demo mode
              if (mine === seq) patchState(store, { data: demoAdminDashboard(), loading: false });
              return;
            }
            const res = await firstValueFrom(
              http.get<ItemResponse<AdminDashboard>>(`${environment.apiUrl}/dashboard/admin`, {
                params: cleanParams({ branch_id: ctx.branchId() ?? undefined }),
              }),
            );
            if (mine === seq) patchState(store, { data: res.data, loading: false });
          } catch (e) {
            if (mine === seq)
              patchState(store, {
                loading: false,
                error: toProblem(e).detail ?? 'Could not load the dashboard',
              });
          }
        },
      };
    },
  ),
  withHooks({
    onInit(store, ctx = inject(TenantContext)) {
      effect(() => {
        ctx.branchId();
        untracked(() => void store.load());
      });
    },
  }),
);
