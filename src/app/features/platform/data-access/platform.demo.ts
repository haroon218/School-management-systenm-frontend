import {
  analyse,
  monthlyMinor,
  paying,
  type BillingCycle,
  type Plan,
  type PlatformAnalytics,
  type PlatformTenant,
  type PlatformTenantDetail,
  type ImpersonateCode,
  type ImpersonationEvent,
  type ModuleState,
  type SchoolMember,
  type StatusEvent,
  type TenantStatus,
  TRANSITIONS,
} from './platform.models';
import { PRODUCT_MODULES, inPlan } from '../../../shared/data/modules';

/** Demo plans: the seeded USD plans plus a regional PKR plan, so MRR shows two currencies. */
export const DEMO_PLANS: Plan[] = [
  {
    code: 'trial',
    name: 'Free trial',
    price_monthly_minor: 0,
    price_yearly_minor: 0,
    currency: 'USD',
    is_public: true,
  },
  {
    code: 'starter',
    name: 'Starter',
    price_monthly_minor: 4900,
    price_yearly_minor: 49000,
    currency: 'USD',
    is_public: true,
  },
  {
    code: 'growth',
    name: 'Growth',
    price_monthly_minor: 14900,
    price_yearly_minor: 149000,
    currency: 'USD',
    is_public: true,
  },
  {
    code: 'enterprise',
    name: 'Enterprise',
    price_monthly_minor: 49900,
    price_yearly_minor: 499000,
    currency: 'USD',
    is_public: false,
  },
  {
    code: 'starter-pk',
    name: 'Starter (Pakistan)',
    price_monthly_minor: 990000,
    price_yearly_minor: 9900000,
    currency: 'PKR',
    is_public: true,
  },
];

interface Seed {
  name: string;
  slug: string;
  country: string;
  currency: string;
  plan: string;
  cycle: BillingCycle;
  /** Lifecycle as [status, days ago] (first is sign-up as trial). */
  life: [TenantStatus, number, string?][];
  students: number;
  staff: number;
  branches: number;
  /** Days since anyone signed in (null = never). */
  quiet: number | null;
}

