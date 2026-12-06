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
import { FeesApi } from './fees.api';
import type { ClassOption } from './fees.models';
import { InvoicesApi } from './invoices.api';
import type { SectionOption } from './invoices.models';
import { PaymentsApi } from './payments.api';
import type { Defaulter } from './payments.models';

export interface DefaulterListFilters {
  q: string;
  class_id: string;
  section_id: string;
  min_days: number;
}

/** The list's query (filters, branch and year) without paging; the CSV export sends the same. */
export function defaulterQuery(f: DefaulterListFilters, ctx: TenantContext) {
  return {
    q: f.q.trim() || undefined,
    class_id: f.class_id || undefined,
    section_id: f.section_id || undefined,
    min_days: f.min_days || undefined,
    branch_id: ctx.branchId() ?? undefined,
  };
}

export const EMPTY_DEFAULTER_FILTERS: DefaulterListFilters = {
  q: '',
  class_id: '',
  section_id: '',
  min_days: 0,
};

interface State {
  filters: DefaulterListFilters;
  items: Defaulter[];
  total: number | null;
  classes: ClassOption[];
  sections: SectionOption[];
  cursor: string | undefined;
  cursorStack: (string | undefined)[];
  nextCursor: string | undefined;
  hasMore: boolean;
  loading: boolean;
  error: string | null;
}

/** /fees/defaulters: students with overdue fees (any year), longest overdue first. */
export const DefaultersStore = signalStore(
  withState<State>({
    filters: EMPTY_DEFAULTER_FILTERS,
    items: [],
    total: null,
    classes: [],
    sections: [],
    cursor: undefined,
    cursorStack: [],
    nextCursor: undefined,
    hasMore: false,
    loading: false,
    error: null,
  }),
  withComputed((s) => ({
    activeCount: computed(() => {
      const f = s.filters();
      return [f.class_id, f.section_id, f.min_days].filter(Boolean).length;
    }),
    page: computed(() => s.cursorStack().length + 1),
    pageOverdue: computed(() => s.items().reduce((a, d) => a + d.overdue_minor, 0)),
    classSections: computed(() => s.sections().filter((x) => x.class_id === s.filters().class_id)),
  })),
  withMethods((store, api = inject(PaymentsApi), ctx = inject(TenantContext)) => {
    let seq = 0;
    return {
      async load(): Promise<void> {
        const mine = ++seq;
        patchState(store, { loading: true, error: null });
        try {
          const f = store.filters();
          const res = await firstValueFrom(
            api.defaulters({
              ...defaulterQuery(f, ctx),
              limit: 25,
              cursor: store.cursor(),
            }),
          );
          if (mine !== seq) return;
          patchState(store, {
            items: res.data,
            hasMore: res.meta.has_more,
            nextCursor: res.meta.next_cursor,
            ...(store.cursor() ? {} : { total: res.meta.total ?? null }),
            loading: false,
          });
        } catch (e) {
          if (mine === seq)
            patchState(store, {
              loading: false,
              error: toProblem(e).detail ?? 'Could not load defaulters',
            });
        }
      },
    };
  }),
  withMethods(
    (
      store,
      fees = inject(FeesApi),
      invoices = inject(InvoicesApi),
      ctx = inject(TenantContext),
    ) => ({
      async loadLookups(): Promise<void> {
        const branch = ctx.branchId() ?? undefined;
        try {
          const [classes, sections] = await Promise.all([
            firstValueFrom(fees.classes(branch)),
            firstValueFrom(
              invoices.sections({
                branch_id: branch,
                academic_year_id: ctx.academicYearId() ?? undefined,
              }),
            ).catch(() => []),
          ]);
          patchState(store, { classes: [...classes].sort((a, b) => a.sort - b.sort), sections });
        } catch {
          // Filters stay empty; the list still works.
        }
      },

      setFilters(f: Partial<DefaulterListFilters>): void {
        const next = { ...store.filters(), ...f };
        if ('class_id' in f && f.class_id !== store.filters().class_id) next.section_id = '';
        patchState(store, { filters: next, cursor: undefined, cursorStack: [] });
        void store.load();
      },

      reset(): void {
        patchState(store, {
          filters: EMPTY_DEFAULTER_FILTERS,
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
    }),
  ),
  withHooks({
    onInit(store, ctx = inject(TenantContext)) {
      effect(() => {
        ctx.branchId();
        ctx.academicYearId();
        untracked(() => {
          patchState(store, { cursor: undefined, cursorStack: [] });
          void store.loadLookups();
          void store.load();
        });
      });
    },
  }),
);
