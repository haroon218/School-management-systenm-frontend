import { beforeEach, describe, expect, it } from 'vitest';
import {
  demoAnalytics,
  demoChangePlan,
  demoChangeStatus,
  demoImpersonate,
  demoMembers,
  demoSetModule,
  demoTenant,
  demoTenants,
  resetPlatformDemo,
} from './platform.demo';
import {
  ago,
  analyse,
  daysUntil,
  dormant,
  matches,
  moduleNote,
  monthlyMinor,
  sessionState,
  type ImpersonationEvent,
  type PlatformTenant,
  type StatusEvent,
} from './platform.models';

const NOW = new Date('2026-12-06T10:00:00Z');
const DAY = 86_400_000;
const iso = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString();

function tenant(p: Partial<PlatformTenant>): PlatformTenant {
  return {
    id: 't',
    slug: 'school',
    name: 'School',
    status: 'active',
    country: 'PK',
    currency: 'PKR',
    plan: { code: 'starter', name: 'Starter' },
    billing_cycle: 'monthly',
    subscription_status: 'active',
    current_period_end: null,
    trial_ends_at: null,
    mrr: { amount_minor: 4900, currency: 'USD' },
    usage: { students: 100, staff: 10, branches: 1, users: 11 },
    last_active_at: iso(1),
    created_at: iso(60),
    ...p,
  };
}

const ev = (
  to: StatusEvent['to_status'],
  days: number,
  from: StatusEvent['from_status'] = null,
): StatusEvent => ({
  id: `${to}${days}`,
  from_status: from,
  to_status: to,
  reason: null,
  changed_by: null,
  created_at: iso(days),
});

describe('platform models', () => {
  it('counts yearly plans as a twelfth, half up', () => {
    expect(monthlyMinor('monthly', 4900, 49000)).toBe(4900);
    expect(monthlyMinor('yearly', 4900, 49000)).toBe(4083);
    expect(monthlyMinor('yearly', 0, 18)).toBe(2);
  });

  it('filters by search, status and plan', () => {
    const t = tenant({ name: 'Greenfield Grammar', slug: 'greenfield' });
    expect(matches(t, { q: 'GRAMMAR', status: '', plan: '' })).toBe(true);
    expect(matches(t, { q: 'green', status: 'active', plan: 'starter' })).toBe(true);
    expect(matches(t, { q: '', status: 'trial', plan: '' })).toBe(false);
    expect(matches(t, { q: '', status: '', plan: 'growth' })).toBe(false);
  });

  it('describes last sign-in and spots quiet schools', () => {
    expect(ago(null, NOW)).toBe('Never');
    expect(ago(new Date(NOW.getTime() - 5 * 60_000).toISOString(), NOW)).toBe('5 min ago');
    expect(ago(iso(1), NOW)).toBe('Yesterday');
    expect(ago(iso(45), NOW)).toBe('2 mo ago');
    expect(dormant({ last_active_at: iso(3) }, NOW)).toBe(false);
    expect(dormant({ last_active_at: iso(20) }, NOW)).toBe(true);
    expect(dormant({ last_active_at: null }, NOW)).toBe(true);
    expect(daysUntil(new Date(NOW.getTime() + 2.5 * DAY).toISOString(), NOW)).toBe(3);
  });

  it('analyses revenue, lifecycle, sign-ups, churn and trials like the backend', () => {
    const tenants = [
      tenant({
        id: 'a',
        status: 'active',
        mrr: { amount_minor: 14900, currency: 'USD' },
        plan: { code: 'growth', name: 'Growth' },
      }),
      tenant({ id: 'b', status: 'past_due', mrr: { amount_minor: 990000, currency: 'PKR' } }),
      tenant({
        id: 'c',
        status: 'trial',
        mrr: { amount_minor: 0, currency: 'USD' },
        plan: { code: 'trial', name: 'Trial' },
        trial_ends_at: new Date(NOW.getTime() + 3 * DAY).toISOString(),
        created_at: iso(27),
      }),
      tenant({
        id: 'd',
        status: 'cancelled',
        mrr: { amount_minor: 0, currency: 'USD' },
        created_at: iso(400),
      }),
    ];
    const history = {
      a: [ev('active', 10, 'trial'), ev('trial', 40)],
      b: [ev('past_due', 5, 'active'), ev('active', 90, 'trial'), ev('trial', 120)],
      c: [ev('trial', 27)],
      d: [ev('cancelled', 8, 'active'), ev('active', 300, 'trial'), ev('trial', 400)],
    };
    const a = analyse(tenants, history, NOW);
    expect([a.total, a.live, a.paying, a.students]).toEqual([4, 3, 2, 300]);
    expect(a.by_status).toEqual({ active: 1, past_due: 1, trial: 1, cancelled: 1 });
    expect(a.mrr).toEqual([
      { currency: 'PKR', amount_minor: 990000 },
      { currency: 'USD', amount_minor: 14900 },
    ]);
    expect(a.arr[1].amount_minor).toBe(14900 * 12);
    expect(a.by_plan.map((p) => p.code)).toEqual(['growth', 'starter', 'trial']);
    expect(a.trials_ending.map((t) => t.id)).toEqual(['c']);
    expect(a.signups).toHaveLength(12);
    expect(a.signups.at(-1)!.month).toBe('2026-12');
    // b and d were paying 30 days ago; d has cancelled since. a converted from trial.
    expect(a.churn).toMatchObject({
      paying_at_start: 2,
      cancelled: 1,
      rate_pct: 50,
      conversions: 1,
    });
  });
});

