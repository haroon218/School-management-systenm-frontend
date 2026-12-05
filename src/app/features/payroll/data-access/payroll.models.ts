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