const SEEDS: Seed[] = [
  {
    name: 'Greenfield Grammar School',
    slug: 'greenfield',
    country: 'PK',
    currency: 'PKR',
    plan: 'growth',
    cycle: 'yearly',
    life: [
      ['trial', 400],
      ['active', 372],
    ],
    students: 1240,
    staff: 86,
    branches: 3,
    quiet: 0,
  },
  {
    name: 'Beaconhouse Valley Campus',
    slug: 'valley-campus',
    country: 'PK',
    currency: 'PKR',
    plan: 'starter-pk',
    cycle: 'monthly',
    life: [
      ['trial', 300],
      ['active', 270],
    ],
    students: 640,
    staff: 41,
    branches: 1,
    quiet: 1,
  },
  {
    name: 'Al Noor International',
    slug: 'al-noor',
    country: 'AE',
    currency: 'AED',
    plan: 'enterprise',
    cycle: 'yearly',
    life: [
      ['trial', 330],
      ['active', 305],
    ],
    students: 2310,
    staff: 164,
    branches: 5,
    quiet: 0,
  },
  {
    name: 'Riverside Academy',
    slug: 'riverside',
    country: 'GB',
    currency: 'GBP',
    plan: 'growth',
    cycle: 'monthly',
    life: [
      ['trial', 240],
      ['active', 212],
      ['past_due', 6, 'Card declined twice'],
    ],
    students: 510,
    staff: 38,
    branches: 1,
    quiet: 2,
  },
  {
    name: 'Hillcrest Montessori',
    slug: 'hillcrest',
    country: 'PK',
    currency: 'PKR',
    plan: 'starter-pk',
    cycle: 'yearly',
    life: [
      ['trial', 200],
      ['active', 171],
    ],
    students: 180,
    staff: 17,
    branches: 1,
    quiet: 4,
  },
  {
    name: 'Lakeview Public School',
    slug: 'lakeview',
    country: 'PK',
    currency: 'PKR',
    plan: 'starter',
    cycle: 'monthly',
    life: [
      ['trial', 180],
      ['active', 150],
      ['cancelled', 12, 'Moved to a government programme'],
    ],
    students: 0,
    staff: 0,
    branches: 1,
    quiet: 13,
  },
  {
    name: 'Crescent Model School',
    slug: 'crescent',
    country: 'PK',
    currency: 'PKR',
    plan: 'starter',
    cycle: 'monthly',
    life: [
      ['trial', 150],
      ['active', 121],
    ],
    students: 420,
    staff: 29,
    branches: 1,
    quiet: 0,
  },
  {
    name: 'Oakridge Prep',
    slug: 'oakridge',
    country: 'US',
    currency: 'USD',
    plan: 'growth',
    cycle: 'yearly',
    life: [
      ['trial', 120],
      ['active', 95],
    ],
    students: 760,
    staff: 58,
    branches: 2,
    quiet: 0,
  },
  {
    name: 'Sunrise Kids Campus',
    slug: 'sunrise-kids',
    country: 'PK',
    currency: 'PKR',
    plan: 'trial',
    cycle: 'monthly',
    life: [
      ['trial', 90],
      ['suspended', 40, 'Chargeback under review'],
    ],
    students: 95,
    staff: 9,
    branches: 1,
    quiet: 40,
  },
  {
    name: 'Iqra Foundation Schools',
    slug: 'iqra',
    country: 'PK',
    currency: 'PKR',
    plan: 'growth',
    cycle: 'monthly',
    life: [
      ['trial', 75],
      ['active', 48],
    ],
    students: 980,
    staff: 71,
    branches: 4,
    quiet: 0,
  },
  {
    name: 'Northwind High',
    slug: 'northwind',
    country: 'GB',
    currency: 'GBP',
    plan: 'starter',
    cycle: 'monthly',
    life: [
      ['trial', 60],
      ['active', 25],
    ],
    students: 300,
    staff: 24,
    branches: 1,
    quiet: 3,
  },
  {
    name: 'The City School Gulberg',
    slug: 'city-gulberg',
    country: 'PK',
    currency: 'PKR',
    plan: 'trial',
    cycle: 'monthly',
    life: [['trial', 24]],
    students: 210,
    staff: 14,
    branches: 1,
    quiet: 0,
  },
  {
    name: 'Pinewood Elementary',
    slug: 'pinewood',
    country: 'US',
    currency: 'USD',
    plan: 'trial',
    cycle: 'monthly',
    life: [['trial', 20]],
    students: 45,
    staff: 6,
    branches: 1,
    quiet: 9,
  },
  {
    name: 'Dar-ul-Arqam Islamabad',
    slug: 'arqam-isb',
    country: 'PK',
    currency: 'PKR',
    plan: 'trial',
    cycle: 'monthly',
    life: [['trial', 12]],
    students: 330,
    staff: 22,
    branches: 2,
    quiet: 0,
  },
  {
    name: 'Silver Oaks School',
    slug: 'silver-oaks',
    country: 'PK',
    currency: 'PKR',
    plan: 'trial',
    cycle: 'monthly',
    life: [['trial', 5]],
    students: 0,
    staff: 2,
    branches: 1,
    quiet: null,
  },
  {
    name: 'Horizon Global School',
    slug: 'horizon',
    country: 'AE',
    currency: 'AED',
    plan: 'trial',
    cycle: 'monthly',
    life: [['trial', 2]],
    students: 12,
    staff: 3,
    branches: 1,
    quiet: 0,
  },
];

const DAY = 86_400_000;
const PEOPLE = ['Pat Platform', 'Rehan Q.', 'Billing bot'];

interface DemoState {
  tenants: PlatformTenant[];
  history: Record<string, StatusEvent[]>;
  overrides: Record<string, Record<string, NonNullable<ModuleState['override']>>>;
  impersonations: Record<string, ImpersonationEvent[]>;
}

/** Modules of each demo plan ("*" = all), mirroring the seeded plans. */
const PLAN_FEATURES: Record<string, string[]> = {
  trial: ['*'],
  starter: ['M00', 'M01', 'M02', 'M03', 'M04', 'M06', 'M07', 'M08', 'M12', 'M23'],
  growth: 'M00 M01 M02 M03 M04 M05 M06 M07 M08 M09 M10 M11 M12 M13 M14 M22 M23 M24'.split(' '),
  enterprise: ['*'],
};
PLAN_FEATURES['starter-pk'] = PLAN_FEATURES['starter'];

function modulesOf(t: PlatformTenant, over: DemoState['overrides'][string] = {}): ModuleState[] {
  const plan = PLAN_FEATURES[t.plan.code] ?? ['*'];
  return PRODUCT_MODULES.map((m) => {
    const core = !!m.core;
    const listed = core || inPlan(plan, m.code);
    const o = core ? null : (over[m.code] ?? null);
    return {
      code: m.code,
      name: m.name,
      core,
      in_plan: listed,
      enabled: o ? o.enabled : listed,
      override: o ? structuredClone(o) : null,
    };
  });
}

