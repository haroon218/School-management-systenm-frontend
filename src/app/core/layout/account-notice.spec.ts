import { describe, expect, it } from 'vitest';
import type { TenantSummary } from '../auth/auth.models';
import { accountNotice } from './account-notice';

const NOW = new Date('2026-12-06T12:00:00Z');
const school = (p: Partial<TenantSummary>): TenantSummary => ({
  id: 't',
  slug: 's',
  name: 'School',
  currency: 'PKR',
  locale: 'en',
  timezone: 'Asia/Karachi',
  status: 'active',
  trial_ends_at: null,
  ...p,
});
const inDays = (d: number) => new Date(NOW.getTime() + d * 86_400_000).toISOString();

describe('accountNotice', () => {
  it('counts down the last week of a trial', () => {
    expect(
      accountNotice(school({ status: 'trial', trial_ends_at: inDays(10) }), 'owner', NOW),
    ).toBeNull();
    expect(
      accountNotice(school({ status: 'trial', trial_ends_at: inDays(5) }), 'owner', NOW)?.title,
    ).toBe('Your free trial ends in 5 days');
    expect(
      accountNotice(school({ status: 'trial', trial_ends_at: inDays(0.5) }), 'staff', NOW)?.title,
    ).toBe('Your free trial ends tomorrow');
  });

  it('tells an ended trial from an overdue payment', () => {
    expect(
      accountNotice(school({ status: 'past_due', trial_ends_at: inDays(-2) }), 'owner', NOW),
    ).toMatchObject({
      key: 'trial-ended',
      tone: 'warning',
    });
    expect(
      accountNotice(school({ status: 'past_due', trial_ends_at: inDays(-200) }), 'owner', NOW)?.key,
    ).toBe('past-due');
  });

  it('keeps a suspended school on a read-only notice that cannot be dismissed', () => {
    expect(accountNotice(school({ status: 'suspended' }), 'staff', NOW)).toMatchObject({
      tone: 'danger',
      dismissible: false,
      title: 'Your school is read-only',
    });
  });

  it('stays quiet for active schools, families and the platform console', () => {
    expect(accountNotice(school({}), 'owner', NOW)).toBeNull();
    expect(accountNotice(school({ status: 'past_due' }), 'guardian', NOW)).toBeNull();
    expect(accountNotice(null, 'platform_admin', NOW)).toBeNull();
  });
});
