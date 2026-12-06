/** Mirrors backend `GET /school/subscription` (5.7, D083). */

export type UsageKey = 'students' | 'branches' | 'storage_mb' | 'sms_credits';

export interface UsageMeter {
  key: UsageKey;
  used: number;
  /** -1 = unlimited. */
  limit: number;
}

export interface PlanOffer {
  code: string;
  name: string;
  price_monthly_minor: number;
  price_yearly_minor: number;
  currency: string;
  limits: Partial<Record<UsageKey, number>>;
  features: string[];
}

/** One product module for this school (D084): an enabled module outside the plan is an add-on. */
export interface SchoolModule {
  code: string;
  name: string;
  core: boolean;
  in_plan: boolean;
  enabled: boolean;
}

export interface Subscription {
  status: 'trial' | 'active' | 'past_due' | 'suspended' | 'cancelled';
  trial_ends_at: string | null;
  plan: PlanOffer;
  billing_cycle: 'monthly' | 'yearly';
  subscription_status: string;
  current_period_end: string | null;
  usage: UsageMeter[];
  staff: number;
  plans: PlanOffer[];
  /** Absent from older API versions. */
  modules?: SchoolModule[];
}

export type ModuleKind = 'plan' | 'addon' | 'off';

/** In the plan, switched on as an add-on, or not available. */
export function moduleKind(m: SchoolModule): ModuleKind {
  return !m.enabled ? 'off' : m.in_plan ? 'plan' : 'addon';
}

export const USAGE_META: Record<
  UsageKey,
  {
    label: string;
    icon: 'graduation-cap' | 'landmark' | 'archive' | 'message-square';
    unit: string;
  }
> = {
  students: { label: 'Active students', icon: 'graduation-cap', unit: '' },
  branches: { label: 'Branches', icon: 'landmark', unit: '' },
  storage_mb: { label: 'File storage', icon: 'archive', unit: 'MB' },
  sms_credits: { label: 'SMS this month', icon: 'message-square', unit: '' },
};

export type MeterTone = 'primary' | 'warning' | 'danger';

/** Share of the limit used (0–100, capped), or null when unlimited. */
export function usedPct(m: Pick<UsageMeter, 'used' | 'limit'>): number | null {
  if (m.limit < 0) return null;
  if (m.limit === 0) return 100;
  return Math.min(100, Math.round((m.used / m.limit) * 100));
}

/** Amber from 75 %, red from 90 % (and at the limit). */
export function meterTone(m: Pick<UsageMeter, 'used' | 'limit'>): MeterTone {
  const pct = usedPct(m);
  if (pct === null) return 'primary';
  return pct >= 90 ? 'danger' : pct >= 75 ? 'warning' : 'primary';
}

/** "1,248", or "18.4 GB" for storage. */
export function formatAmount(key: UsageKey, n: number): string {
  if (key === 'storage_mb') {
    return n >= 1024
      ? `${(n / 1024).toLocaleString(undefined, { maximumFractionDigits: 1 })} GB`
      : `${n.toLocaleString()} MB`;
  }
  return n.toLocaleString();
}

/** "Unlimited", or the limit formatted. */
export function formatLimit(key: UsageKey, limit: number | undefined): string {
  return limit === undefined || limit < 0 ? 'Unlimited' : formatAmount(key, limit);
}

/** What's left, for the hint under a meter. */
export function meterHint(m: UsageMeter): string {
  if (m.limit < 0) return 'Unlimited on your plan';
  const left = m.limit - m.used;
  if (left <= 0)
    return m.key === 'students' || m.key === 'branches'
      ? 'Limit reached: new ones are refused'
      : 'Limit reached';
  return `${formatAmount(m.key, left)} left`;
}

/** Whole days until the trial ends (0 when it ended). */
export function trialDaysLeft(
  s: Pick<Subscription, 'status' | 'trial_ends_at'>,
  now = new Date(),
): number | null {
  if (s.status !== 'trial' || !s.trial_ends_at) return null;
  return Math.max(0, Math.ceil((new Date(s.trial_ends_at).getTime() - now.getTime()) / 86_400_000));
}

/** Modules a plan includes ("*" = everything). */
export function moduleCount(p: PlanOffer, total = 25): number {
  return p.features.includes('*') ? total : p.features.length;
}

/** Per-month price in minor units for a cycle (yearly = a twelfth, half up). */
export function perMonthMinor(p: PlanOffer, cycle: 'monthly' | 'yearly'): number {
  return cycle === 'monthly' ? p.price_monthly_minor : Math.round(p.price_yearly_minor / 12);
}

/** Whole-percent saving of yearly over twelve monthly payments (0 when none). */
export function yearlySavingPct(p: PlanOffer): number {
  const twelve = p.price_monthly_minor * 12;
  if (!twelve || !p.price_yearly_minor) return 0;
  return Math.max(0, Math.round(((twelve - p.price_yearly_minor) / twelve) * 100));
}

/** Price 0 on a non-trial plan = priced per school ("Custom"). */
export function isCustomPrice(p: PlanOffer): boolean {
  return p.price_monthly_minor === 0 && p.price_yearly_minor === 0 && p.code !== 'trial';
}
