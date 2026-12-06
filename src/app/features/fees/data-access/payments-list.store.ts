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
import { PaymentsApi } from './payments.api';
import type { Payment, PaymentMode, PaymentStatus, PaymentSummary } from './payments.models';

export interface PaymentListFilters {
  q: string;
  mode: PaymentMode | '';
  status: PaymentStatus | '';
  from: string | null;
  to: string | null;
}

/** The list's query (filters, branch and year) without paging; the CSV export sends the same. */
export function paymentQuery(f: PaymentListFilters, ctx: TenantContext) {
  return {
    q: f.q.trim() || undefined,
    mode: f.mode || undefined,
    status: f.status || undefined,
    from: f.from ?? undefined,
    to: f.to ?? undefined,
    branch_id: ctx.branchId() ?? undefined,
  };
}

export const EMPTY_PAYMENT_FILTERS: PaymentListFilters = {
  q: '',
  mode: '',
  status: '',
  from: null,
  to: null,
};

interface State {
  filters: PaymentListFilters;
  items: PaymentSummary[];
  cursor: string | undefined;
  cursorStack: (string | undefined)[];
  nextCursor: string | undefined;
  hasMore: boolean;
  loading: boolean;
  error: string | null;
}

/** /fees/payments: the branch's payments, latest first, filtered and cursor-paged. */
export const PaymentsListStore = signalStore(
  withState<State>({
    filters: EMPTY_PAYMENT_FILTERS,
    items: [],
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
      return [f.mode, f.status, f.from, f.to].filter(Boolean).length;
    }),
    page: computed(() => s.cursorStack().length + 1),
    /** Completed amount on this page (a quick day-book check when filtered to one day). */
    pageTotal: computed(() =>
      s.items().reduce((a, p) => a + (p.status === 'completed' ? p.amount_minor : 0), 0),
    ),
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
            api.list({
              ...paymentQuery(f, ctx),
              limit: 25,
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
              error: toProblem(e).detail ?? 'Could not load payments',
            });
        }
      },
    };
  }),
  withMethods((store) => ({
    setFilters(f: Partial<PaymentListFilters>): void {
      patchState(store, {
        filters: { ...store.filters(), ...f },
        cursor: undefined,
        cursorStack: [],
      });
      void store.load();
    },

    reset(): void {
      patchState(store, { filters: EMPTY_PAYMENT_FILTERS, cursor: undefined, cursorStack: [] });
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

    /** Replaces a row after the drawer reversed the payment. */
    put(p: Payment): void {
      patchState(store, {
        items: store.items().map((x) =>
          x.id === p.id
            ? {
                id: p.id,
                branch_id: p.branch_id,
                student_id: p.student_id,
                student_name: p.student_name,
                admission_no: p.admission_no,
                receipt_no: p.receipt_no,
                amount_minor: p.amount_minor,
                mode: p.mode,
                reference: p.reference,
                paid_at: p.paid_at,
                status: p.status,
                created_at: p.created_at,
              }
            : x,
        ),
      });
    },
  })),
  withHooks({
    onInit(store, ctx = inject(TenantContext)) {
      effect(() => {
        ctx.branchId();
        untracked(() => {
          patchState(store, { cursor: undefined, cursorStack: [] });
          void store.load();
        });
      });
    },
  }),
);
