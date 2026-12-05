import { toMinor } from '../../../shared/utils/money';

/** General ledger (M14, D052). Money is integer minor units; dates are ISO days. */
export type AccountType = 'asset' | 'liability' | 'equity' | 'income' | 'expense';
export type JournalStatus = 'draft' | 'pending' | 'posted' | 'rejected' | 'reversed';
export type SourceType =
  | 'manual'
  | 'fee_invoice'
  | 'fee_payment'
  | 'fee_reversal'
  | 'fee_credit'
  | 'payroll'
  | 'expense'
  | 'income'
  | 'closing'
  | 'reversal';
type Tone = 'neutral' | 'info' | 'primary' | 'success' | 'warning' | 'danger';

export interface Account {
  id: string;
  parent_id: string | null;
  code: string;
  name: string;
  type: AccountType;
  is_group: boolean;
  system_key: string | null;
  is_active: boolean;
  description: string | null;
  depth: number;
  used: boolean;
  debit_minor: number;
  credit_minor: number;
  /** On the account's normal side; groups roll up their children. */
  balance_minor: number;
  /** Set on bank and cash accounts (D054). */
  money_kind?: 'cash' | 'bank' | null;
}

export interface AccountInput {
  parent_id: string | null;
  code: string;
  name: string;
  type?: AccountType;
  is_group: boolean;
  is_active?: boolean;
  description?: string;
}

export interface FiscalYear {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  status: 'open' | 'closed';
  locked_through: string | null;
  closed_at: string | null;
  is_current: boolean;
}

export interface FiscalYearInput {
  name: string;
  start_date: string;
  end_date: string;
}

export interface JournalSummary {
  id: string;
  number: string | null;
  date: string;
  branch_id: string;
  branch_name: string;
  source_type: SourceType;
  memo: string | null;
  status: JournalStatus;
  total_minor: number;
  created_at: string;
  created_by_name: string;
}

export interface JournalLine {
  line_no: number;
  account_id: string;
  account_code: string;
  account_name: string;
  account_type: AccountType;
  debit_minor: number;
  credit_minor: number;
  memo: string | null;
}

export interface JournalRef {
  id: string;
  number: string | null;
}

export interface Journal extends JournalSummary {
  fiscal_year_id: string;
  source_id: string | null;
  lines: JournalLine[];
  submitted_at: string | null;
  decided_by_name: string;
  decided_at: string | null;
  reject_reason: string | null;
  posted_at: string | null;
  reversal_of: JournalRef | null;
  reversed_by: JournalRef | null;
}

export interface LineInput {
  account_id: string;
  debit_minor: number;
  credit_minor: number;
  memo?: string;
}

export interface VoucherInput {
  branch_id: string;
  date: string;
  memo?: string;
  lines: LineInput[];
  submit?: boolean;
}

export type JournalAction = 'submit' | 'approve' | 'reject';

export interface JournalFilter {
  branch_id?: string;
  account_id?: string;
  status?: JournalStatus;
  source_type?: SourceType;
  from?: string;
  to?: string;
  q?: string;
  limit?: number;
  cursor?: string;
}

export interface PeriodFilter {
  branch_id?: string;
  from?: string;
  to?: string;
}

export interface LedgerLine {
  entry_id: string;
  number: string | null;
  date: string;
  source_type: SourceType;
  branch_name: string;
  memo: string | null;
  account_code: string;
  debit_minor: number;
  credit_minor: number;
  balance_minor: number;
}

export interface Ledger {
  account: Account;
  from: string;
  to: string;
  opening_minor: number;
  debit_minor: number;
  credit_minor: number;
  closing_minor: number;
  lines: LedgerLine[];
  truncated: boolean;
}

export interface TrialRow {
  account_id: string;
  code: string;
  name: string;
  type: AccountType;
  opening_minor: number;
  debit_minor: number;
  credit_minor: number;
  closing_debit_minor: number;
  closing_credit_minor: number;
}

export interface TrialBalance {
  from: string;
  to: string;
  rows: TrialRow[];
  debit_minor: number;
  credit_minor: number;
  closing_debit_minor: number;
  closing_credit_minor: number;
  balanced: boolean;
}

export const ACCOUNT_TYPES: AccountType[] = ['asset', 'liability', 'equity', 'income', 'expense'];

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  asset: 'Asset',
  liability: 'Liability',
  equity: 'Equity',
  income: 'Income',
  expense: 'Expense',
};

export const JOURNAL_STATUS: Record<JournalStatus, { label: string; tone: Tone }> = {
  draft: { label: 'Draft', tone: 'neutral' },
  pending: { label: 'Awaiting approval', tone: 'warning' },
  posted: { label: 'Posted', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'danger' },
  reversed: { label: 'Reversed', tone: 'neutral' },
};

export const SOURCE_LABEL: Record<SourceType, string> = {
  manual: 'Voucher',
  fee_invoice: 'Fee invoice',
  fee_payment: 'Fee payment',
  fee_reversal: 'Payment reversal',
  fee_credit: 'Credit note',
  payroll: 'Payroll',
  expense: 'Expense',
  income: 'Income',
  closing: 'Year-end closing',
  reversal: 'Reversal',
};

