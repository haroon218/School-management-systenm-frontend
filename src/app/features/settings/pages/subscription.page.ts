import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiIcon,
  UiPageHeader,
  UiSkeleton,
} from '../../../shared/ui';
import { SubscriptionStore } from '../data-access/subscription.store';
import {
  USAGE_META,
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
  type MeterTone,
  type PlanOffer,
  type SchoolModule,
  type UsageKey,
  type UsageMeter,
} from '../data-access/subscription.models';

const BAR: Record<MeterTone, string> = {
  primary: 'bg-primary-600',
  warning: 'bg-warning',
  danger: 'bg-danger',
};
const STATUS: Record<
  string,
  { label: string; tone: 'success' | 'info' | 'warning' | 'danger' | 'neutral' }
> = {
  trial: { label: 'Trial', tone: 'info' },
  active: { label: 'Active', tone: 'success' },
  past_due: { label: 'Payment due', tone: 'warning' },
  suspended: { label: 'Read-only', tone: 'danger' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};
const LIMIT_ROWS: UsageKey[] = ['students', 'branches', 'storage_mb', 'sms_credits'];

/** /settings/subscription — current plan, renewal or trial countdown, usage against limits, and the plans on offer. */
@Component({
  selector: 'app-subscription-page',
  imports: [
    DatePipe,
    MoneyPipe,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiPageHeader,
    UiSkeleton,
  ],
  providers: [SubscriptionStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './subscription.page.html',
})
export class SubscriptionPage {
  protected readonly store = inject(SubscriptionStore);
  protected readonly meta = USAGE_META;
  protected readonly limitRows = LIMIT_ROWS;
  protected readonly bar = BAR;
  /** Billing cycle shown in the comparison; starts on the school's own. */
  protected readonly cycle = signal<'monthly' | 'yearly' | null>(null);

  protected readonly sub = this.store.data;
  protected readonly shownCycle = computed(
    () => this.cycle() ?? this.sub()?.billing_cycle ?? 'monthly',
  );
  protected readonly status = computed(
    () => STATUS[this.sub()?.status ?? 'active'] ?? STATUS['active'],
  );
  protected readonly trialDays = computed(() => {
    const s = this.sub();
    return s ? trialDaysLeft(s) : null;
  });
  /** Meters at 75 %+, for the "running low" callout. */
  protected readonly tight = computed(() =>
    (this.sub()?.usage ?? []).filter((m) => meterTone(m) !== 'primary'),
  );
  /** Modules grouped for the "What's included" grid: plan first, then add-ons, then the rest. */
  protected readonly moduleGroups = computed(() => {
    const ms = this.sub()?.modules ?? [];
    const of = (k: string) => ms.filter((m) => moduleKind(m) === k);
    return { plan: of('plan'), addon: of('addon'), off: of('off') };
  });
  protected readonly bestSaving = computed(() =>
    Math.max(0, ...(this.sub()?.plans ?? []).map(yearlySavingPct)),
  );

  protected pct = usedPct;
  protected tone = meterTone;
  protected hint = meterHint;
  protected amount = formatAmount;
  protected limit = formatLimit;
  protected custom = isCustomPrice;
  protected modules = (p: PlanOffer) => moduleCount(p);
  protected perMonth = (p: PlanOffer) => perMonthMinor(p, this.shownCycle());
  protected saving = yearlySavingPct;
  protected noun(k: UsageKey, limit: number | undefined): string {
    if (k === 'storage_mb') return 'storage';
    if (k === 'sms_credits') return 'SMS / month';
    const one = limit === 1;
    return k === 'students' ? (one ? 'student' : 'students') : one ? 'branch' : 'branches';
  }
  protected kind = moduleKind;
  protected trackModule = (m: SchoolModule) => m.code;
  protected isCurrent = (p: PlanOffer) => p.code === this.sub()?.plan.code;
  protected meterLabel(m: UsageMeter): string {
    const lim = m.limit < 0 ? 'unlimited' : formatAmount(m.key, m.limit);
    return `${this.meta[m.key].label}: ${formatAmount(m.key, m.used)} of ${lim}`;
  }
}
