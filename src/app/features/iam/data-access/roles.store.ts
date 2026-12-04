import { computed, inject } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withState,
} from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { IamApi } from './iam.api';
import type { PermissionGroup, Role, RoleInput } from './iam.models';

interface State {
  roles: Role[];
  catalog: PermissionGroup[];
  /** Selected role id, or 'new' while drafting a role. */
  selectedId: string | null;
  loading: boolean;
  error: string | null;
}

/** /settings/roles: role list + the permission catalog for the matrix editor. */
export const RolesStore = signalStore(
  withState<State>({ roles: [], catalog: [], selectedId: null, loading: false, error: null }),
  withComputed((s) => ({
    selected: computed(() => s.roles().find((r) => r.id === s.selectedId()) ?? null),
  })),
  withMethods((store, api = inject(IamApi)) => ({
    async load(): Promise<void> {
      patchState(store, { loading: true, error: null });
      try {
        const [roles, catalog] = await Promise.all([
          firstValueFrom(api.listRoles()),
          firstValueFrom(api.permissions()),
        ]);
        const keep = roles.some((r) => r.id === store.selectedId()) || store.selectedId() === 'new';
        patchState(store, {
          roles,
          catalog,
          loading: false,
          selectedId: keep ? store.selectedId() : (roles[0]?.id ?? null),
        });
      } catch (e) {
        patchState(store, { loading: false, error: toProblem(e).detail ?? 'Could not load roles' });
      }
    },

    select(id: string | null): void {
      patchState(store, { selectedId: id });
    },

    /** Saves the draft (create when id is null). Throws the HTTP error for the editor to show. */
    async save(id: string | null, input: RoleInput): Promise<Role> {
      const role = await firstValueFrom(id ? api.updateRole(id, input) : api.createRole(input));
      const roles = id
        ? store.roles().map((r) => (r.id === id ? role : r))
        : [...store.roles(), role];
      patchState(store, { roles, selectedId: role.id });
      return role;
    },

    async remove(id: string): Promise<void> {
      await firstValueFrom(api.deleteRole(id));
      const roles = store.roles().filter((r) => r.id !== id);
      patchState(store, { roles, selectedId: roles[0]?.id ?? null });
    },
  })),
  withHooks({
    onInit(store) {
      void store.load();
    },
  }),
);
