import { toMinor } from '../../../shared/utils/money';
/** Payroll setup (M13, D049): components, structures and employee salary revisions. Money is integer minor units. */

export type ComponentKind = 'earning' | 'deduction';
export type CalcType = 'fixed' | 'percent_of_basic';

export interface SalaryComponent {
  id: string;
  name: string;
  code: string;
  kind: ComponentKind;
  calc: CalcType;
  /** Basis points of basic (4500 = 45 %); null for fixed components. */
  rate_bp: number | null;
  is_basic: boolean;
  is_taxable: boolean;
  is_active: boolean;
  sort: number;
}

export interface SalaryComponentInput {
  name: string;
  code?: string;
  kind: ComponentKind;
  calc: CalcType;
  rate_bp?: number;
  is_taxable: boolean;
  is_active: boolean;
  sort: number;
}

export interface StructureLine {
  component_id: string;
  /** Default amount for a fixed component; null = entered per person. */
  amount_minor: number | null;
  /** Rate override for a percentage component; null = the component's rate. */
  rate_bp: number | null;
}

export interface SalaryStructure {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  /** Staff on this structure today. */
  employees: number;
  lines: StructureLine[];
}

export interface SalaryStructureInput {
  name: string;
  description?: string;
  is_active: boolean;
  lines: { component_id: string; amount_minor?: number; rate_bp?: number }[];
}

export interface SalaryLine {
  component_id: string;
  code: string;
  name: string;
  kind: ComponentKind;
  is_taxable: boolean;
  rate_bp?: number | null;
  amount_minor: number;
  /** One-time lines (codes OT_E_* / OT_D_*) point at their payroll adjustment (P1, API D105). */
  ref_id?: string;
}

export interface Breakdown {
  lines: SalaryLine[];
  gross_minor: number;
  deductions_minor: number;
  net_minor: number;
}

export interface SalaryRevision extends Breakdown {
  id: string;
  structure_id: string;
  structure_name: string;
  effective_from: string;
  effective_to: string | null;
  /** Per-person amounts by component id. */
  amounts: Record<string, number>;
  reason: string | null;
  created_by_name?: string;
  created_at: string;
  is_current: boolean;
}

export interface EmployeeSalary {
  employee_id: string;
  employee_name: string;
  employee_code: string;
  current: SalaryRevision | null;
  /** Newest first. */
  history: SalaryRevision[];
}

export interface SalaryRevisionInput {
  structure_id: string;
  effective_from: string;
  amounts: Record<string, number>;
  reason?: string;
}

export interface SalaryRow {
  employee_id: string;
  full_name: string;
  employee_code: string;
  branch_id: string;
  status: string;
  designation_name: string;
  has_salary: boolean;
  effective_from: string | null;
  structure_name: string;
  gross_minor: number;
  deductions_minor: number;
  net_minor: number;
}

export interface SalaryRegister {
  rows: SalaryRow[];
  totals: {
    employees: number;
    missing: number;
    gross_minor: number;
    deductions_minor: number;
    net_minor: number;
  };
}

export interface RegisterFilter {
  q?: string;
  missing?: boolean;
}

export const PAYROLL_ERRORS: Record<string, string> = {
  component_code_taken: 'Another component already uses this code.',
  component_in_use: 'Structures use this component, so its type and calculation can’t change.',
  basic_fixed: 'Basic salary is always an active, fixed earning.',
  structure_name_taken: 'Another structure already has this name.',
  structure_inactive: 'That structure isn’t in use.',
  revision_order:
    'Revisions are added in date order; pick a date after the latest revision’s start.',
  not_latest_revision: 'Only the latest revision can be deleted.',
  amount_required: 'Enter an amount for every component without a default.',
  amount_not_in_structure: 'An amount was given for a component that isn’t in the structure.',
  negative_net: 'Deductions are more than the gross salary.',
};

/** 4500 → "45%", 833 → "8.33%". */
export function percentLabel(bp: number): string {
  const whole = Math.trunc(bp / 100);
  const frac = bp % 100;
  return frac ? `${whole}.${String(frac).padStart(2, '0').replace(/0$/, '')}%` : `${whole}%`;
}

/** "8.33" → 833; null unless a non-negative percentage with up to 2 decimals (≤ 1000 %). */
export function toBp(text: string | number | null | undefined): number | null {
  const m = /^(\d{1,4})(?:\.(\d{1,2}))?$/.exec(String(text ?? '').trim());
  if (!m) return null;
  const bp = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  return bp <= 100000 ? bp : null;
}

/** Percentage of basic, rounded half-up to the paisa — same as the API. */
export function percentOf(basic: number, bp: number): number {
  return Math.floor((basic * bp + 5000) / 10000);
}

/** Fixed components of a structure that take a per-person amount (basic always; others may override a default). */
export function amountComponents(
  components: SalaryComponent[],
  structure: SalaryStructure,
): { component: SalaryComponent; default: number | null }[] {
  const lines = new Map(structure.lines.map((l) => [l.component_id, l]));
  return components
    .filter((c) => c.calc === 'fixed' && lines.has(c.id))
    .map((c) => ({ component: c, default: lines.get(c.id)!.amount_minor }));
}

/**
 * Prices a structure for one person, mirroring the API's `Compute`: basic and fixed components take the person's
 * amount or the structure default; percentages apply to basic. Returns an error code instead of throwing.
 */
export function computeSalary(
  components: SalaryComponent[],
  structure: SalaryStructure,
  amounts: Record<string, number>,
): Breakdown | { error: string } {
  const lines = new Map(structure.lines.map((l) => [l.component_id, l]));
  for (const id of Object.keys(amounts))
    if (!lines.has(id)) return { error: 'amount_not_in_structure' };
  const fixed = (c: SalaryComponent): number | null => {
    if (amounts[c.id] !== undefined) return amounts[c.id];
    return lines.get(c.id)!.amount_minor;
  };
  const basicComp = components.find((c) => c.is_basic && lines.has(c.id));
  if (!basicComp) return { error: 'no_basic' };
  const basic = fixed(basicComp);
  if (basic === null) return { error: 'amount_required' };
  const out: Breakdown = { lines: [], gross_minor: 0, deductions_minor: 0, net_minor: 0 };
  for (const c of components) {
    const l = lines.get(c.id);
    if (!l) continue;
    const line: SalaryLine = {
      component_id: c.id,
      code: c.code,
      name: c.name,
      kind: c.kind,
      is_taxable: c.is_taxable,
      amount_minor: 0,
    };
    if (c.calc === 'percent_of_basic') {
      const rate = l.rate_bp ?? c.rate_bp ?? 0;
      line.rate_bp = rate;
      line.amount_minor = percentOf(basic, rate);
    } else {
      const v = fixed(c);
      if (v === null) return { error: 'amount_required' };
      if (v < 0) return { error: 'negative_amount' };
      line.amount_minor = v;
    }
    if (c.kind === 'deduction') out.deductions_minor += line.amount_minor;
    else out.gross_minor += line.amount_minor;
    out.lines.push(line);
  }
  out.net_minor = out.gross_minor - out.deductions_minor;
  if (out.net_minor < 0) return { error: 'negative_net' };
  return out;
}

