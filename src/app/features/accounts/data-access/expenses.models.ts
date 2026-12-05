import { toMinor } from '../../../shared/utils/money';

/** Expenses, other income and bank/cash accounts (M14 3.8, D054). Money is integer minor units. */
type Tone = 'neutral' | 'info' | 'primary' | 'success' | 'warning' | 'danger';

export type MoneyKind = 'cash' | 'bank';
export type BillStatus = 'draft' | 'pending' | 'approved' | 'rejected' | 'void';
export type BillAction = 'submit' | 'approve' | 'reject' | 'void';

export interface MoneyAccount {
  id: string;
  code: string;
  name: string;
  kind: MoneyKind;
  bank_name: string | null;
  account_number: string | null;
  is_active: boolean;
  built_in: boolean;
  /** Debit balance: money held. */
  balance_minor: number;
}

export interface MoneyAccountInput {
  name: string;
  kind: MoneyKind;
  bank_name?: string;
  account_number?: string;
  is_active?: boolean;
}

export interface Vendor {
  id: string;
  name: string;
  contact: string | null;
  phone: string | null;
  email: string | null;
  tax_number: string | null;
  address: string | null;
  is_active: boolean;
  outstanding_minor: number;
}

export interface VendorInput {
  name: string;
  contact?: string;
  phone?: string;
  email?: string;
  tax_number?: string;
  address?: string;
  is_active?: boolean;
}

export interface BillSummary {
  id: string;
  number: string;
  bill_date: string;
  due_date: string | null;
  branch_id: string;
  branch_name: string;
  vendor_id: string | null;
  vendor_name: string | null;
  reference: string | null;
  memo: string | null;
  total_minor: number;
  paid_minor: number;
  /** Still to pay; approved bills only. */
  due_minor: number;
  status: BillStatus;
  created_at: string;
}

export interface BillLine {
  line_no: number;
  account_id: string;
  account_code: string;
  account_name: string;
  description: string | null;
  amount_minor: number;
}

export interface BillPayment {
  id: string;
  paid_on: string;
  amount_minor: number;
  reference: string | null;
  status: 'posted' | 'void';
  money_account_id: string;
  money_account_name: string;
  journal_number: string | null;
  created_at: string;
}

export interface Bill extends BillSummary {
  lines: BillLine[];
  payments: BillPayment[];
  reject_reason: string | null;
  created_by_name: string;
  submitted_at: string | null;
  decided_by_name: string;
  decided_at: string | null;
  voided_at: string | null;
  journal_entry_id: string | null;
  journal_number: string | null;
}

export interface BillLineInput {
  account_id: string;
  description?: string;
  amount_minor: number;
}

export interface BillInput {
  branch_id: string;
  vendor_id?: string;
  bill_date: string;
  due_date?: string;
  reference?: string;
  memo?: string;
  lines: BillLineInput[];
  submit?: boolean;
}

export interface BillPaymentInput {
  money_account_id: string;
  paid_on: string;
  amount_minor: number;
  reference?: string;
}

export interface BillFilter {
  branch_id?: string;
  vendor_id?: string;
  status?: BillStatus;
  unpaid?: boolean;
  from?: string;
  to?: string;
  q?: string;
  limit?: number;
  cursor?: string;
}

export interface Income {
  id: string;
  number: string;
  received_on: string;
  branch_id: string;
  branch_name: string;
  income_account_id: string;
  income_account_code: string;
  income_account_name: string;
  money_account_id: string;
  money_account_name: string;
  amount_minor: number;
  received_from: string | null;
  reference: string | null;
  memo: string | null;
  status: 'posted' | 'void';
  journal_number: string | null;
  created_at: string;
}

export interface IncomeInput {
  branch_id: string;
  received_on: string;
  income_account_id: string;
  money_account_id: string;
  amount_minor: number;
  received_from?: string;
  reference?: string;
  memo?: string;
}

export interface IncomeFilter {
  branch_id?: string;
  account_id?: string;
  from?: string;
  to?: string;
  q?: string;
  limit?: number;
  cursor?: string;
}

export const BILL_STATUS: Record<BillStatus, { label: string; tone: Tone }> = {
  draft: { label: 'Draft', tone: 'neutral' },
  pending: { label: 'Awaiting approval', tone: 'warning' },
  approved: { label: 'Approved', tone: 'info' },
  rejected: { label: 'Rejected', tone: 'danger' },
  void: { label: 'Void', tone: 'neutral' },
};

/** The status a person sees: approved bills read as paid, part paid or unpaid. */
export function billState(b: Pick<BillSummary, 'status' | 'paid_minor' | 'total_minor'>): {
  label: string;
  tone: Tone;
} {
  if (b.status !== 'approved') return BILL_STATUS[b.status];
  if (b.paid_minor >= b.total_minor) return { label: 'Paid', tone: 'success' };
  if (b.paid_minor > 0) return { label: 'Part paid', tone: 'warning' };
  return { label: 'Unpaid', tone: 'info' };
}

/** True when an approved bill's due date has passed and something is still owed. */
export function isOverdue(b: Pick<BillSummary, 'due_date' | 'due_minor'>, today: string): boolean {
  return !!b.due_date && b.due_minor > 0 && b.due_date < today;
}

/** Friendly messages for the API's rule codes. */
export const EXPENSE_ERRORS: Record<string, string> = {
  vendor_exists: 'A vendor with this name already exists.',
  bill_paid: 'Void the bill’s payments first.',
  system_account: 'Built-in accounts can’t be deactivated.',
  account_code_taken: 'Another account already uses this code.',
  period_locked: 'The books are locked for this date.',
  year_closed: 'That fiscal year is closed.',
  no_fiscal_year: 'No fiscal year covers this date. Add one under Fiscal years.',
  invalid_status: 'Someone else changed this record. Reload and try again.',
};

/** A bill line as typed: the amount is text until saved. */
export interface DraftBillLine {
  account_id: string;
  description: string;
  amount: string;
}

export interface BillCheck {
  total: number;
  lineErrors: Record<number, string>;
  error: string | null;
}

/** At least one line; each has an account and an amount above zero. */
export function checkBill(lines: DraftBillLine[]): BillCheck {
  let total = 0;
  const lineErrors: Record<number, string> = {};
  lines.forEach((l, i) => {
    const n = l.amount.trim() ? toMinor(l.amount) : 0;
    if (n === null) lineErrors[i] = 'Enter an amount like 1,250 or 1250.50.';
    else if (n <= 0) lineErrors[i] = 'Enter an amount above zero.';
    else if (!l.account_id) lineErrors[i] = 'Choose an expense account.';
    total += n ?? 0;
  });
  let error: string | null = null;
  if (!lines.length) error = 'A bill needs at least one line.';
  else if (Object.keys(lineErrors).length) error = 'Fix the highlighted lines.';
  return { total, lineErrors, error };
}

export function toBillLines(lines: DraftBillLine[]): BillLineInput[] {
  return lines.map((l) => ({
    account_id: l.account_id,
    amount_minor: toMinor(l.amount) ?? 0,
    description: l.description.trim() || undefined,
  }));
}
