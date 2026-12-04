/** Fee setup (M07, backend 1.11–1.12): heads, structures + installment plans, discount types, student discounts. */

export type Frequency = 'one_time' | 'monthly' | 'quarterly' | 'term' | 'yearly';

export const FREQUENCIES: { value: Frequency; label: string; short: string }[] = [
  { value: 'monthly', label: 'Monthly', short: '/mo' },
  { value: 'quarterly', label: 'Quarterly', short: '/qtr' },
  { value: 'term', label: 'Per term', short: '/term' },
  { value: 'yearly', label: 'Yearly', short: '/yr' },
  { value: 'one_time', label: 'One time', short: 'once' },
];
export const FREQ_LABEL = Object.fromEntries(FREQUENCIES.map((f) => [f.value, f.label])) as Record<
  Frequency,
  string
>;
export const FREQ_SHORT = Object.fromEntries(FREQUENCIES.map((f) => [f.value, f.short])) as Record<
  Frequency,
  string
>;

export const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export interface FeeHead {
  id: string;
  name: string;
  code: string;
  frequency: Frequency;
  is_refundable: boolean;
  is_taxable: boolean;
  gl_account_id?: string | null;
  sort: number;
  created_at: string;
  updated_at: string;
}

export interface FeeHeadInput {
  name?: string;
  code?: string;
  frequency?: Frequency;
  is_refundable?: boolean;
  is_taxable?: boolean;
  sort?: number;
}

export interface FeeLineInput {
  fee_head_id: string;
  amount_minor: number;
  frequency?: Frequency;
  applicable_months?: number[];
  due_day?: number;
}

export interface FeeLine extends FeeLineInput {
  id: string;
  fee_head_name: string;
  fee_head_code: string;
  frequency: Frequency;
  applicable_months: number[];
  annual_minor: number;
}

export interface Installment {
  seq: number;
  label: string;
  due_date: string;
  percent: number;
  amount_minor: number;
}

export interface InstallmentPlan {
  id: string;
  fee_structure_id: string;
  name: string;
  is_default: boolean;
  installments: Installment[];
  created_at: string;
  updated_at: string;
}

export interface InstallmentPlanInput {
  name: string;
  is_default: boolean;
  installments: { label: string; due_date: string; percent: number }[];
}

export interface FeeStructureSummary {
  id: string;
  branch_id: string;
  academic_year_id: string;
  class_id: string;
  class_name: string;
  student_category: string | null;
  name: string;
  is_active: boolean;
  line_count: number;
  created_at: string;
  updated_at: string;
}

export interface FeeStructure extends FeeStructureSummary {
  annual_total_minor: number;
  lines: FeeLine[];
  installment_plans: InstallmentPlan[];
}

export interface FeeStructureCreate {
  branch_id: string;
  academic_year_id: string;
  class_id: string;
  student_category?: string;
  name: string;
  is_active?: boolean;
  lines?: FeeLineInput[];
}

export type DiscountKind = 'percentage' | 'fixed';
export type DiscountRule = 'manual' | 'sibling' | 'staff_child' | 'early_payment' | 'category';

export const DISCOUNT_RULES: { value: DiscountRule; label: string; hint: string }[] = [
  {
    value: 'manual',
    label: 'Manual',
    hint: 'Granted to individual students (scholarships, hardship).',
  },
  { value: 'sibling', label: 'Sibling', hint: 'Automatic for the 2nd, 3rd … child of a family.' },
  { value: 'staff_child', label: 'Staff child', hint: 'Automatic for children of employees.' },
  { value: 'category', label: 'Student category', hint: 'Automatic for chosen categories.' },
  {
    value: 'early_payment',
    label: 'Early payment',
    hint: 'Applied when paid days before the due date.',
  },
];
export const RULE_LABEL = Object.fromEntries(
  DISCOUNT_RULES.map((r) => [r.value, r.label]),
) as Record<DiscountRule, string>;