let state: DemoState | null = null;

function build(now: Date): DemoState {
  const tenants: PlatformTenant[] = [];
  const history: Record<string, StatusEvent[]> = {};
  SEEDS.forEach((s, i) => {
    const id = `demo-t${String(i + 1).padStart(2, '0')}`;
    const at = (days: number) => new Date(now.getTime() - days * DAY).toISOString();
    const status = s.life[s.life.length - 1][0];
    const created = at(s.life[0][1]);
    tenants.push({
      id,
      slug: s.slug,
      name: s.name,
      status,
      country: s.country,
      currency: s.currency,
      plan: { code: s.plan, name: '' },
      billing_cycle: s.cycle,
      subscription_status: '',
      current_period_end: null,
      trial_ends_at: new Date(new Date(created).getTime() + 30 * DAY).toISOString(),
      mrr: { amount_minor: 0, currency: 'USD' },
      usage: { students: s.students, staff: s.staff, branches: s.branches, users: s.staff + 1 },
      last_active_at: s.quiet === null ? null : at(s.quiet + 0.1),
      created_at: created,
    });
    history[id] = s.life
      .map(([to, days, reason], j) => ({
        id: `${id}-e${j}`,
        from_status: j ? s.life[j - 1][0] : null,
        to_status: to,
        reason: reason ?? null,
        changed_by: j ? PEOPLE[(i + j) % PEOPLE.length] : null,
        created_at: at(days),
      }))
      .reverse();
  });
  tenants.forEach((t) => refresh(t, now));
  tenants.sort((x, y) => y.created_at.localeCompare(x.created_at));
  // Greenfield runs the campus-life modules as add-ons; one school has its library switched off.
  const overrides: DemoState['overrides'] = {};
  const by = (slug: string) => tenants.find((t) => t.slug === slug)?.id;
  const green = by('greenfield');
  if (green) {
    overrides[green] = {};
    for (const code of ['M15', 'M16', 'M17', 'M18', 'M19', 'M20', 'M21']) {
      overrides[green][code] = {
        enabled: true,
        reason: 'Campus life bundle',
        set_by: PEOPLE[0],
        updated_at: new Date(now.getTime() - 40 * DAY).toISOString(),
      };
    }
  }
  const impersonations: DemoState['impersonations'] = {};
  if (green) {
    const t = (d: number, m = 0) => new Date(now.getTime() - d * DAY + m * 60_000).toISOString();
    impersonations[green] = [
      {
        id: 'imp-1',
        by: 'Rehan Q.',
        as: 'Sana Malik',
        reason: 'Ticket 4411: fee report totals differ from the ledger',
        minutes: 30,
        started_at: t(3),
        expires_at: t(3, 30),
        ended_at: t(3, 12),
        created_at: t(3),
      },
    ];
  }
  return { tenants, history, overrides, impersonations };
}

const SUB: Partial<Record<TenantStatus, string>> = {
  trial: 'trialing',
  active: 'active',
  past_due: 'past_due',
  cancelled: 'cancelled',
};

/** Recomputes plan name, MRR and subscription fields after a change. */
function refresh(t: PlatformTenant, now: Date): void {
  const plan = DEMO_PLANS.find((p) => p.code === t.plan.code) ?? DEMO_PLANS[0];
  t.plan = { code: plan.code, name: plan.name };
  t.mrr = {
    currency: plan.currency,
    amount_minor: paying(t.status)
      ? monthlyMinor(t.billing_cycle, plan.price_monthly_minor, plan.price_yearly_minor)
      : 0,
  };
  t.subscription_status = SUB[t.status] ?? t.subscription_status ?? 'trialing';
  const end = new Date(
    now.getFullYear(),
    now.getMonth() + (t.billing_cycle === 'yearly' ? 7 : 1),
    1,
  );
  t.current_period_end = paying(t.status) ? end.toISOString().slice(0, 10) : null;
}

function demo(now = new Date()): DemoState {
  state ??= build(now);
  return state;
}

/** Resets the in-memory console (tests). */
export function resetPlatformDemo(): void {
  state = null;
}

export function demoTenants(): PlatformTenant[] {
  return demo().tenants.map((t) => structuredClone(t));
}