export const isBreakdown = (b: Breakdown | { error: string }): b is Breakdown => !('error' in b);

// ── Payroll runs (3.4, D050) ──

export type RunStatus = 'draft' | 'computed' | 'approved' | 'paid' | 'locked';
export type PayMode = 'bank' | 'cash' | 'cheque';

export const RUN_STATUS: Record<
  RunStatus,
  { label: string; tone: 'neutral' | 'info' | 'primary' | 'success' | 'warning' }
> = {
  draft: { label: 'Draft', tone: 'neutral' },
  computed: { label: 'Computed', tone: 'info' },
  approved: { label: 'Approved', tone: 'primary' },
  paid: { label: 'Paid', tone: 'success' },
  locked: { label: 'Locked', tone: 'neutral' },
};

export const PAY_MODE_LABEL: Record<PayMode, string> = {
  bank: 'Bank transfer',
  cash: 'Cash',
  cheque: 'Cheque',
};

export interface PayAccount {
  pay_mode: PayMode;
  bank_name: string | null;
  account_title: string | null;
  account_number: string | null;
}

export interface PayrollRunSummary {
  id: string;
  branch_id: string;
  branch_name: string;
  /** YYYY-MM */
  period: string;
  status: RunStatus;
  employees: number;
  gross_minor: number;
  deductions_minor: number;
  net_minor: number;
  /** The school's scheme contributions (D107). */
  employer_minor?: number;
  skipped_count: number;
  paid_on: string | null;
}

export interface PayslipRow {
  id: string;
  employee_id: string;
  employee_name: string;
  employee_code: string;
  designation_name: string;
  /** Half-day steps. */
  payable_days: number;
  unpaid_leave_days: number;
  absent_days: number;
  gross_minor: number;
  deductions_minor: number;
  net_minor: number;
  pay_mode: PayMode;
  /** Held back from bulk payment and the bank file (D109). */
  held?: boolean;
  hold_reason?: string | null;
  paid_minor?: number;
  outstanding_minor?: number;
  /** When the payslip was last emailed (D110). */
  emailed_at?: string | null;
}

export interface PayrollRun extends PayrollRunSummary {
  skipped: { employee_id: string; employee_name: string; employee_code: string; reason: string }[];
  note: string | null;
  computed_at: string | null;
  computed_by_name: string;
  approved_at: string | null;
  approved_by_name: string;
  payment_ref: string | null;
  paid_by_name: string;
  locked_at: string | null;
  /** D109: held payslips and what is still owed. */
  held_count?: number;
  paid_minor?: number;
  outstanding_minor?: number;
  /** Payslips emailed at least once (D110). */
  emailed_count?: number;
  payslips: PayslipRow[];
}

export interface Payslip extends PayslipRow {
  payroll_run_id: string;
  period: string;
  run_status: RunStatus;
  branch_name: string;
  days_in_month: number;
  lines: SalaryLine[];
  bank_name: string | null;
  account_title: string | null;
  account_number: string | null;
  paid_on: string | null;
  /** Scheme contributions (D107); employee shares are also SC_ deduction lines. */
  contributions?: Contribution[];
  employer_minor?: number;
  /** Earlier months settled here (D108); negative = recovered. The total is the ARREARS / ARREARS_REC line. */
  arrears?: ArrearMonth[];
  /** Payments made against this payslip (D109). */
  payments?: SlipPayment[];
  /** What the school chose to show (D110); null when not shown. */
  ytd?: SlipYTD | null;
  leave?: SlipLeave[] | null;
  attendance?: SlipAttendance | null;
  email_count?: number;
}

// ── Payslips out (P6, API D110) ──

export interface PayslipOptions {
  email_on_lock: boolean;
  show_ytd: boolean;
  show_leave: boolean;
  show_attendance: boolean;
}

export const DEFAULT_PAYSLIP_OPTIONS: PayslipOptions = {
  email_on_lock: false,
  show_ytd: true,
  show_leave: false,
  show_attendance: false,
};

/** Tax year to date: approved, paid or locked months plus this payslip. */
export interface SlipYTD {
  fiscal_year: string;
  from_period: string;
  months: number;
  gross_minor: number;
  tax_minor: number;
  deductions_minor: number;
  net_minor: number;
  employer_minor: number;
}

/** A leave type's balance for the payslip's calendar year, as it stands now. */
export interface SlipLeave {
  name: string;
  code: string;
  is_paid: boolean;
  allowed: number;
  used: number;
  remaining: number;
}

export interface SlipAttendance {
  marked: number;
  present: number;
  late: number;
  half_day: number;
  absent: number;
  on_leave: number;
  left_early: number;
  overtime_minutes: number;
}

export interface EmailResult {
  sent: number;
  held: number;
  no_email: { payslip_id: string; employee_name: string; employee_code: string }[];
}

/** "20 present · 2 late · 1 absent · 1h 35m overtime" — same wording as the API's email. */
export function attendanceText(a: SlipAttendance): string {
  if (!a.marked) return 'No attendance marked';
  const parts: string[] = [];
  const add = (n: number, label: string) => n > 0 && parts.push(`${n} ${label}`);
  add(a.present, 'present');
  add(a.late, 'late');
  add(a.half_day, 'half day');
  add(a.absent, 'absent');
  add(a.on_leave, 'on leave');
  add(a.left_early, 'left early');
  if (a.overtime_minutes > 0)
    parts.push(
      `${Math.floor(a.overtime_minutes / 60)}h ${String(a.overtime_minutes % 60).padStart(2, '0')}m overtime`,
    );
  return parts.join(' · ');
}

/** Toast text for an email request: "9 payslips emailed · 2 without an email address". */
export function emailResultText(r: EmailResult): string {
  const parts = [`${r.sent} ${r.sent === 1 ? 'payslip' : 'payslips'} emailed`];
  if (r.no_email.length) parts.push(`${r.no_email.length} without an email address`);
  if (r.held) parts.push(`${r.held} held`);
  return parts.join(' · ');
}

export interface SlipPayment {
  id: string;
  amount_minor: number;
  paid_on: string;
  mode: PayMode;
  reference: string | null;
  created_by_name: string;
  created_at: string;
}

