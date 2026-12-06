import type { TenantSummary, UserType } from '../auth/auth.models';

export interface AccountNotice {
  /** Changes when the situation does, so a dismissed notice comes back when it matters again. */
  key: string;
  tone: 'info' | 'warning' | 'danger';
  /** False for notices that must stay up (a suspended, read-only school). */
  dismissible: boolean;
  title: string;
  text: string;
}

const DAY = 86_400_000;

/**
 * The school's account notice for staff (D081, D082): a suspended (read-only) school, a trial ending within a
 * week, a trial that has ended, or an overdue payment. Families and students never see it, and the platform console has no school.
 */
export function accountNotice(
  tenant: TenantSummary | null,
  userType: UserType | undefined,
  now: Date = new Date(),
): AccountNotice | null {
  if (!tenant || (userType !== 'owner' && userType !== 'staff')) return null;
  const ends = tenant.trial_ends_at ? new Date(tenant.trial_ends_at) : null;
  if (tenant.status === 'suspended') {
    return {
      key: 'suspended',
      tone: 'danger',
      dismissible: false,
      title: 'Your school is read-only',
      text: 'The account is suspended: you can look things up and export, but not make changes. Contact Campus OS to restore it.',
    };
  }
  if (tenant.status === 'past_due') {
    if (ends && ends.getTime() <= now.getTime() && now.getTime() - ends.getTime() < 60 * DAY) {
      return {
        key: 'trial-ended',
        tone: 'warning',
        dismissible: true,
        title: 'Your free trial has ended',
        text: 'Everything keeps working for now. Choose a plan with Campus OS to keep your school on the platform.',
      };
    }
    return {
      key: 'past-due',
      tone: 'warning',
      dismissible: true,
      title: 'A subscription payment is overdue',
      text: 'Everything keeps working while billing follows up. Settle the invoice with Campus OS to avoid an interruption.',
    };
  }
  if (tenant.status === 'trial' && ends) {
    const days = Math.ceil((ends.getTime() - now.getTime()) / DAY);
    if (days > 7) return null;
    const when = days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
    return {
      key: `trial-${Math.max(days, 0)}`,
      tone: 'info',
      dismissible: true,
      title: `Your free trial ends ${when}`,
      text: 'Choose a plan with Campus OS to keep your data and carry on without a break.',
    };
  }
  return null;
}
