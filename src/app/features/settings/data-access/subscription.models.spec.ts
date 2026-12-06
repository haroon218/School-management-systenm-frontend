import { describe, expect, it } from 'vitest';
import { demoSubscription } from './subscription.demo';
import {
  formatAmount,
  formatLimit,
  isCustomPrice,
  meterHint,
  meterTone,
  moduleCount,
  moduleKind,
  perMonthMinor,
  trialDaysLeft,
  usedPct,
  yearlySavingPct,
} from './subscription.models';

const NOW = new Date('2026-12-06T10:00:00Z');

describe('subscription models', () => {
  it('measures usage and tones meters near the limit', () => {
    expect(usedPct({ used: 50, limit: 200 })).toBe(25);
    expect(usedPct({ used: 300, limit: 200 })).toBe(100);
    expect(usedPct({ used: 0, limit: 0 })).toBe(100);
    expect(usedPct({ used: 9, limit: -1 })).toBeNull();
    expect(meterTone({ used: 148, limit: 200 })).toBe('primary');
    expect(meterTone({ used: 150, limit: 200 })).toBe('warning');
    expect(meterTone({ used: 180, limit: 200 })).toBe('danger');
    expect(meterTone({ used: 5000, limit: -1 })).toBe('primary');
  });

  it('formats amounts, limits and hints', () => {
    expect(formatAmount('storage_mb', 512)).toBe('512 MB');
    expect(formatAmount('storage_mb', 18842)).toBe('18.4 GB');
    expect(formatLimit('students', -1)).toBe('Unlimited');
    expect(formatLimit('students', undefined)).toBe('Unlimited');
    expect(meterHint({ key: 'students', used: 2, limit: 2 })).toMatch(/refused/);
    expect(meterHint({ key: 'sms_credits', used: 10, limit: -1 })).toBe('Unlimited on your plan');
    expect(meterHint({ key: 'branches', used: 2, limit: 5 })).toBe('3 left');
  });

  it('counts trial days only while on a trial', () => {
    const ends = new Date(NOW.getTime() + 2.2 * 86_400_000).toISOString();
    expect(trialDaysLeft({ status: 'trial', trial_ends_at: ends }, NOW)).toBe(3);
    expect(trialDaysLeft({ status: 'trial', trial_ends_at: '2026-11-01T00:00:00Z' }, NOW)).toBe(0);
    expect(trialDaysLeft({ status: 'active', trial_ends_at: ends }, NOW)).toBeNull();
  });

  it('prices plans per cycle', () => {
    const [starter, growth, enterprise] = demoSubscription(NOW).plans;
    expect(perMonthMinor(growth, 'monthly')).toBe(14900);
    expect(perMonthMinor(growth, 'yearly')).toBe(12417);
    expect(yearlySavingPct(starter)).toBe(17);
    expect(yearlySavingPct(enterprise)).toBe(0);
    expect(isCustomPrice(enterprise)).toBe(true);
    expect(isCustomPrice(growth)).toBe(false);
    expect(moduleCount(enterprise)).toBe(25);
    expect(moduleCount(starter)).toBe(10);
  });

  it('seeds a demo school on Growth with SMS running low', () => {
    const s = demoSubscription(NOW);
    expect(s.plan.code).toBe('growth');
    expect(s.usage.map((m) => m.key)).toEqual([
      'students',
      'branches',
      'storage_mb',
      'sms_credits',
    ]);
    expect(s.usage.filter((m) => meterTone(m) !== 'primary').map((m) => m.key)).toEqual([
      'sms_credits',
    ]);
  });

  it('sorts modules into plan, add-on and off', () => {
    const m = { code: 'M16', name: 'Library', core: false };
    expect(moduleKind({ ...m, in_plan: true, enabled: true })).toBe('plan');
    expect(moduleKind({ ...m, in_plan: false, enabled: true })).toBe('addon');
    expect(moduleKind({ ...m, in_plan: true, enabled: false })).toBe('off');
    const demo = demoSubscription(NOW).modules!;
    expect(demo.filter((x) => moduleKind(x) === 'addon')).toHaveLength(7);
  });
});
