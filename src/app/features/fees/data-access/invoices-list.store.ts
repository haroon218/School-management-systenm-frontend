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
import {
  type Invoice,
  type InvoiceSummary,
  type InvoiceStatus,
  type SectionOption,
  monthsBetween,
} from './invoices.models';

/** The list's query (filters, branch and year) without paging; the CSV export sends the same. */
export function invoiceQuery(f: InvoiceListFilters, ctx: TenantContext) {
  return {
    q: f.q.trim() || undefined,
    status: f.status || undefined,
    period: f.period || undefined,
    class_id: f.class_id || undefined,
    section_id: f.section_id || undefined,
    batch_id: f.batch_id || undefined,
    overdue: f.overdue || undefined,
    academic_year_id: ctx.academicYearId() ?? undefined,
    branch_id: ctx.branchId() ?? undefined,
  };
}

export const INVOICE_PAGE = 25;

export interface InvoiceListFilters {
  q: string;
  status: InvoiceStatus | '';
  period: string;
  class_id: string;
  section_id: string;
  overdue: boolean;
  /** Set when arriving from a generation run. */
  batch_id: string;
}

export const EMPTY_INVOICE_FILTERS: InvoiceListFilters = {
  q: '',
  status: '',
  period: '',
  class_id: '',
  section_id: '',
  overdue: false,
  batch_id: '',
};

interface State {
  filters: InvoiceListFilters;
  items: InvoiceSummary[];
  classes: ClassOption[];
  sections: SectionOption[];
  cursor: string | undefined;
  cursorStack: (string | undefined)[];
  nextCursor: string | undefined;
  hasMore: boolean;
  loading: boolean;
  error: string | null;
}

/** /fees/invoices: the switcher year's invoices, filtered and cursor-paged. */
export const InvoicesListStore = signalStore(
  withState<State>({
    filters: EMPTY_INVOICE_FILTERS,
    items: [],
    classes: [],
    sections: [],
    cursor: undefined,
    cursorStack: [],
    nextCursor: undefined,
    hasMore: false,
    loading: false,
    error: null,
  }),
  withComputed((s, ctx = inject(TenantContext)) => ({
    activeCount: computed(() => {
      const f = s.filters();
      return [f.status, f.period, f.class_id, f.section_id, f.overdue, f.batch_id].filter(Boolean)
        .length;
    }),
    page: computed(() => s.cursorStack().length + 1),
    /** Period options: the year's months, then installments 1–4. */
    periods: computed(() => {
      const y = ctx.academicYear();
      const months = y?.start_date && y.end_date ? monthsBetween(y.start_date, y.end_date) : [];
      return [...months, 'I1', 'I2', 'I3', 'I4'];
    }),
    classSections: computed(() => s.sections().filter((x) => x.class_id === s.filters().class_id)),
  })),
  withMethods((store, api = inject(InvoicesApi), ctx = inject(TenantContext)) => {
    /** Only the latest request may write the list (filters can change while one is in flight). */
    let seq = 0;
    return {
      async load(): Promise<void> {
        const mine = ++seq;
        patchState(store, { loading: true, error: null });
        try {
          const f = store.filters();
          const res = await firstValueFrom(
            api.list({
              ...invoiceQuery(f, ctx),
              limit: INVOICE_PAGE,
              cursor: store.cursor(),
            }),
          );
          if (mine !== seq) return;
          patchState(store, {
            items: res.data,
            hasMore: res.meta.has_more,
            nextCursor: res.meta.next_cursor,
            loading: false,
          });
        } catch (e) {
          if (mine === seq)
            patchState(store, {
              loading: false,
              error: toProblem(e).detail ?? 'Could not load invoices',
            });
        }
      },
    };
  }),
  withMethods(
    (store, fees = inject(FeesApi), api = inject(InvoicesApi), ctx = inject(TenantContext)) => ({
      async loadLookups(): Promise<void> {
        const branch = ctx.branchId() ?? undefined;
        try {
          const [classes, sections] = await Promise.all([
            firstValueFrom(fees.classes(branch)),
            firstValueFrom(
              api.sections({
                branch_id: branch,
                academic_year_id: ctx.academicYearId() ?? undefined,
              }),
            ).catch(() => []),
          ]);
          patchState(store, { classes: [...classes].sort((a, b) => a.sort - b.sort), sections });
        } catch {
          // Class filters stay empty; the list still works.
        }
      },

      setFilters(f: Partial<InvoiceListFilters>): void {
        const next = { ...store.filters(), ...f };
        if ('class_id' in f && f.class_id !== store.filters().class_id) next.section_id = '';
        patchState(store, { filters: next, cursor: undefined, cursorStack: [] });
        void store.load();
      },

      reset(): void {
        patchState(store, { filters: EMPTY_INVOICE_FILTERS, cursor: undefined, cursorStack: [] });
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

      /** Replaces a row after the detail drawer changed the invoice. */
      put(i: Invoice): void {
        patchState(store, {
          items: store.items().map((x) => {
            if (x.id !== i.id) return x;
            const {
              lines: _l,
              fines: _f,
              enrollment_id: _e,
              fee_structure_id: _s,
              voided_reason: _r,
              voided_by: _b,
              voided_at: _a,
              ...summary
            } = i;
            return summary;
          }),
        });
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
