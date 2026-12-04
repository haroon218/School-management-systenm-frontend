import { inject } from '@angular/core';
import { patchState, signalStore, withHooks, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { SettingsApi } from './settings.api';
import type { Branch, BranchInput } from './settings.models';

interface State {
  items: Branch[];
  loading: boolean;
  error: string | null;
}

/** /settings/branches. Changes are mirrored into TenantContext so the branch switcher stays current. */
export const BranchesStore = signalStore(
  withState<State>({ items: [], loading: false, error: null }),
  withMethods((store, api = inject(SettingsApi), ctx = inject(TenantContext)) => {
    const sync = (items: Branch[]) => {
      patchState(store, { items });
      ctx.branches.set(
        items
          .filter((b) => b.status === 'active')
          .map(({ id, name, code, is_main }) => ({ id, name, code, is_main })),
      );
    };
    return {
      async load(): Promise<void> {
        patchState(store, { loading: true, error: null });
        try {
          patchState(store, { items: await firstValueFrom(api.branches()), loading: false });
        } catch (e) {
          patchState(store, {
            loading: false,
            error: toProblem(e).detail ?? 'Could not load branches',
          });
        }
      },

      /** Create (id null) or update. Throws the HTTP error for the drawer. */
      async save(id: string | null, input: Partial<BranchInput>): Promise<Branch> {
        const b = await firstValueFrom(
          id ? api.updateBranch(id, input) : api.createBranch(input as BranchInput),
        );
        sync(id ? store.items().map((x) => (x.id === id ? b : x)) : [...store.items(), b]);
        return b;
      },
    };
  }),
  withHooks({
    onInit(store) {
      void store.load();
    },
  }),
);