export interface SlipPaymentInput {
  /** Defaults to all that is still owed. */
  amount_minor?: number;
  paid_on: string;
  mode?: PayMode;
  reference?: string;
}

/** Where a payslip stands on payment (D109). */
export type SlipPayState = 'held' | 'unpaid' | 'part_paid' | 'paid';

export function slipPayState(s: PayslipRow): SlipPayState {
  const paid = s.paid_minor ?? 0;
  if (s.held) return 'held';
  if (paid <= 0) return s.net_minor === 0 ? 'paid' : 'unpaid';
  return paid >= s.net_minor ? 'paid' : 'part_paid';
}

export const SLIP_PAY_STATE: Record<
  SlipPayState,
  { label: string; tone: 'neutral' | 'warning' | 'info' | 'success' }
> = {
  held: { label: 'Held', tone: 'warning' },
  unpaid: { label: 'Unpaid', tone: 'neutral' },
  part_paid: { label: 'Part-paid', tone: 'info' },
  paid: { label: 'Paid', tone: 'success' },
};

/** What a new payment against a payslip would be refused for, or null. */
export function slipPaymentProblem(
  slip: PayslipRow,
  runStatus: RunStatus,
  amountMinor: number | null,
): string | null {
  if (runStatus !== 'approved' && runStatus !== 'paid') return 'Approve the run before paying.';
  if (slip.held) return 'Release the payslip before paying it.';
  const owed = slip.outstanding_minor ?? slip.net_minor - (slip.paid_minor ?? 0);
  if (owed <= 0) return 'This payslip is fully paid.';
  if (amountMinor !== null && amountMinor <= 0) return 'Enter an amount above zero.';
  if (amountMinor !== null && amountMinor > owed) return 'The amount is more than what is owed.';
  return null;
}

export interface ArrearMonth {
  period: string;
  amount_minor: number;
  taxable_minor: number;
}

export interface MyPayslip {
  id: string;
  period: string;
  run_status: RunStatus;
  paid_on: string | null;
  branch_name: string;
  gross_minor: number;
  deductions_minor: number;
  net_minor: number;
}

export type RunAction = 'approve' | 'reopen' | 'lock';

export const RUN_ERRORS: Record<string, string> = {
  run_exists: 'There’s already a payroll run for this branch and month.',
  future_period: 'Payroll can’t be run for a month that hasn’t started.',
  empty_run: 'No payslips were computed; check that staff have salaries.',
  invalid_status: 'The run has moved on; reload and try again.',
  not_approved: 'Approve the run before downloading the bank file.',
  pdf_unavailable: 'PDF downloads aren’t set up on this server.',
  has_payments: 'Some payslips are already paid, so the run can’t be reopened.',
  pay_outstanding:
    'Pay or settle every payslip before locking. Held or part-paid pay is still owed.',
};

