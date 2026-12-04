export type InvoiceStatus = 'issued' | 'partially_paid' | 'paid' | 'void';
export type PeriodKind = 'monthly' | 'installment';
export type BatchStatus = 'queued' | 'running' | 'done' | 'failed';

export const INVOICE_STATUS: Record<
  InvoiceStatus,
  { label: string; tone: 'info' | 'warning' | 'success' | 'neutral' }
> = {
  issued: { label: 'Unpaid', tone: 'info' },
  partially_paid: { label: 'Part paid', tone: 'warning' },
  paid: { label: 'Paid', tone: 'success' },
  void: { label: 'Void', tone: 'neutral' },
};

export interface InvoiceSummary {
  id: string;
  branch_id: string;
  academic_year_id: string;
  student_id: string;
  student_name: string;
  admission_no: string;
  batch_id: string | null;
  number: string;
  period_label: string;
  issue_date: string;
  due_date: string;
  gross_minor: number;
  discount_minor: number;
  fine_minor: number;
  net_minor: number;
  paid_minor: number;
  balance_minor: number;
  status: InvoiceStatus;
  created_at: string;
}

export interface DiscountPart {
  discount_type_id: string;
  name: string;
  amount_minor: number;
}

export interface InvoiceLine {
  id?: string;
  fee_head_id: string;
  fee_head_code?: string;
  description: string;
  gross_minor: number;
  discount_minor: number;
  net_minor: number;
  discount_breakdown: DiscountPart[];
}

export interface InvoiceFine {
  id: string;
  kind: 'late_fee' | 'waiver';
  amount_minor: number;
  reason: string | null;
  created_by: string | null;
  created_at: string;
}

export interface Invoice extends InvoiceSummary {
  enrollment_id: string;
  fee_structure_id: string | null;
  voided_reason: string | null;
  voided_by: string | null;
  voided_at: string | null;
  lines: InvoiceLine[];
  fines: InvoiceFine[];
}

export interface InvoicePeriod {
  kind: PeriodKind;
  /** YYYY-MM, monthly only. */
  month?: string;
  installment_seq?: number;
  issue_date?: string;
  due_date?: string;
}

export interface BatchRequest extends InvoicePeriod {
  branch_id: string;
  academic_year_id: string;
  class_ids?: string[];
  section_ids?: string[];
}

export type SkipReason =
  | 'no_fee_structure'
  | 'billed_monthly'
  | 'billed_by_installment'
  | 'nothing_due'
  | 'no_such_installment';

export const SKIP_REASON: Record<string, string> = {
  no_fee_structure: 'No fee structure for the class',
  billed_monthly: 'Billed monthly (no installment plan)',
  billed_by_installment: 'Billed by installments',
  nothing_due: 'Nothing due this period',
  no_such_installment: 'Plan has no such installment',
};

export interface Skipped {
  student_id: string;
  student_name: string;
  reason: SkipReason | string;
}

export interface InvoiceBatch {
  id: string;
  branch_id: string;
  academic_year_id: string;
  kind: PeriodKind;
  period_label: string;
  issue_date: string;
  scope: { class_ids?: string[] | null; section_ids?: string[] | null };
  status: BatchStatus;
  total_invoices: number;
  total_net_minor: number;
  skipped: Skipped[];
  error: string | null;
  created_by: string | null;
  created_at: string;
  finished_at: string | null;
}

export interface BatchPreviewClass {
  class_id: string;
  invoices: number;
  gross_minor: number;
  discount_minor: number;
  net_minor: number;
}

export interface BatchPreview {
  period_label: string;
  issue_date: string;
  students: number;
  invoices: number;
  already_invoiced: number;
  gross_minor: number;
  discount_minor: number;
  net_minor: number;
  classes: BatchPreviewClass[];
  skipped: Skipped[];
}

export interface YearDates {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
}

export interface SectionOption {
  id: string;
  class_id: string;
  name: string;
}

export interface InvoiceFilters {
  q?: string;
  status?: InvoiceStatus | '';
  period?: string;
  class_id?: string;
  section_id?: string;
  /** Due date passed with a balance left. */
  overdue?: boolean;
}

export const INVOICE_ERRORS: Record<string, string> = {
  invoice_has_payments: 'Only unpaid invoices can be voided; reverse the payments first.',
  year_closed: 'This academic year is closed.',
  period_outside_year: 'The period is outside the academic year.',
  no_fine: 'There is no fine left to waive.',
  forbidden: "You don't have permission to do that.",
};

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** Every month of a year as YYYY-MM, start to end inclusive. */
export function monthsBetween(start: string, end: string): string[] {
  const out: string[] = [];
  let y = Number(start.slice(0, 4));
  let m = Number(start.slice(5, 7));
  const last = end.slice(0, 7);
  for (let guard = 0; guard < 36; guard++) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    if (key > last) break;
    out.push(key);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

/** "2026-04" → "April 2026", "I2" → "Installment 2"; anything else as is. */
export function periodText(label: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(label);
  if (m) return `${MONTH_NAMES[Number(m[2]) - 1]} ${m[1]}`;
  const i = /^I(\d+)$/.exec(label);
  if (i) return `Installment ${i[1]}`;
  return label;
}

/** True when the due date has passed and something is still owed. */
export function isOverdue(
  i: Pick<InvoiceSummary, 'due_date' | 'balance_minor' | 'status'>,
  today: string,
): boolean {
  return i.status !== 'void' && i.balance_minor > 0 && i.due_date < today;
}

export function daysLate(due: string, today: string): number {
  return Math.max(0, Math.round((Date.parse(today) - Date.parse(due)) / 86_400_000));
}

export function todayIso(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** The month to suggest for a new batch: this month if inside the year, else the year's first month. */
export function defaultMonth(months: string[], today: string): string {
  const cur = today.slice(0, 7);
  return months.includes(cur) ? cur : (months[0] ?? cur);
}

/** Net of waivers: late fees minus waived amounts, never below zero. */
export function fineTotal(fines: InvoiceFine[]): number {
  return Math.max(
    0,
    fines.reduce((a, f) => a + (f.kind === 'late_fee' ? f.amount_minor : -f.amount_minor), 0),
  );
}
