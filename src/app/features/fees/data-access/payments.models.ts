import type { BadgeTone } from '../../../shared/ui';
import type { InvoiceSummary } from './invoices.models';

export type PaymentMode =
  | 'cash'
  | 'cheque'
  | 'bank_deposit'
  | 'bank_transfer'
  | 'card'
  | 'online'
  | 'wallet'
  | 'adjustment';

/** Modes a cashier picks from, in desk order; `adjustment` is for corrections. */
export const PAYMENT_MODES: { value: PaymentMode; label: string; reference?: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank_deposit', label: 'Bank deposit', reference: 'Deposit slip / challan no.' },
  { value: 'bank_transfer', label: 'Bank transfer', reference: 'Transaction ID' },
  { value: 'cheque', label: 'Cheque', reference: 'Cheque no. and bank' },
  { value: 'card', label: 'Card', reference: 'Approval code' },
  { value: 'online', label: 'Online', reference: 'Transaction ID' },
  { value: 'wallet', label: 'Mobile wallet', reference: 'Transaction ID' },
  { value: 'adjustment', label: 'Adjustment', reference: 'Why' },
];

export const modeLabel = (m: string): string =>
  PAYMENT_MODES.find((x) => x.value === m)?.label ?? m;

/** Non-cash modes need a reference so the payment can be traced. */
export const needsReference = (m: PaymentMode): boolean => m !== 'cash';

export type PaymentStatus = 'completed' | 'reversed';

export const PAYMENT_STATUS: Record<PaymentStatus, { label: string; tone: BadgeTone }> = {
  completed: { label: 'Completed', tone: 'success' },
  reversed: { label: 'Reversed', tone: 'neutral' },
};

export interface PaymentSummary {
  id: string;
  branch_id: string;
  student_id: string;
  student_name: string;
  admission_no: string;
  receipt_no: string;
  amount_minor: number;
  mode: PaymentMode;
  reference: string | null;
  paid_at: string;
  status: PaymentStatus;
  created_at: string;
}

export interface PaymentAllocation {
  invoice_id: string;
  invoice_number: string;
  period_label: string;
  amount_minor: number;
}

export interface Payment extends PaymentSummary {
  payer_guardian_id: string | null;
  payer_name: string | null;
  received_by: string | null;
  notes: string | null;
  reversed_reason: string | null;
  reversed_by: string | null;
  reversed_at: string | null;
  /** Overpayment kept as advance for the next invoices. */
  credit_minor: number;
  allocations: PaymentAllocation[];
}

export interface PaymentRequest {
  student_id: string;
  amount_minor: number;
  mode: PaymentMode;
  reference?: string;
  paid_at?: string;
  payer_guardian_id?: string;
  notes?: string;
  idempotency_key: string;
  allocations?: { invoice_id: string; amount_minor: number }[];
}

export interface PaymentFilters {
  q?: string;
  mode?: PaymentMode | '';
  status?: PaymentStatus | '';
  from?: string;
  to?: string;
  student_id?: string;
  invoice_id?: string;
  branch_id?: string;
}

export type LedgerKind = 'invoice' | 'invoice_void' | 'payment' | 'payment_reversal';

export const LEDGER_KIND: Record<LedgerKind, string> = {
  invoice: 'Invoice',
  invoice_void: 'Invoice voided',
  payment: 'Payment',
  payment_reversal: 'Payment reversed',
};

export interface LedgerEntry {
  student_id: string;
  at: string;
  kind: LedgerKind;
  ref_id: string;
  ref: string;
  detail: string;
  debit_minor: number;
  credit_minor: number;
  balance_minor: number;
}

export interface Ledger {
  students: { id: string; full_name: string; admission_no: string }[];
  entries: LedgerEntry[];
  /** Owed; negative = advance. */
  balance_minor: number;
  available_credit_minor: number;
}

export interface Defaulter {
  student_id: string;
  full_name: string;
  admission_no: string;
  branch_id: string;
  class_name: string | null;
  section_name: string | null;
  guardian_name: string | null;
  guardian_phone: string | null;
  overdue_minor: number;
  oldest_due_date: string;
  days_overdue: number;
  invoices: number;
}

export interface DefaulterFilters {
  q?: string;
  class_id?: string;
  section_id?: string;
  min_days?: number;
  academic_year_id?: string;
  branch_id?: string;
}

/** What the cashier needs about the student being paid for (from the student 360°). */
export interface PayerProfile {
  id: string;
  full_name: string;
  admission_no: string;
  class_label: string | null;
  guardians: {
    guardian_id: string;
    full_name: string;
    phone: string;
    relationship: string;
    is_fee_payer: boolean;
    is_primary_contact: boolean;
  }[];
  siblings: { id: string; full_name: string; admission_no: string }[];
}

/** The guardian who pays: the fee payer, else the primary contact, else the first. */
export function feePayer(p: PayerProfile): PayerProfile['guardians'][number] | undefined {
  return (
    p.guardians.find((g) => g.is_fee_payer) ??
    p.guardians.find((g) => g.is_primary_contact) ??
    p.guardians[0]
  );
}

export interface PlannedAllocation {
  invoice: InvoiceSummary;
  amount_minor: number;
}

/**
 * How a payment will be applied, like the API: the selected invoices first (oldest due first), then the
 * student's other open invoices oldest first (FIFO); anything left is kept as advance.
 */
export function planAllocation(
  open: InvoiceSummary[],
  selected: ReadonlySet<string>,
  amount: number,
): { lines: PlannedAllocation[]; advance_minor: number } {
  const byDue = [...open]
    .filter((i) => i.balance_minor > 0)
    .sort((a, b) => a.due_date.localeCompare(b.due_date) || a.number.localeCompare(b.number));
  const order = [
    ...byDue.filter((i) => selected.has(i.id)),
    ...byDue.filter((i) => !selected.has(i.id)),
  ];
  let left = Math.max(0, Math.round(amount));
  const lines: PlannedAllocation[] = [];
  for (const invoice of order) {
    if (!left) break;
    const take = Math.min(left, invoice.balance_minor);
    lines.push({ invoice, amount_minor: take });
    left -= take;
  }
  return { lines, advance_minor: left };
}

/** A fresh idempotency key for one payment attempt (reused when the same attempt is retried). */
export function newIdempotencyKey(): string {
  return (
    globalThis.crypto?.randomUUID?.() ?? `k-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}

export const PAYMENT_ERRORS: Record<string, string> = {
  payment_reversed: 'This payment is already reversed.',
  credit_already_used:
    'Its advance was already used on later invoices; reverse those payments first.',
};

/** Minimum days overdue options for the defaulters filter. */
export const OVERDUE_BUCKETS = [
  { value: 0, label: 'Any overdue' },
  { value: 30, label: '30+ days' },
  { value: 60, label: '60+ days' },
  { value: 90, label: '90+ days' },
];

export const daysTone = (days: number): BadgeTone =>
  days > 90 ? 'danger' : days > 30 ? 'warning' : 'info';