/** "2026-03" → "March 2026". */
export function periodLabel(period: string): string {
  const [y, m] = period.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** 1 → "1 day", 1.5 → "1.5 days". */
export function daysText(n: number): string {
  return n === 1 ? '1 day' : `${n} days`;
}

/** Pay for `days` (half-day steps) at gross ÷ days in month, rounded half-up — same as the API. */
export function dayPay(gross: number, days: number, dim: number): number {
  const halves = Math.round(days * 2);
  return Math.floor((gross * halves + dim) / (2 * dim));
}

// ── Loans, advances and tax (3.5, D051) ──

export type LoanKind = 'loan' | 'advance';
export type LoanStatus = 'active' | 'completed' | 'cancelled';

export const LOAN_KIND_LABEL: Record<LoanKind, string> = {
  loan: 'Loan',
  advance: 'Salary advance',
};

export const LOAN_STATUS: Record<
  LoanStatus,
  { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' }
> = {
  active: { label: 'Recovering', tone: 'info' },
  completed: { label: 'Repaid', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

export interface LoanRecovery {
  /** YYYY-MM */
  period: string;
  amount_minor: number;
  run_status: RunStatus;
}

export interface Loan {
  id: string;
  employee_id: string;
  employee_name: string;
  employee_code: string;
  kind: LoanKind;
  principal_minor: number;
  installment_minor: number;
  /** YYYY-MM */
  start_period: string;
  reason: string | null;
  status: LoanStatus;
  recovered_minor: number;
  outstanding_minor: number;
  created_at: string;
  cancelled_at: string | null;
  /** Detail only. */
  recoveries?: LoanRecovery[];
}

export interface LoanInput {
  employee_id: string;
  kind: LoanKind;
  principal_minor: number;
  /** Ignored for an advance. */
  installment_minor: number;
  start_period: string;
  reason?: string;
}

export const LOAN_ERRORS: Record<string, string> = {
  employee_left: 'This employee leaves before the first instalment is due.',
  invalid_status: 'Only an active loan can be cancelled.',
};

/** Months to repay: ceil(principal ÷ instalment). */
export function instalments(principal: number, installment: number): number {
  return installment > 0 ? Math.ceil(principal / installment) : 0;
}

export interface TaxSlab {
  from_minor: number;
  to_minor: number | null;
  fixed_minor: number;
  rate_bp: number;
}

export interface TaxTable {
  fiscal_year: number;
  /** "2026–27" */
  label: string;
  start_month: number;
  /** YYYY-MM */
  from: string;
  to: string;
  slabs: TaxSlab[];
}

export interface TaxMonth {
  period: string;
  gross_minor: number;
  taxable_minor: number;
  tax_minor: number;
}

export interface TaxCertificate {
  employee_id: string;
  employee_name: string;
  employee_code: string;
  fiscal_year: number;
  label: string;
  from: string;
  to: string;
  months: TaxMonth[];
  gross_minor: number;
  taxable_minor: number;
  tax_minor: number;
}

/** Yearly tax: the last band starting at or below income; fixed + rate × (income − from), half-up (API rule). */
export function annualTax(slabs: TaxSlab[], income: number): number {
  if (income <= 0) return 0;
  let band: TaxSlab | undefined;
  for (const s of slabs) if (s.from_minor <= income) band = s;
  if (!band) return 0;
  return band.fixed_minor + Math.floor(((income - band.from_minor) * band.rate_bp + 5000) / 10000);
}

/** Monthly withholding: a twelfth of the yearly tax on monthly taxable pay × 12. */
export function monthlyTax(slabs: TaxSlab[], monthlyTaxable: number): number {
  return Math.floor((annualTax(slabs, monthlyTaxable * 12) + 6) / 12);
}

/** Same checks as the API; returns the first bad index and why, or null. */
export function slabProblem(slabs: TaxSlab[]): { index: number; message: string } | null {
  for (let i = 0; i < slabs.length; i++) {
    const s = slabs[i];
    const prev = slabs[i - 1];
    const last = i === slabs.length - 1;
    let message = '';
    if (i === 0 && s.from_minor !== 0) message = 'The first slab must start at 0.';
    else if (prev && prev.to_minor !== s.from_minor)
      message = 'Each slab must start where the previous one ends.';
    else if (s.to_minor !== null && s.to_minor <= s.from_minor)
      message = 'A slab must end above where it starts.';
    else if (s.to_minor === null && !last) message = 'Only the last slab can be open-ended.';
    else if (s.to_minor !== null && last) message = 'The last slab must be open-ended.';
    else if (s.rate_bp < 0 || s.rate_bp > 10000 || s.fixed_minor < 0)
      message = 'Rates are 0–100 % and fixed amounts can’t be negative.';
    if (message) return { index: i, message };
  }
  return null;
}

/** The tax year a date falls in, by the year it starts. */
export function fiscalYearOf(iso: string, startMonth: number): number {
  const [y, m] = iso.split('-').map(Number);
  return m >= startMonth ? y : y - 1;
}

/** 2026 → "2026–27" (or "2026" for a calendar tax year). */
export function fiscalYearLabel(year: number, startMonth: number): string {
  return startMonth === 1 ? String(year) : `${year}–${String((year + 1) % 100).padStart(2, '0')}`;
}

// ---- One-time earnings and deductions per run (P1, API D105) ----

export type AdjustmentKind = 'earning' | 'deduction';
export type AdjustmentCategory =
  'bonus' | 'arrears' | 'allowance' | 'overtime' | 'fine' | 'recovery' | 'other';

export const EARNING_CATEGORIES: AdjustmentCategory[] = [
  'bonus',
  'arrears',
  'allowance',
  'overtime',
  'other',
];
export const DEDUCTION_CATEGORIES: AdjustmentCategory[] = ['fine', 'recovery', 'other'];
export const CATEGORY_LABEL: Record<AdjustmentCategory, string> = {
  bonus: 'Bonus',
  arrears: 'Arrears',
  allowance: 'Allowance',
  overtime: 'Overtime',
  fine: 'Fine',
  recovery: 'Recovery',
  other: 'Other',
};

export const categoriesOf = (k: AdjustmentKind) =>
  k === 'earning' ? EARNING_CATEGORIES : DEDUCTION_CATEGORIES;

/** The kind a category decides on its own ('' for "other"). */
export function kindOfCategory(c: string): AdjustmentKind | '' {
  if (['bonus', 'arrears', 'allowance', 'overtime'].includes(c)) return 'earning';
  if (c === 'fine' || c === 'recovery') return 'deduction';
  return '';
}

export interface AdjustmentInput {
  employee_id: string;
  kind: AdjustmentKind;
  category: AdjustmentCategory;
  label: string;
  amount_minor: number;
  is_taxable: boolean;
  note: string;
}

export interface AdjustmentRow extends AdjustmentInput {
  id: string;
  employee_name: string;
  employee_code: string;
  /** What the computed payslip carries (deductions are capped at net pay); null before compute. */
  applied_minor: number | null;
  created_at: string;
}

export interface RecoveryRow {
  loan_id: string;
  employee_id: string;
  employee_name: string;
  employee_code: string;
  kind: LoanKind;
  installment_minor: number;
  outstanding_minor: number;
  override_minor: number | null;
  note: string;
  planned_minor: number;
  recovered_minor: number | null;
}

export interface RunAdjustments {
  editable: boolean;
  computed: boolean;
  items: AdjustmentRow[];
  recoveries: RecoveryRow[];
  earnings_minor: number;
  deductions_minor: number;
}

export interface AdjustmentImportRecord extends AdjustmentInput {
  employee_name: string;
  employee_code: string;
  row: number;
}

export interface AdjustmentImport {
  records: AdjustmentImportRecord[];
  problems: { row: number; message: string }[];
  columns: string[];
}

export const ADJUSTMENT_ERRORS: Record<string, string> = {
  run_not_editable: 'Reopen the run to change its one-time pay.',
  too_many_adjustments: 'A run can hold up to 2000 one-time items.',
  not_in_run: "This person isn't on this run's staff for the month.",
  kind: "That category doesn't fit an earning or deduction.",
  max: "That's more than the balance still owed.",
};

/** Whether a payslip line came from a one-time adjustment. */
export const isOneTime = (l: Pick<SalaryLine, 'code' | 'ref_id'>) =>
  !!l.ref_id || l.code.startsWith('OT_');

/** "5,000" or "1250.50" (major units) → minor units; null when not an amount above zero. */
export function parseMajor(text: string): number | null {
  const n = toMinor(text.replace(/\s/g, ''));
  return n && n <= 100_000_000_000 ? n : null;
}

function importHeader(h: string): string {
  const n = h
    .toLowerCase()
    .trim()
    .replace(/\./g, '')
    .replace(/[_\-/]/g, ' ')
    .replace(/#/g, 'no')
    .split(/\s+/)
    .join(' ');
  const map: Record<string, string[]> = {
    employee_code: [
      'employee code',
      'emp code',
      'employee no',
      'employee id',
      'staff code',
      'staff id',
      'code',
      'emp id',
      'emp no',
    ],
    kind: ['type', 'kind', 'earning or deduction'],
    category: ['category', 'head', 'item'],
    label: ['label', 'description', 'name on payslip', 'title'],
    amount: ['amount', 'value', 'amount rs', 'amount pkr'],
    taxable: ['taxable', 'is taxable', 'tax'],
    note: ['note', 'notes', 'remarks', 'comment', 'reason'],
  };
  for (const [k, names] of Object.entries(map)) if (names.includes(n)) return k;
  return 'ignored';
}

/** Splits CSV text into rows (quotes, commas or semicolons). */
export function csvRows(text: string): string[][] {
  text = text.replace(/^\uFEFF/, '');
  const first = text.split('\n', 1)[0];
  const sep = (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/** Reads a one-time pay sheet against the run's staff by employee code (mirrors the API, D105). */
export function parseAdjustmentRows(
  rows: string[][],
  staff: { id: string; name: string; code: string }[],
): AdjustmentImport {
  const out: AdjustmentImport = { records: [], problems: [], columns: [] };
  if (rows.length < 2) {
    out.problems.push({ row: 1, message: 'The file has a header row but no items.' });
    return out;
  }
  const col: Record<string, number> = {};
  out.columns = rows[0].map((h, i) => {
    let k = importHeader(h);
    if (k !== 'ignored' && k in col) k = 'ignored';
    if (k !== 'ignored') col[k] = i;
    return k;
  });
  if (!('employee_code' in col) || !('amount' in col) || !('category' in col || 'kind' in col)) {
    out.problems.push({
      row: 1,
      message: 'The header needs employee code, amount, and a category or type column.',
    });
    return out;
  }
  const byCode = new Map(staff.map((e) => [e.code.toLowerCase(), e]));
  const cell = (r: string[], k: string) => (k in col ? (r[col[k]] ?? '').trim() : '');
  rows.slice(1).forEach((r, n) => {
    const row = n + 2;
    if (r.every((c) => !c.trim())) return;
    const bad = (message: string) => out.problems.push({ row, message });
    const code = cell(r, 'employee_code');
    const e = byCode.get(code.toLowerCase());
    if (!e) return bad(`No one with employee code “${code}” is on this run.`);
    let cat = cell(r, 'category').toLowerCase();
    let kind: string = cell(r, 'kind').toLowerCase();
    if (['e', 'earning', 'earnings', 'addition', 'add', '+'].includes(kind)) kind = 'earning';
    else if (['d', 'deduction', 'deductions', 'less', '-'].includes(kind)) kind = 'deduction';
    else if (!kind) kind = kindOfCategory(cat);
    else return bad('Type should be earning or deduction.');
    if (!cat) cat = 'other';
    if (!kind || !categoriesOf(kind as AdjustmentKind).includes(cat as AdjustmentCategory))
      return bad(
        'Use a category of bonus, arrears, allowance, overtime or other (earnings), or fine, recovery or other (deductions); “other” needs a type.',
      );
    const amount = parseMajor(cell(r, 'amount'));
    if (amount === null) return bad('The amount should be a number above zero.');
    const t = cell(r, 'taxable').toLowerCase();
    if (!['', 'no', 'n', 'false', '0', 'yes', 'y', 'true', '1'].includes(t))
      return bad('Taxable should be yes or no.');
    const label = cell(r, 'label');
    const note = cell(r, 'note');
    if (label.length > 60 || note.length > 200)
      return bad('Keep the label to 60 characters and the note to 200.');
    out.records.push({
      row,
      employee_id: e.id,
      employee_name: e.name,
      employee_code: e.code,
      kind: kind as AdjustmentKind,
      category: cat as AdjustmentCategory,
      label,
      amount_minor: amount,
      is_taxable: kind === 'earning' && ['yes', 'y', 'true', '1'].includes(t),
      note,
    });
    return undefined;
  });
  if (!out.records.length && !out.problems.length)
    out.problems.push({ row: 1, message: 'The file has a header row but no items.' });
  return out;
}

// ── Attendance rules into pay (P2, D106) ──

export type OvertimeBasis = 'off' | 'gross' | 'component' | 'hourly';

export interface AttendanceRules {
  /** Every N late marks dock `late_halves` half days; 0 = off. */
  late_count: number;
  late_halves: 1 | 2;
  early_count: number;
  early_halves: 1 | 2;
  overtime_basis: OvertimeBasis;
  overtime_component_id: string | null;
  overtime_hourly_minor: number | null;
  /** 15000 = 1.5 ×. */
  overtime_multiplier_bp: number;
  /** A working day in minutes, for the hourly rate on a monthly basis. */
  work_minutes: number;
  overtime_taxable: boolean;
}

export const DEFAULT_ATTENDANCE_RULES: AttendanceRules = {
  late_count: 0,
  late_halves: 1,
  early_count: 0,
  early_halves: 1,
  overtime_basis: 'off',
  overtime_component_id: null,
  overtime_hourly_minor: null,
  overtime_multiplier_bp: 15000,
  work_minutes: 480,
  overtime_taxable: true,
};

export const OVERTIME_BASIS_LABEL: Record<OvertimeBasis, string> = {
  off: 'No overtime pay',
  gross: 'Gross salary',
  component: 'One salary component',
  hourly: 'A fixed hourly rate',
};

/** Half days docked for `count` marks at every `every` → `halves`: 7 lates at 3 → ½ day = 2 halves. */
export function dockedHalves(count: number, every: number, halves: number): number {
  return every > 0 && count >= every ? Math.floor(count / every) * halves : 0;
}

/**
 * Overtime pay for `minutes`: the monthly basis ÷ days in month ÷ working hours (or a fixed hourly
 * rate) × hours × multiplier, rounded half up — same as the API.
 */
export function overtimePay(
  r: AttendanceRules,
  monthlyBasis: number,
  dim: number,
  minutes: number,
): number {
  if (minutes <= 0 || r.overtime_basis === 'off') return 0;
  if (r.overtime_basis === 'hourly') {
    const rate = r.overtime_hourly_minor ?? 0;
    return Math.floor((rate * minutes * r.overtime_multiplier_bp + 300_000) / 600_000);
  }
  const den = dim * r.work_minutes * 10_000;
  if (monthlyBasis <= 0 || den <= 0) return 0;
  return Math.floor(
    (monthlyBasis * minutes * r.overtime_multiplier_bp + Math.floor(den / 2)) / den,
  );
}

/** 90 → "1.5 h", 125 → "2 h 5 min". */
export function hoursLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (m === 0) return `${h} h`;
  if (m === 30) return `${h}.5 h`;
  if (h === 0) return `${m} min`;
  return `${h} h ${m} min`;
}

/** "Every 3 late arrivals dock half a day." — or why nothing is docked. */
export function dockRuleText(what: string, every: number, halves: number): string {
  if (!every) return `${what} are not docked.`;
  const plural =
    every === 1 ? what.replace(/s$/, '').toLowerCase() : `${every} ${what.toLowerCase()}`;
  return `Every ${plural} ${every === 1 ? 'docks' : 'dock'} ${halves === 1 ? 'half a day' : 'a full day'}.`;
}

/** The first problem with a rule set as a field and message, or null. */
export function attendanceRulesProblem(
  r: AttendanceRules,
): { field: string; message: string } | null {
  if (r.late_count < 0 || r.late_count > 31 || !Number.isInteger(r.late_count))
    return { field: 'late_count', message: 'Use 0 (off) to 31.' };
  if (r.early_count < 0 || r.early_count > 31 || !Number.isInteger(r.early_count))
    return { field: 'early_count', message: 'Use 0 (off) to 31.' };
  if (r.overtime_multiplier_bp < 10000 || r.overtime_multiplier_bp > 40000)
    return { field: 'overtime_multiplier_bp', message: 'Use a multiplier from 1 to 4.' };
  if (r.work_minutes < 60 || r.work_minutes > 960)
    return { field: 'work_minutes', message: 'A working day is 1 to 16 hours.' };
  if (r.overtime_basis === 'component' && !r.overtime_component_id)
    return { field: 'overtime_component_id', message: 'Choose the component overtime is paid on.' };
  if (r.overtime_basis === 'hourly' && !(r.overtime_hourly_minor && r.overtime_hourly_minor > 0))
    return { field: 'overtime_hourly_minor', message: 'Enter the hourly rate.' };
  return null;
}

// ── Statutory and voluntary schemes (P3, D107) ──

export type SchemeCategory =
  | 'provident_fund'
  | 'eobi'
  | 'social_security'
  | 'pension'
  | 'health_insurance'
  | 'gratuity'
  | 'other';
export type ShareCalc = 'none' | 'percent' | 'fixed';

export interface SchemeInput {
  name: string;
  code: string;
  category: SchemeCategory;
  /** Earned basic or regular gross, after leave and attendance docking. */
  base: 'basic' | 'gross';
  employee_calc: ShareCalc;
  employee_rate_bp: number | null;
  employee_fixed_minor: number | null;
  employer_calc: ShareCalc;
  employer_rate_bp: number | null;
  employer_fixed_minor: number | null;
  base_ceiling_minor: number | null;
  employee_cap_minor: number | null;
  employer_cap_minor: number | null;
  employee_tax_deductible: boolean;
  membership: 'all' | 'enrolled';
  is_active: boolean;
}

export interface Scheme extends SchemeInput {
  id: string;
  member_count: number;
  used: boolean;
}

export interface SchemeMember {
  employee_id: string;
  employee_name: string;
  employee_code: string;
  branch_name: string;
  member_number: string | null;
}

export interface Contribution {
  scheme_id: string;
  code: string;
  name: string;
  category: SchemeCategory;
  base_minor: number;
  employee_minor: number;
  employer_minor: number;
}

export interface ContributionReport {
  scheme: Scheme;
  from: string;
  to: string;
  employees: number;
  employee_minor: number;
  employer_minor: number;
  rows: {
    period: string;
    branch_name: string;
    employee_id: string;
    employee_name: string;
    employee_code: string;
    member_number: string | null;
    base_minor: number;
    employee_minor: number;
    employer_minor: number;
  }[];
}

export const SCHEME_CATEGORY_LABEL: Record<SchemeCategory, string> = {
  provident_fund: 'Provident fund',
  eobi: 'EOBI',
  social_security: 'Social security',
  pension: 'Pension',
  health_insurance: 'Health insurance',
  gratuity: 'Gratuity',
  other: 'Other',
};

export const SCHEME_ERRORS: Record<string, string> = {
  scheme_used: 'This scheme is on payslips. Switch it off instead of deleting it.',
  too_many_schemes: 'A school can have at most 50 schemes.',
};

const blank: SchemeInput = {
  name: '',
  code: '',
  category: 'other',
  base: 'basic',
  employee_calc: 'none',
  employee_rate_bp: null,
  employee_fixed_minor: null,
  employer_calc: 'none',
  employer_rate_bp: null,
  employer_fixed_minor: null,
  base_ceiling_minor: null,
  employee_cap_minor: null,
  employer_cap_minor: null,
  employee_tax_deductible: false,
  membership: 'all',
  is_active: true,
};

/** Starting points for a new scheme; schools check the current statutory rates before saving. */
export const SCHEME_TEMPLATES: { label: string; hint: string; input: SchemeInput }[] = [
  {
    label: 'Provident fund',
    hint: '10 % of basic from staff, matched by the school',
    input: {
      ...blank,
      name: 'Provident fund',
      code: 'PF',
      category: 'provident_fund',
      employee_calc: 'percent',
      employee_rate_bp: 1000,
      employer_calc: 'percent',
      employer_rate_bp: 1000,
    },
  },
  {
    label: 'EOBI',
    hint: 'Fixed monthly amounts from staff and the school',
    input: {
      ...blank,
      name: 'EOBI',
      code: 'EOBI',
      category: 'eobi',
      employee_calc: 'fixed',
      employee_fixed_minor: 37000,
      employer_calc: 'fixed',
      employer_fixed_minor: 185000,
    },
  },
  {
    label: 'Gratuity',
    hint: "One month's basic a year, accrued by the school (8.33 %)",
    input: {
      ...blank,
      name: 'Gratuity',
      code: 'GRAT',
      category: 'gratuity',
      employer_calc: 'percent',
      employer_rate_bp: 833,
    },
  },
  {
    label: 'Health insurance',
    hint: 'Enrolled staff, a fixed premium shared',
    input: {
      ...blank,
      name: 'Health insurance',
      code: 'HI',
      category: 'health_insurance',
      base: 'gross',
      employee_calc: 'fixed',
      employee_fixed_minor: 50000,
      employer_calc: 'fixed',
      employer_fixed_minor: 100000,
      membership: 'enrolled',
    },
  },
  { label: 'Blank scheme', hint: 'Set every share yourself', input: { ...blank } },
];

/** "10 % of basic", "Rs 370", "—". `money` formats a minor amount. */
export function shareLabel(
  calc: ShareCalc,
  rateBp: number | null,
  fixed: number | null,
  base: 'basic' | 'gross',
  money: (minor: number) => string,
): string {
  if (calc === 'percent' && rateBp != null) return `${percentLabel(rateBp)} of ${base}`;
  if (calc === 'fixed' && fixed != null) return money(fixed);
  return '—';
}

/** Both shares on a monthly base, like the API: base capped at the ceiling, then each share capped. */
export function contribute(
  s: SchemeInput,
  base: number,
): { base: number; employee: number; employer: number } {
  const b = Math.max(0, s.base_ceiling_minor != null ? Math.min(base, s.base_ceiling_minor) : base);
  const share = (
    calc: ShareCalc,
    rate: number | null,
    fixed: number | null,
    cap: number | null,
  ) => {
    let v = 0;
    if (calc === 'percent' && rate != null) v = Math.floor((b * rate + 5000) / 10000);
    if (calc === 'fixed' && fixed != null) v = fixed;
    return Math.max(0, cap != null ? Math.min(v, cap) : v);
  };
  return {
    base: b,
    employee: share(
      s.employee_calc,
      s.employee_rate_bp,
      s.employee_fixed_minor,
      s.employee_cap_minor,
    ),
    employer: share(
      s.employer_calc,
      s.employer_rate_bp,
      s.employer_fixed_minor,
      s.employer_cap_minor,
    ),
  };
}

/** The first problem with a scheme as a field and message, or null (mirrors the API). */
export function schemeProblem(s: SchemeInput): { field: string; message: string } | null {
  if (!s.name.trim()) return { field: 'name', message: 'Enter a name.' };
  if (!/^[A-Z0-9_]{1,12}$/.test(s.code.trim().toUpperCase()))
    return { field: 'code', message: 'Use 1–12 capital letters, digits or _.' };
  if (s.employee_calc === 'none' && s.employer_calc === 'none')
    return { field: 'employee_calc', message: 'Give the employee, the school or both a share.' };
  if (s.category === 'gratuity' && s.employee_calc !== 'none')
    return { field: 'employee_calc', message: 'Gratuity is paid by the school only.' };
  for (const who of ['employee', 'employer'] as const) {
    const calc = s[`${who}_calc`];
    const rate = s[`${who}_rate_bp`];
    const fixed = s[`${who}_fixed_minor`];
    if (calc === 'percent' && (rate == null || rate < 1 || rate > 10000))
      return { field: `${who}_rate_bp`, message: 'Enter a rate above 0 % and up to 100 %.' };
    if (calc === 'fixed' && (fixed == null || fixed <= 0))
      return { field: `${who}_fixed_minor`, message: 'Enter an amount above zero.' };
  }
  for (const f of ['base_ceiling_minor', 'employee_cap_minor', 'employer_cap_minor'] as const) {
    const v = s[f];
    if (v != null && v <= 0)
      return { field: f, message: 'Leave it empty for no limit, or enter an amount above zero.' };
  }
  return null;
}

// ── Increments and arrears (P4, D108) ──

export const NIL_COMPONENT = '00000000-0000-0000-0000-000000000000';

export interface IncrementInput {
  label: string;
  effective_from: string;
  mode: 'percent' | 'fixed';
  /** earnings: every fixed earning (percent only); percent-of-basic lines follow basic anyway. */
  target: 'basic' | 'earnings';
  rate_bp: number | null;
  amount_minor: number | null;
  round_to_minor: number;
  branch_id?: string | null;
  department_ids?: string[];
  designation_ids?: string[];
  /** Salary structures act as pay grades. */
  structure_ids?: string[];
  employment_types?: string[];
  employee_ids?: string[];
}

export type IncrementSkip =
  | 'no_salary'
  | 'not_after_latest'
  | 'before_joining'
  | 'after_exit'
  | 'structure_inactive'
  | 'no_change'
  | string;

export interface IncrementRow {
  employee_id: string;
  full_name: string;
  employee_code: string;
  branch_name: string;
  department_name: string;
  designation_name: string;
  structure_name: string;
  current_from: string | null;
  gross_before_minor: number;
  gross_after_minor: number;
  skip: IncrementSkip | null;
}

export interface IncrementPreview {
  rows: IncrementRow[];
  employees: number;
  skipped: number;
  gross_before_minor: number;
  gross_after_minor: number;
  /** Months from the effective date already approved on the old salary (paid as arrears next run). */
  arrears_months: number;
}

export interface Increment {
  id: string;
  label: string;
  effective_from: string;
  mode: 'percent' | 'fixed';
  target: 'basic' | 'earnings';
  rate_bp: number | null;
  amount_minor: number | null;
  round_to_minor: number;
  filters: Record<string, unknown>;
  employees: number;
  /** Revisions of the batch still on record (some may have been deleted one by one). */
  live: number;
  gross_before_minor: number;
  gross_after_minor: number;
  created_by_name: string;
  created_at: string;
}

export const INCREMENT_SKIP_LABEL: Record<string, string> = {
  no_salary: 'No salary yet',
  not_after_latest: 'Has a revision on or after this date',
  before_joining: 'Joins after this date',
  after_exit: 'Leaves before this date',
  structure_inactive: 'Structure not in use',
  no_change: 'No change',
};

export const INCREMENT_ERRORS: Record<string, string> = {
  nothing_to_apply: 'No one in this selection can take the increment.',
  too_many_staff: 'Narrow the selection to at most 2000 staff at a time.',
};

/** "10% of basic", "+Rs 5,000 on basic", "−5% of all earnings". */
export function incrementRuleLabel(
  i: Pick<IncrementInput, 'mode' | 'target' | 'rate_bp' | 'amount_minor'>,
  money: (minor: number) => string,
): string {
  const on = i.target === 'basic' ? 'basic' : 'every fixed earning';
  if (i.mode === 'fixed') {
    const v = i.amount_minor ?? 0;
    return `${v < 0 ? '−' : '+'}${money(Math.abs(v))} on basic`;
  }
  const bp = i.rate_bp ?? 0;
  return `${bp < 0 ? '−' : '+'}${percentLabel(Math.abs(bp))} on ${on}`;
}

/** Signed a × b ÷ c, rounded half away from zero. */
function mulDiv(a: number, b: number, c: number): number {
  if (c <= 0) return 0;
  const n = BigInt(Math.abs(a)) * BigInt(Math.abs(b));
  const q = Number((n + BigInt(Math.floor(c / 2))) / BigInt(c));
  return a < 0 !== b < 0 && q ? -q : q;
}

/** One amount raised by the rule, like the API: percent or fixed, then rounded half-up to `roundTo`, never < 0. */
export function raiseAmount(
  i: Pick<IncrementInput, 'mode' | 'rate_bp' | 'amount_minor' | 'round_to_minor'>,
  v: number,
): number {
  let out = i.mode === 'fixed' ? v + (i.amount_minor ?? 0) : v + mulDiv(v, i.rate_bp ?? 0, 10000);
  const unit = i.round_to_minor;
  if (unit > 1) out = Math.floor((out + Math.floor(unit / 2)) / unit) * unit;
  return Math.max(0, out);
}

/** A field and message for the first problem in an increment, or null. */
export function incrementProblem(i: IncrementInput): { field: string; message: string } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.effective_from))
    return { field: 'effective_from', message: 'Choose the date it takes effect.' };
  if (i.mode === 'percent') {
    if (!i.rate_bp) return { field: 'rate_bp', message: 'Enter the percentage.' };
    if (i.rate_bp < -5000 || i.rate_bp > 20000)
      return { field: 'rate_bp', message: 'Use −50% to 200%.' };
  } else {
    if (i.target !== 'basic')
      return { field: 'target', message: 'A fixed amount is added to basic pay.' };
    if (!i.amount_minor) return { field: 'amount_minor', message: 'Enter the amount to add.' };
  }
  return null;
}

/** Salary-component earnings on a payslip (not one-time pay, overtime or arrears) and their taxable part. */
export function regularEarnings(lines: SalaryLine[]): { earn: number; taxable: number } {
  let earn = 0;
  let taxable = 0;
  for (const l of lines) {
    if (l.kind === 'deduction' || l.component_id === NIL_COMPONENT) continue;
    earn += l.amount_minor;
    if (l.is_taxable) taxable += l.amount_minor;
  }
  return { earn, taxable };
}

/** What an approved month still owes on today's salary (negative: overpaid), as the API works it out (D108). */
export function arrearFor(
  paid: SalaryLine[],
  dueEarn: number,
  dueTax: number,
  settled = 0,
  settledTax = 0,
): { amount: number; taxable: number } {
  const { earn, taxable } = regularEarnings(paid);
  if (!earn) return { amount: 0, taxable: 0 };
  const dock = paid
    .filter((l) => l.kind === 'deduction' && ['UNPAID', 'ABSENT', 'LATE', 'EARLY'].includes(l.code))
    .reduce((a, l) => a + l.amount_minor, 0);
  const kept = Math.max(0, earn - dock);
  return {
    amount: mulDiv(dueEarn - earn, kept, earn) - settled,
    taxable: mulDiv(dueTax - taxable, kept, earn) - settledTax,
  };
}

/** "Arrears (March 2026)", "Arrears (March – May 2026)". */
export function arrearsLabel(prefix: string, from: string, to: string): string {
  if (from === to) return `${prefix} (${periodLabel(from)})`;
  if (from.slice(0, 4) === to.slice(0, 4))
    return `${prefix} (${periodLabel(from).split(' ')[0]} – ${periodLabel(to)})`;
  return `${prefix} (${periodLabel(from)} – ${periodLabel(to)})`;
}

// ── Reimbursement claims (P7, API D111) ──

export type ClaimCategory =
  'travel' | 'meals' | 'supplies' | 'training' | 'medical' | 'phone' | 'other';

export const CLAIM_CATEGORIES: { value: ClaimCategory; label: string }[] = [
  { value: 'travel', label: 'Travel' },
  { value: 'meals', label: 'Meals' },
  { value: 'supplies', label: 'Supplies' },
  { value: 'training', label: 'Training' },
  { value: 'medical', label: 'Medical' },
  { value: 'phone', label: 'Phone and internet' },
  { value: 'other', label: 'Other' },
];

export const CLAIM_CATEGORY_LABEL = Object.fromEntries(
  CLAIM_CATEGORIES.map((c) => [c.value, c.label]),
) as Record<ClaimCategory, string>;

/** submitted → approved (waiting to be paid) → in_payroll (on a run not yet paid) → paid; or rejected / cancelled. */
export type ClaimState =
  'submitted' | 'approved' | 'in_payroll' | 'paid' | 'rejected' | 'cancelled';

export const CLAIM_STATE: Record<
  ClaimState,
  { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' }
> = {
  submitted: { label: 'Waiting for approval', tone: 'warning' },
  approved: { label: 'Approved', tone: 'info' },
  in_payroll: { label: 'In payroll', tone: 'info' },
  paid: { label: 'Paid', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'danger' },
  cancelled: { label: 'Withdrawn', tone: 'neutral' },
};

export type ClaimPayVia = 'payroll' | 'accounts';

export interface ClaimReceipt {
  file_id: string;
  file_name: string;
  mime: string;
  size_bytes: number;
}

export interface Claim {
  id: string;
  employee_id: string;
  employee_name: string;
  employee_code: string;
  category: ClaimCategory;
  title: string;
  /** YYYY-MM-DD */
  expense_date: string;
  amount_minor: number;
  note: string | null;
  state: ClaimState;
  approved_minor: number | null;
  pay_via: ClaimPayVia | null;
  decided_at: string | null;
  decision_note: string | null;
  payroll_run_id: string | null;
  /** YYYY-MM of the run that pays it. */
  run_period: string | null;
  paid_on: string | null;
  paid_mode: 'bank' | 'cash' | null;
  payment_ref: string | null;
  receipt_count: number;
  /** On a single claim only. */
  receipts?: ClaimReceipt[];
  created_at: string;
}

export interface ClaimInput {
  category: ClaimCategory;
  title: string;
  expense_date: string;
  amount_minor: number;
  note?: string;
  /** File ids of receipts uploaded first. */
  receipts?: string[];
}

export interface ClaimDecision {
  approve: boolean;
  approved_minor?: number;
  pay_via?: ClaimPayVia;
  note?: string;
}

export interface ClaimPayment {
  paid_on: string;
  mode: 'bank' | 'cash';
  reference?: string;
}

export interface ClaimFile {
  id: string;
  file_name: string;
  mime: string;
  size_bytes: number;
}

export interface ReceiptLink {
  file_name: string;
  url: string;
  expires_at: string;
}

export const CLAIM_ERRORS: Record<string, string> = {
  no_employee_record: 'Your login isn’t linked to a staff record, so you can’t claim expenses.',
  own_claim: 'You can’t decide your own claim.',
  invalid_status: 'This claim has already moved on; reload to see where it is.',
  not_payable: 'Only an approved claim that no payroll run carries can be paid from Accounts.',
  files_unavailable: 'Receipt uploads aren’t set up on this server.',
  not_your_step: 'This claim is waiting for someone else in its approval workflow.',
};

/** The client-side check of a new claim (the API repeats it); null when fine. */
export function claimProblem(
  input: ClaimInput,
  today: string,
): { field: keyof ClaimInput; message: string } | null {
  if (!input.title.trim()) return { field: 'title', message: 'Say what the expense was for.' };
  if (input.title.trim().length > 120)
    return { field: 'title', message: 'Keep the title to 120 characters.' };
  if (!input.expense_date)
    return { field: 'expense_date', message: 'Pick the date of the expense.' };
  if (input.expense_date > today)
    return { field: 'expense_date', message: 'The expense date can’t be in the future.' };
  const yearAgo = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
  if (input.expense_date < yearAgo)
    return { field: 'expense_date', message: 'Claims are for expenses in the last 12 months.' };
  if (!Number.isInteger(input.amount_minor) || input.amount_minor <= 0)
    return { field: 'amount_minor', message: 'Enter the amount spent.' };
  if ((input.note ?? '').length > 500)
    return { field: 'note', message: 'Keep the note to 500 characters.' };
  return null;
}

/** Where a claim stands, in one line for its drawer. */
export function claimProgress(c: Claim): string {
  switch (c.state) {
    case 'submitted':
      return 'Waiting for a decision.';
    case 'approved':
      return c.pay_via === 'accounts'
        ? 'Approved; Accounts will pay it.'
        : 'Approved; it goes on the next payroll run.';
    case 'in_payroll':
      return `On the ${periodLabel(c.run_period ?? '')} payroll; paid with that salary.`;
    case 'paid':
      return c.run_period
        ? `Paid with the ${periodLabel(c.run_period)} salary.`
        : `Paid by Accounts${c.paid_mode ? ` (${c.paid_mode})` : ''}.`;
    case 'rejected':
      return 'Not approved.';
    case 'cancelled':
      return 'Withdrawn before a decision.';
  }
}