/** Friendly messages for the API's rule codes. */
export const ACCOUNT_ERRORS: Record<string, string> = {
  account_code_taken: 'Another account already uses this code.',
  system_account: 'Built-in accounts can’t be deactivated or deleted.',
  account_in_use: 'This account has journal lines; deactivate it instead.',
  account_has_children: 'Move or delete the accounts under it first.',
  no_fiscal_year: 'No fiscal year covers this date. Add one under Fiscal years.',
  period_locked: 'The books are locked for this date.',
  year_closed: 'That fiscal year is closed.',
  year_not_over: 'A fiscal year can be closed once it has ended.',
  open_vouchers: 'Approve, reject or delete the draft and pending vouchers in that period first.',
  fiscal_year_overlap: 'This overlaps another fiscal year.',
  not_manual: 'Automatic postings are reversed from the fee, payroll or expense record.',
  invalid_status: 'Someone else changed this voucher. Reload and try again.',
};

/** Assets and expenses grow with debits; the rest with credits. */
export function debitNormal(t: AccountType): boolean {
  return t === 'asset' || t === 'expense';
}

/** A voucher line as typed: amounts are text until saved. */
export interface DraftLine {
  account_id: string;
  debit: string;
  credit: string;
  memo: string;
}

export interface VoucherCheck {
  debit: number;
  credit: number;
  difference: number;
  /** Per-line problem (index → message). */
  lineErrors: Record<number, string>;
  /** Whole-voucher problem, or null when it can be saved. */
  error: string | null;
}

/** Mirrors the API's CheckLines: ≥ 2 lines, each one side above zero on an account, debits = credits. */
export function checkVoucher(lines: DraftLine[]): VoucherCheck {
  let debit = 0;
  let credit = 0;
  const lineErrors: Record<number, string> = {};
  lines.forEach((l, i) => {
    const d = l.debit.trim() ? toMinor(l.debit) : 0;
    const c = l.credit.trim() ? toMinor(l.credit) : 0;
    if (d === null || c === null) lineErrors[i] = 'Enter an amount like 1,250 or 1250.50.';
    else if (d > 0 === c > 0) lineErrors[i] = 'Enter either a debit or a credit.';
    else if (!l.account_id) lineErrors[i] = 'Choose an account.';
    debit += d ?? 0;
    credit += c ?? 0;
  });
  let error: string | null = null;
  if (lines.length < 2) error = 'A voucher needs at least two lines.';
  else if (Object.keys(lineErrors).length) error = 'Fix the highlighted lines.';
  else if (debit !== credit) error = 'Debits and credits must be equal.';
  return { debit, credit, difference: debit - credit, lineErrors, error };
}

export function toLineInputs(lines: DraftLine[]): LineInput[] {
  return lines.map((l) => ({
    account_id: l.account_id,
    debit_minor: l.debit.trim() ? (toMinor(l.debit) ?? 0) : 0,
    credit_minor: l.credit.trim() ? (toMinor(l.credit) ?? 0) : 0,
    memo: l.memo.trim() || undefined,
  }));
}

/** Last day of the month of an ISO day. */
export function monthEnd(iso: string): string {
  const [y, m] = iso.split('-').map(Number);
  const d = new Date(Date.UTC(y, m, 0));
  return d.toISOString().slice(0, 10);
}

export function isMonthEnd(iso: string): boolean {
  return monthEnd(iso) === iso;
}

/** Month ends from start to end inclusive (lock choices). */
export function monthEnds(start: string, end: string): string[] {
  const out: string[] = [];
  let [y, m] = start.split('-').map(Number);
  for (;;) {
    const e = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    if (e > end) break;
    out.push(e);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

/** The fiscal year containing a day, as the API names it (FY 2026–27). */
export function fiscalYearFor(
  iso: string,
  startMonth: number,
): { start: string; end: string; name: string } {
  const [y0, m] = iso.split('-').map(Number);
  const y = m < startMonth ? y0 - 1 : y0;
  const start = `${y}-${String(startMonth).padStart(2, '0')}-01`;
  const endD = new Date(Date.UTC(y + 1, startMonth - 1, 0));
  const end = endD.toISOString().slice(0, 10);
  const ey = endD.getUTCFullYear();
  const name = ey !== y ? `FY ${y}–${String(ey % 100).padStart(2, '0')}` : `FY ${y}`;
  return { start, end, name };
}

/** "2026-07-31" → "July 2026". */
export function monthLabel(iso: string): string {
  const [y, m] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** A ledger balance with its side: positive is the account's normal side. */
export function sideOf(balance: number, type: AccountType): 'Dr' | 'Cr' | '' {
  if (balance === 0) return '';
  const normalDebit = debitNormal(type);
  return balance > 0 === normalDebit ? 'Dr' : 'Cr';
}
