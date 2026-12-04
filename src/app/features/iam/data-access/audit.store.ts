import { inject } from '@angular/core';
import { patchState, signalStore, withHooks, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { IamApi } from './iam.api';
import type { AuditEntry, AuditFilters } from './iam.models';

const PAGE = 50;

interface State {
  items: AuditEntry[];
  loading: boolean;
  error: string | null;
  filters: AuditFilters;
  cursor: string | undefined;
  cursorStack: (string | undefined)[];
  nextCursor: string | undefined;
  hasMore: boolean;
}

/** /settings/audit-log: newest first, filtered by entity type and date range, cursor paging. */
export const AuditStore = signalStore(
  withState<State>({
    items: [],
    loading: false,
    error: null,
    filters: {},
    cursor: undefined,
    cursorStack: [],
    nextCursor: undefined,
    hasMore: false,
  }),
  withMethods((store, api = inject(IamApi)) => ({
    async load(): Promise<void> {
      patchState(store, { loading: true, error: null });
      try {
        const res = await firstValueFrom(
          api.listAudit(store.filters(), { limit: PAGE, cursor: store.cursor() }),
        );
        patchState(store, {
          items: res.data,
          hasMore: res.meta.has_more,
          nextCursor: res.meta.next_cursor,
          loading: false,
        });
      } catch (e) {
        patchState(store, {
          loading: false,
          error: toProblem(e).detail ?? 'Could not load the audit log',
        });
      }
    },
  })),
  withMethods((store, api = inject(IamApi)) => ({
    setFilters(f: Partial<AuditFilters>): void {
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
  })),
  withHooks({
    onInit(store) {
      void store.load();
    },
  }),
);
