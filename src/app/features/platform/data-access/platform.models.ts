/** Mirrors backend `/platform/*` (the platform console, D080). */

export type TenantStatus = 'trial' | 'active' | 'past_due' | 'suspended' | 'cancelled' | 'purged';
export type BillingCycle = 'monthly' | 'yearly';

export interface Money {
  amount_minor: number;
  currency: string;
}

export interface TenantUsage {
  students: number;
  staff: number;
  branches: number;
  users: number;
}

export interface PlatformTenant {
  id: string;
  slug: string;
  name: string;
  status: TenantStatus;
  country: string;
  currency: string;
  plan: { code: string; name: string };
  billing_cycle: BillingCycle;
  subscription_status: string;
  current_period_end: string | null;
  trial_ends_at: string | null;
  mrr: Money;
  usage: TenantUsage;
  last_active_at: string | null;
  created_at: string;
}

export interface StatusEvent {
  id: string;
  from_status: TenantStatus | null;
  to_status: TenantStatus;
  reason: string | null;
  changed_by: string | null;
  created_at: string;
}

/** One product module for one school (5.8, D084). */
export interface ModuleState {
  code: string;
  name: string;
  core: boolean;
  in_plan: boolean;
  enabled: boolean;
  /** The console's per-school switch; null when the plan decides. */
  override: {
    enabled: boolean;
    reason: string | null;
    set_by: string | null;
    updated_at: string;
  } | null;
}

/** Short state line for a module row. */
export function moduleNote(m: ModuleState): string {
  if (m.core) return 'Core · always on';
  if (!m.override) return m.in_plan ? 'In plan' : 'Not in plan';
  return (
    m.override.reason ??
    (m.override.enabled ? 'Switched on for this school' : 'Switched off for this school')
  );
}

/** A staff member or owner the console may view a school as (5.10, D086). */
export interface SchoolMember {
  membership_id: string;
  name: string;
  email: string | null;
  user_type: 'owner' | 'staff';
}

/** A one-time code for the support tab (works once, for two minutes). */
export interface ImpersonateCode {
  code: string;
  code_expires_at: string;
  user_name: string;
  minutes: number;
}

/** One support session in a school's history. */
export interface ImpersonationEvent {
  id: string;
  by: string;
  as: string;
  reason: string;
  minutes: number;
  started_at: string | null;
  expires_at: string | null;
  ended_at: string | null;
  created_at: string;
}

/** "Ended early", "Ran 30 min", "Live", "Link not used". */
export function sessionState(e: ImpersonationEvent, now = new Date()): string {
  if (!e.started_at) return 'Link not used';
  if (e.ended_at) return 'Ended early';
  if (e.expires_at && new Date(e.expires_at) > now) return 'Live';
  return `Ran ${e.minutes} min`;
}

export interface PlatformTenantDetail extends PlatformTenant {
  history: StatusEvent[];
  next_statuses: TenantStatus[];
  /** Absent from older API versions. */
  modules?: ModuleState[];
  impersonations?: ImpersonationEvent[];
}

export interface Plan {
  code: string;
  name: string;
  price_monthly_minor: number;
  price_yearly_minor: number;
  currency: string;
  is_public: boolean;
}

export interface PlatformAnalytics {
  as_of: string;
  total: number;
  live: number;
  paying: number;
  students: number;
  by_status: Partial<Record<TenantStatus, number>>;
  by_plan: { code: string; name: string; tenants: number }[];
  mrr: Money[];
  arr: Money[];
  signups: { month: string; count: number }[];
  churn: {
    window_days: number;
    paying_at_start: number;
    cancelled: number;
    rate_pct: number;
    conversions: number;
  };
  trials_ending: {
    id: string;
    slug: string;
    name: string;
    trial_ends_at: string;
    students: number;
    last_active_at: string | null;
  }[];
}

export interface TenantFilters {
  q: string;
  status: TenantStatus | '';
  plan: string;
}

/** Lifecycle statuses in the order the console shows them. */
export const TENANT_STATUSES: TenantStatus[] = [
  'trial',
  'active',
  'past_due',
  'suspended',
  'cancelled',
];

export type StatusTone = 'info' | 'success' | 'warning' | 'danger' | 'neutral';

export const STATUS_META: Record<TenantStatus, { label: string; tone: StatusTone; hint: string }> =
  {
    trial: { label: 'Trial', tone: 'info', hint: 'Trying the product' },
    active: { label: 'Active', tone: 'success', hint: 'Paying and in good standing' },
    past_due: { label: 'Past due', tone: 'warning', hint: 'Payment failed or overdue' },
    suspended: { label: 'Suspended', tone: 'danger', hint: 'Access paused by the platform' },
    cancelled: { label: 'Cancelled', tone: 'neutral', hint: 'Left the platform' },
    purged: { label: 'Purged', tone: 'neutral', hint: 'Data deleted' },
  };

/** Lifecycle moves the console may make (mirrors the backend's `transitions`). */
export const TRANSITIONS: Partial<Record<TenantStatus, TenantStatus[]>> = {
  trial: ['active', 'past_due', 'suspended', 'cancelled'],
  active: ['past_due', 'suspended', 'cancelled'],
  past_due: ['active', 'suspended', 'cancelled'],
  suspended: ['active', 'cancelled'],
  cancelled: ['active'],
};

/** What each move is called on its button. */
export const MOVE_LABEL: Record<TenantStatus, string> = {
  trial: 'Back to trial',
  active: 'Activate',
  past_due: 'Mark past due',
  suspended: 'Suspend',
  cancelled: 'Cancel subscription',
  purged: 'Purge',
};

