import { inject } from '@angular/core';
import { patchState, signalStore, withHooks, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { IamApi } from './iam.api';
import type { Assignment, InviteRequest, Member, Role, UserFilters } from './iam.models';

const PAGE = 25;

interface State {
  items: Member[];
  roles: Role[];
  loading: boolean;
  error: string | null;
  filters: UserFilters;
  cursor: string | undefined;
  cursorStack: (string | undefined)[];
  nextCursor: string | undefined;
  hasMore: boolean;
}

const initial: State = {
  items: [],
  roles: [],
  loading: false,
  error: null,
  filters: {},
  cursor: undefined,
  cursorStack: [],
  nextCursor: undefined,
  hasMore: false,
};

/** /settings/users: members of the school, filters, cursor paging, invite and per-member actions. */
export const UsersStore = signalStore(
  withState<State>(initial),
  withMethods((store, api = inject(IamApi)) => ({
    async load(): Promise<void> {
      patchState(store, { loading: true, error: null });
      try {
        const res = await firstValueFrom(
          api.listUsers(store.filters(), { limit: PAGE, cursor: store.cursor() }),
        );
        patchState(store, {
          items: res.data,
          hasMore: res.meta.has_more,
          nextCursor: res.meta.next_cursor,
          loading: false,
        });
      } catch (e) {
        patchState(store, { loading: false, error: toProblem(e).detail ?? 'Could not load users' });
      }
    },
  })),
  withMethods((store, api = inject(IamApi)) => {
    const replace = (m: Member) =>
      patchState(store, { items: store.items().map((x) => (x.id === m.id ? m : x)) });

    return {
      async loadRoles(): Promise<void> {
        try {
          patchState(store, { roles: await firstValueFrom(api.listRoles()) });
        } catch {
          // Role filter and pickers just stay empty; the list itself still works.
        }
      },

      setFilters(f: Partial<UserFilters>): void {
        patchState(store, {
          filters: { ...store.filters(), ...f },
          cursor: undefined,
          cursorStack: [],
        });
        void store.load();
      },

      next(): void {
        if (!store.hasMore()) return;
        patchState(store, {
          cursorStack: [...store.cursorStack(), store.cursor()],
          cursor: store.nextCursor(),
        });
        void store.load();
      },

      prev(): void {
        const stack = store.cursorStack();
        if (!stack.length) return;
        patchState(store, { cursor: stack.at(-1), cursorStack: stack.slice(0, -1) });
        void store.load();
      },

      /** Throws the HTTP error so the drawer can show it inline. */
      async invite(req: InviteRequest): Promise<Member> {
        const m = await firstValueFrom(api.invite(req));
        await store.load();
        return m;
      },

      async setRoles(id: string, roles: Assignment[]): Promise<Member> {
        const m = await firstValueFrom(api.setRoles(id, roles));
        replace(m);
        return m;
      },

      async setStatus(id: string, status: 'active' | 'suspended'): Promise<void> {
        replace(await firstValueFrom(api.setStatus(id, status)));
      },

      async resendInvite(id: string): Promise<void> {
        await firstValueFrom(api.resendInvite(id));
      },

      async cancelInvite(id: string): Promise<void> {
        await firstValueFrom(api.cancelInvite(id));
        patchState(store, { items: store.items().filter((x) => x.id !== id) });
      },
    };
  }),
  withHooks({
    onInit(store) {
      void store.load();
      void store.loadRoles();
    },
  }),
);