describe('platform demo', () => {
  beforeEach(() => resetPlatformDemo());

  it('lists schools newest first with MRR from their plan', () => {
    const ts = demoTenants();
    expect(ts.length).toBeGreaterThan(10);
    expect(ts[0].created_at >= ts[1].created_at).toBe(true);
    const greenfield = ts.find((t) => t.slug === 'greenfield')!;
    expect(greenfield.plan.name).toBe('Growth');
    expect(greenfield.mrr).toEqual({ amount_minor: 12417, currency: 'USD' });
    expect(ts.find((t) => t.slug === 'silver-oaks')!.last_active_at).toBeNull();
  });

  it('moves a school through its lifecycle and records it', () => {
    const t = demoTenants().find((x) => x.slug === 'city-gulberg')!;
    expect(demoTenant(t.id)!.next_statuses).toEqual([
      'active',
      'past_due',
      'suspended',
      'cancelled',
    ]);
    const before = demoAnalytics();
    const after = demoChangeStatus(t.id, 'active', '');
    expect(after.status).toBe('active');
    expect(after.history[0]).toMatchObject({
      from_status: 'trial',
      to_status: 'active',
      changed_by: 'Pat Platform',
    });
    expect(demoAnalytics().paying).toBe(before.paying + 1);
    expect(() => demoChangeStatus(t.id, 'trial', '')).toThrow(/can't be moved/);
  });

  it('changes plan and billing cycle', () => {
    const t = demoTenants().find((x) => x.slug === 'crescent')!;
    const after = demoChangePlan(t.id, 'growth', 'yearly');
    expect(after.plan).toEqual({ code: 'growth', name: 'Growth' });
    expect(after.mrr.amount_minor).toBe(monthlyMinor('yearly', 14900, 149000));
  });

  it('shows modules from the plan and switches them per school', () => {
    const t = demoTenants().find((x) => x.slug === 'crescent')!;
    const before = demoTenant(t.id)!.modules!;
    expect(before).toHaveLength(25);
    const lib = before.find((m) => m.code === 'M16')!;
    expect(lib.enabled).toBe(lib.in_plan);
    expect(moduleNote(before[0])).toBe('Core · always on');

    const on = demoSetModule(t.id, 'M16', !lib.in_plan, 'Pilot');
    const m = on.modules!.find((x) => x.code === 'M16')!;
    expect(m.enabled).toBe(!lib.in_plan);
    expect(m.override).toMatchObject({ reason: 'Pilot', set_by: 'Pat Platform' });
    expect(moduleNote(m)).toBe('Pilot');
    expect(moduleNote({ ...m, override: { ...m.override!, reason: null } })).toMatch(
      /for this school/,
    );

    const back = demoSetModule(t.id, 'M16', null, '').modules!.find((x) => x.code === 'M16')!;
    expect(back.override).toBeNull();
    expect(() => demoSetModule(t.id, 'M04', false, '')).toThrow(/can't be switched off/);
  });

  it('runs Greenfield with campus-life add-ons', () => {
    const g = demoTenants().find((x) => x.slug === 'greenfield')!;
    const ms = demoTenant(g.id)!.modules!;
    expect(ms.filter((m) => m.override?.enabled).map((m) => m.code)).toEqual([
      'M15',
      'M16',
      'M17',
      'M18',
      'M19',
      'M20',
      'M21',
    ]);
    expect(ms.every((m) => m.enabled)).toBe(true);
  });

  it('starts a support session as the owner by default and records it', () => {
    const g = demoTenants().find((x) => x.slug === 'greenfield')!;
    expect(demoMembers(g.id).map((m) => m.user_type)).toEqual(['owner', 'staff', 'staff']);
    const before = demoTenant(g.id)!.impersonations!.length;
    const c = demoImpersonate(g.id, null, 'Ticket 9', 15, NOW);
    expect(c).toMatchObject({ user_name: 'Sana Malik', minutes: 15 });
    expect(c.code).toMatch(/^demo-15-/);
    const h = demoTenant(g.id)!.impersonations!;
    expect(h).toHaveLength(before + 1);
    expect(h[0]).toMatchObject({ by: 'Pat Platform', as: 'Sana Malik', reason: 'Ticket 9' });
    expect(() => demoImpersonate(g.id, null, ' ', 15, NOW)).toThrow(/Say why/);
  });
});

describe('support sessions', () => {
  const e = (p: Partial<ImpersonationEvent>): ImpersonationEvent => ({
    id: 'i',
    by: 'Pat',
    as: 'Sana',
    reason: 'x',
    minutes: 30,
    started_at: iso(0),
    expires_at: new Date(NOW.getTime() + 10 * 60_000).toISOString(),
    ended_at: null,
    created_at: iso(0),
    ...p,
  });
  it('describes each session', () => {
    expect(sessionState(e({}), NOW)).toBe('Live');
    expect(sessionState(e({ ended_at: iso(0) }), NOW)).toBe('Ended early');
    expect(sessionState(e({ expires_at: iso(1) }), NOW)).toBe('Ran 30 min');
    expect(sessionState(e({ started_at: null }), NOW)).toBe('Link not used');
  });
});