export const needsReason = (s: TenantStatus): boolean => s === 'suspended' || s === 'cancelled';

export const paying = (s: TenantStatus): boolean => s === 'active' || s === 'past_due';
export const live = (s: TenantStatus): boolean => s === 'trial' || paying(s);

/** A plan's monthly recurring revenue on a billing cycle (yearly ÷ 12, half up), like the backend. */
export function monthlyMinor(cycle: BillingCycle, monthly: number, yearly: number): number {
  return cycle === 'yearly' ? Math.floor((yearly + 6) / 12) : monthly;
}

/** Whole days from `now` until `iso` (negative when past). */
export function daysUntil(iso: string, now: Date = new Date()): number {
  return Math.ceil((new Date(iso).getTime() - now.getTime()) / 86_400_000);
}

/** "today", "3 days ago", "2 months ago" — for last sign-in. */
export function ago(iso: string | null, now: Date = new Date()): string {
  if (!iso) return 'Never';
  const mins = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 60_000));
  if (mins < 60) return mins <= 1 ? 'Just now' : `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return days === 1 ? 'Yesterday' : `${days} days ago`;
  const months = Math.round(days / 30);
  return months < 12 ? `${months} mo ago` : `${Math.round(months / 12)} y ago`;
}

/** Whether a school has gone quiet: nobody signed in for 14 days (or ever). */
export function dormant(t: Pick<PlatformTenant, 'last_active_at'>, now = new Date()): boolean {
  return (
    !t.last_active_at || now.getTime() - new Date(t.last_active_at).getTime() > 14 * 86_400_000
  );
}

export function matches(t: PlatformTenant, f: TenantFilters): boolean {
  if (f.status && t.status !== f.status) return false;
  if (f.plan && t.plan.code !== f.plan) return false;
  const q = f.q.trim().toLowerCase();
  return !q || t.name.toLowerCase().includes(q) || t.slug.toLowerCase().includes(q);
}

/** "Jan", "Feb" … from "2026-01". */
export function monthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(undefined, {
    month: 'short',
    timeZone: 'UTC',
  });
}

/**
 * The analytics the backend computes, from a tenant list and lifecycle history — used by demo mode so the
 * console reacts to status and plan changes made in the demo.
 */
export function analyse(
  tenants: PlatformTenant[],
  history: Record<string, StatusEvent[]>,
  now: Date,
): PlatformAnalytics {
  const a: PlatformAnalytics = {
    as_of: now.toISOString(),
    total: 0,
    live: 0,
    paying: 0,
    students: 0,
    by_status: {},
    by_plan: [],
    mrr: [],
    arr: [],
    signups: [],
    churn: { window_days: 30, paying_at_start: 0, cancelled: 0, rate_pct: 0, conversions: 0 },
    trials_ending: [],
  };
  const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
  for (let i = 0; i < 12; i++) {
    const d = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + i, 1));
    a.signups.push({ month: d.toISOString().slice(0, 7), count: 0 });
  }
  const mrr = new Map<string, number>();
  const plans = new Map<string, { code: string; name: string; tenants: number }>();
  const horizon = now.getTime() + 14 * 86_400_000;
  for (const t of tenants) {
    a.total++;
    a.by_status[t.status] = (a.by_status[t.status] ?? 0) + 1;
    if (live(t.status)) {
      a.live++;
      a.students += t.usage.students;
      const p = plans.get(t.plan.code) ?? { ...t.plan, tenants: 0 };
      p.tenants++;
      plans.set(t.plan.code, p);
    }
    if (paying(t.status)) {
      a.paying++;
      mrr.set(t.mrr.currency, (mrr.get(t.mrr.currency) ?? 0) + t.mrr.amount_minor);
    }
    if (t.status === 'trial' && t.trial_ends_at && new Date(t.trial_ends_at).getTime() < horizon) {
      a.trials_ending.push({
        id: t.id,
        slug: t.slug,
        name: t.name,
        trial_ends_at: t.trial_ends_at,
        students: t.usage.students,
        last_active_at: t.last_active_at,
      });
    }
    const m = a.signups.find((s) => s.month === t.created_at.slice(0, 7));
    if (m) m.count++;
  }
  a.mrr = [...mrr]
    .map(([currency, amount_minor]) => ({ currency, amount_minor }))
    .sort((x, y) => y.amount_minor - x.amount_minor || x.currency.localeCompare(y.currency));
  a.arr = a.mrr.map((m) => ({ ...m, amount_minor: m.amount_minor * 12 }));
  a.by_plan = [...plans.values()].sort(
    (x, y) => y.tenants - x.tenants || x.code.localeCompare(y.code),
  );
  a.trials_ending.sort((x, y) => x.trial_ends_at.localeCompare(y.trial_ends_at));
  a.trials_ending = a.trials_ending.slice(0, 10);

  const since = now.getTime() - 30 * 86_400_000;
  for (const events of Object.values(history)) {
    const before = events
      .filter((e) => new Date(e.created_at).getTime() <= since)
      .sort((x, y) => y.created_at.localeCompare(x.created_at))[0];
    const wasPaying = !!before && paying(before.to_status);
    if (wasPaying) a.churn.paying_at_start++;
    const recent = events.filter((e) => new Date(e.created_at).getTime() >= since);
    if (wasPaying && recent.some((e) => e.to_status === 'cancelled')) a.churn.cancelled++;
    a.churn.conversions += recent.filter(
      (e) => e.to_status === 'active' && e.from_status === 'trial',
    ).length;
  }
  if (a.churn.paying_at_start) {
    a.churn.rate_pct = Math.round((a.churn.cancelled / a.churn.paying_at_start) * 1000) / 10;
  }
  return a;
}
