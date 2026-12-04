import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import type { InvoiceSummary } from './invoices.models';
import { PaymentsApi } from './payments.api';
import { type Payment, type PaymentRequest, type PayerProfile, feePayer } from './payments.models';

interface State {
  student: PayerProfile | null;
  invoices: InvoiceSummary[];
  /** Ids of the invoices the cashier ticked (paid first, oldest due first). */
  selected: string[];
  loading: boolean;
  error: string | null;
  saving: boolean;
  receipt: Payment | null;
}

/** /fees/collect: one student at a time — their open invoices, then a payment. */
export const CollectStore = signalStore(
  withState<State>({
    student: null,
    invoices: [],
    selected: [],
    loading: false,
    error: null,
    saving: false,
    receipt: null,
  }),
  withComputed((s) => ({
    selectedSet: computed(() => new Set(s.selected())),
    due: computed(() => s.invoices().reduce((a, i) => a + i.balance_minor, 0)),
    selectedDue: computed(() => {
      const set = new Set(s.selected());
      return s.invoices().reduce((a, i) => a + (set.has(i.id) ? i.balance_minor : 0), 0);
    }),
    payer: computed(() => {
      const st = s.student();
      return st ? feePayer(st) : undefined;
    }),
  })),
  withMethods((store, api = inject(PaymentsApi)) => {
    let seq = 0;
    return {
      /** Loads a student and their open invoices; all are ticked. */
      async select(id: string): Promise<void> {
        const mine = ++seq;
        patchState(store, { loading: true, error: null, receipt: null });
        try {
          const [student, invoices] = await Promise.all([
            firstValueFrom(api.profile(id)),
            firstValueFrom(api.openInvoices(id)),
          ]);
          if (mine !== seq) return;
          patchState(store, {
            student,
            invoices,
            selected: invoices.map((i) => i.id),
            loading: false,
          });
        } catch (e) {
          if (mine === seq)
            patchState(store, {
              loading: false,
              error: toProblem(e).detail ?? 'Could not load the student',
            });
        }
      },

      clear(): void {
        seq++;
        patchState(store, {
          student: null,
          invoices: [],
          selected: [],
          loading: false,
          error: null,
          receipt: null,
        });
      },

      toggle(id: string): void {
        const set = new Set(store.selected());
        if (set.has(id)) set.delete(id);
        else set.add(id);
        patchState(store, {
          selected: store
            .invoices()
            .filter((i) => set.has(i.id))
            .map((i) => i.id),
        });
      },

      toggleAll(): void {
        patchState(store, {
          selected:
            store.selected().length === store.invoices().length
              ? []
              : store.invoices().map((i) => i.id),
        });
      },

      /** Collects the payment; the caller shows field errors from the thrown problem. */
      async pay(r: PaymentRequest): Promise<Payment> {
        patchState(store, { saving: true });
        try {
          const receipt = await firstValueFrom(api.create(r));
          const invoices = await firstValueFrom(api.openInvoices(r.student_id)).catch(() =>
            store.invoices(),
          );
          patchState(store, { receipt, invoices, selected: invoices.map((i) => i.id) });
          return receipt;
        } finally {
          patchState(store, { saving: false });
        }
      },

      dismissReceipt(): void {
        patchState(store, { receipt: null });
      },
    };
  }),
);