export function demoTenant(id: string): PlatformTenantDetail | null {
  const s = demo();
  const t = s.tenants.find((x) => x.id === id);
  if (!t) return null;
  return {
    ...structuredClone(t),
    history: structuredClone(s.history[id] ?? []),
    next_statuses: TRANSITIONS[t.status] ?? [],
    modules: modulesOf(t, s.overrides[id]),
    impersonations: structuredClone(s.impersonations[id] ?? []),
  };
}

/** Owners and staff of a demo school. */
export function demoMembers(id: string): SchoolMember[] {
  const t = demo().tenants.find((x) => x.id === id);
  if (!t) throw new Error('School not found.');
  const owner = t.slug === 'greenfield' ? 'Sana Malik' : `Owner of ${t.name.split(' ')[0]}`;
  return [
    { membership_id: `${id}-m1`, name: owner, email: `owner@${t.slug}.edu`, user_type: 'owner' },
    {
      membership_id: `${id}-m2`,
      name: 'Bilal Ahmed',
      email: `bilal@${t.slug}.edu`,
      user_type: 'staff',
    },
    { membership_id: `${id}-m3`, name: 'Hina Raza', email: null, user_type: 'staff' },
  ];
}

/** Starts a demo support session: the code opens the demo school in a new tab. */
export function demoImpersonate(
  id: string,
  membershipId: string | null,
  reason: string,
  minutes: number,
  now = new Date(),
): ImpersonateCode {
  if (!reason.trim()) throw new Error('Say why you need to view the school.');
  const s = demo(now);
  const m = demoMembers(id).find((x) =>
    membershipId ? x.membership_id === membershipId : x.user_type === 'owner',
  );
  if (!m) throw new Error('Pick an active staff member of this school.');
  (s.impersonations[id] ??= []).unshift({
    id: `imp-${now.getTime()}`,
    by: 'Pat Platform',
    as: m.name,
    reason: reason.trim(),
    minutes,
    started_at: now.toISOString(),
    expires_at: new Date(now.getTime() + minutes * 60_000).toISOString(),
    ended_at: null,
    created_at: now.toISOString(),
  });
  return {
    code: `demo-${minutes}-${now.getTime()}`,
    code_expires_at: new Date(now.getTime() + 120_000).toISOString(),
    user_name: m.name,
    minutes,
  };
}

/** Switches a module for one school; enabled null hands it back to the plan. */
export function demoSetModule(
  id: string,
  code: string,
  enabled: boolean | null,
  reason: string,
  now = new Date(),
): PlatformTenantDetail {
  const s = demo(now);
  if (!s.tenants.some((t) => t.id === id)) throw new Error('School not found.');
  const m = PRODUCT_MODULES.find((x) => x.code === code);
  if (!m) throw new Error('Unknown module.');
  if (m.core) throw new Error(`${m.name} is part of every plan and can't be switched off.`);
  const over = (s.overrides[id] ??= {});
  if (enabled === null) delete over[code];
  else
    over[code] = {
      enabled,
      reason: reason.trim() || null,
      set_by: 'Pat Platform',
      updated_at: now.toISOString(),
    };
  return demoTenant(id)!;
}

export function demoAnalytics(now = new Date()): PlatformAnalytics {
  const s = demo(now);
  return analyse(s.tenants, s.history, now);
}

export function demoChangeStatus(
  id: string,
  to: TenantStatus,
  reason: string,
  now = new Date(),
): PlatformTenantDetail {
  const s = demo(now);
  const t = s.tenants.find((x) => x.id === id);
  if (!t) throw new Error('School not found.');
  if (!(TRANSITIONS[t.status] ?? []).includes(to)) {
    throw new Error(
      `A ${t.status.replace('_', ' ')} school can't be moved to ${to.replace('_', ' ')}.`,
    );
  }
  s.history[id] = [
    {
      id: `${id}-e${Date.now()}`,
      from_status: t.status,
      to_status: to,
      reason: reason.trim() || null,
      changed_by: 'Pat Platform',
      created_at: now.toISOString(),
    },
    ...(s.history[id] ?? []),
  ];
  t.status = to;
  refresh(t, now);
  return demoTenant(id)!;
}

export function demoChangePlan(
  id: string,
  code: string,
  cycle: BillingCycle,
  now = new Date(),
): PlatformTenantDetail {
  const t = demo(now).tenants.find((x) => x.id === id);
  if (!t) throw new Error('School not found.');
  t.plan = { code, name: '' };
  t.billing_cycle = cycle;
  refresh(t, now);
  return demoTenant(id)!;
}