export interface DiscountType {
  id: string;
  name: string;
  code: string;
  kind: DiscountKind;
  percent: number | null;
  amount_minor: number | null;
  applies_to_fee_head_ids: string[];
  max_amount_minor: number | null;
  rule: DiscountRule;
  rule_config: Record<string, unknown> | null;
  requires_approval: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type DiscountTypeInput = Partial<
  Omit<
    DiscountType,
    'id' | 'created_at' | 'updated_at' | 'percent' | 'amount_minor' | 'max_amount_minor'
  >
> & { percent?: number; amount_minor?: number; max_amount_minor?: number };

export type DiscountStatus = 'pending' | 'approved' | 'rejected' | 'revoked';

export const DISCOUNT_STATUS: Record<
  DiscountStatus,
  { label: string; tone: 'warning' | 'success' | 'danger' | 'neutral' }
> = {
  pending: { label: 'Pending', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'danger' },
  revoked: { label: 'Revoked', tone: 'neutral' },
};

export interface StudentDiscount {
  id: string;
  student_id: string;
  student_name: string;
  admission_no: string;
  branch_id: string;
  discount_type_id: string;
  discount_name: string;
  kind: DiscountKind;
  academic_year_id: string;
  percent: number | null;
  amount_minor: number | null;
  valid_from: string;
  valid_to: string | null;
  reason: string;
  status: DiscountStatus;
  requested_by: string | null;
  decided_by: string | null;
  decided_at: string | null;
  decision_note: string | null;
  created_at: string;
}

export interface StudentDiscountCreate {
  student_id: string;
  discount_type_id: string;
  academic_year_id: string;
  percent?: number;
  amount_minor?: number;
  valid_from?: string;
  valid_to?: string;
  reason: string;
}

export interface ClassOption {
  id: string;
  name: string;
  sort: number;
}

export interface StudentOption {
  id: string;
  full_name: string;
  admission_no: string;
  class_label?: string;
}

export const FEES_ERRORS: Record<string, string> = {
  fee_head_code_taken: 'Another fee head already uses this code.',
  fee_head_in_use: 'Fee structures use this head; remove it from them first.',
  fee_structure_exists: 'This class already has a fee structure for this year and category.',
  fee_structure_in_use: 'Invoices use this structure; deactivate it instead.',
  year_closed: 'This academic year is closed; its fee setup can’t change.',
  installment_plan_exists: 'This structure already has a plan with this name.',
  discount_code_taken: 'Another discount type already uses this code.',
  discount_type_in_use:
    'Students have live discounts of this type; revoke them or deactivate the type.',
  discount_exists: 'The student already has this discount (pending or approved) for the year.',
  discount_not_manual:
    'Rule-based discounts apply automatically; only manual ones are granted to students.',
  discount_inactive: 'This discount type is inactive.',
  discount_already_decided: 'This discount is no longer pending.',
  forbidden: "You don't have permission to do that.",
};

/** How many times a line is charged per year (term = the year's term count, at least 1). */
export function timesPerYear(freq: Frequency, months: number[] = [], terms = 1): number {
  switch (freq) {
    case 'monthly':
      return months.length || 12;
    case 'quarterly':
      return 4;
    case 'term':
      return Math.max(terms, 1);
    default:
      return 1;
  }
}

/** Installment amounts as the backend splits them: floor of each share, remainder on the last. */
export function splitInstallments(totalMinor: number, percents: number[]): number[] {
  const out = percents.map((p) => Math.floor((totalMinor * Math.round(p * 100)) / 10000));
  if (out.length) out[out.length - 1] += totalMinor - out.reduce((a, b) => a + b, 0);
  return out;
}

/** Plan rows are valid when labelled, dated in order inside the year, and percents (2 dp) sum to 100. */
export function checkPlan(
  rows: { label: string; due_date: string; percent: number | null }[],
  year?: { start_date: string; end_date: string } | null,
): string | null {
  if (!rows.length) return 'Add at least one installment.';
  if (rows.some((r) => !r.label.trim())) return 'Every installment needs a label.';
  if (rows.some((r) => !r.due_date)) return 'Every installment needs a due date.';
  if (
    rows.some(
      (r) =>
        r.percent === null ||
        r.percent <= 0 ||
        Math.abs(r.percent * 100 - Math.round(r.percent * 100)) > 1e-6,
    )
  )
    return 'Percentages must be above 0, with at most 2 decimals.';
  for (let i = 1; i < rows.length; i++)
    if (rows[i].due_date <= rows[i - 1].due_date) return 'Due dates must be in increasing order.';
  if (year && rows.some((r) => r.due_date < year.start_date || r.due_date > year.end_date))
    return 'Due dates must fall inside the academic year.';
  const sum = rows.reduce((a, r) => a + Math.round((r.percent ?? 0) * 100), 0);
  if (sum !== 10000) return `Percentages add up to ${sum / 100}%, not 100%.`;
  return null;
}

/** Even split into n installments (2 dp), the remainder on the last. */
export function evenPercents(n: number): number[] {
  const base = Math.floor(10000 / n);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? 10000 - base * (n - 1) : base) / 100);
}

/** "10% off" / "Rs 500 off" style label for a discount type. */
export function discountValue(
  d: Pick<DiscountType, 'kind' | 'percent' | 'amount_minor' | 'rule' | 'rule_config'>,
  money: (minor: number) => string,
): string {
  if (d.rule === 'sibling') {
    const tiers = Object.entries((d.rule_config ?? {}) as Record<string, number>)
      .sort(([a], [b]) => Number(a) - Number(b))
      .map(([n, p]) => `${ordinal(Number(n))} child ${p}%`);
    return tiers.join(' · ') || 'No tiers';
  }
  return d.kind === 'percentage' ? `${d.percent ?? 0}%` : money(d.amount_minor ?? 0);
}

export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** Normalise a category the way the backend does: snake_case, lower. */
export function normCategory(c: string): string {
  return c
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/** The matrix: per class, the class-default structure (category null) and its amount per head. */
export interface MatrixCell {
  /** Amount in minor units, or null when the class has no line for this head. */
  amount: number | null;
}

/** Lines for one class after matrix edits: keeps each kept line's frequency/months/due day. */
export function mergeLines(
  existing: FeeLine[],
  amounts: Record<string, number | null>,
): FeeLineInput[] {
  const out: FeeLineInput[] = [];
  const byHead = new Map(existing.map((l) => [l.fee_head_id, l]));
  const heads = new Set([...byHead.keys(), ...Object.keys(amounts)]);
  for (const h of heads) {
    const amount = h in amounts ? amounts[h] : (byHead.get(h)?.amount_minor ?? null);
    if (amount === null) continue;
    const prev = byHead.get(h);
    out.push(
      prev
        ? {
            fee_head_id: h,
            amount_minor: amount,
            frequency: prev.frequency,
            applicable_months: prev.applicable_months,
            ...(prev.due_day ? { due_day: prev.due_day } : {}),
          }
        : { fee_head_id: h, amount_minor: amount },
    );
  }
  return out;
}

/** A valid percent: 0.01–100 with at most 2 decimals. */
export function okPercent(text: string): boolean {
  if (!/^\d+(\.\d{1,2})?$/.test(text.trim())) return false;
  const n = Number(text);
  return n > 0 && n <= 100;
}
