import { DatePipe, DecimalPipe, LowerCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  UiBadge,
  UiButton,
  UiCard,
  UiCardHeader,
  UiChart,
  UiEmptyState,
  UiIcon,
  UiPageHeader,
  UiSkeleton,
  UiStatCard,
} from '../../../shared/ui';
import { PlatformOverviewStore } from '../data-access/platform.stores';
import {
  STATUS_META,
  TENANT_STATUSES,
  ago,
  daysUntil,
  dormant,
  monthLabel,
  paying,
  type PlatformTenant,
  type TenantStatus,
} from '../data-access/platform.models';

/** Solid status colours for the lifecycle bar (tokens only). */
const STATUS_FILL: Record<TenantStatus, string> = {
  trial: 'bg-info',
  active: 'bg-success',
  past_due: 'bg-warning',
  suspended: 'bg-danger',
  cancelled: 'bg-fg-subtle',
  purged: 'bg-border-strong',
};

interface Attention {
  tenant: PlatformTenant;
  why: string;
  tone: 'warning' | 'danger' | 'info';
}

/** `/platform` — the SaaS at a glance: revenue, growth, churn, trials ending and schools that need a look. */
@Component({
  selector: 'app-platform-overview-page',
  imports: [
    DatePipe,
    DecimalPipe,
    LowerCasePipe,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiCardHeader,
    UiChart,
    UiEmptyState,
    UiIcon,
    UiPageHeader,
    UiSkeleton,
    UiStatCard,
  ],
  providers: [PlatformOverviewStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './platform-overview.page.html',
})
export class PlatformOverviewPage {
  protected readonly store = inject(PlatformOverviewStore);
  private readonly num = new Intl.NumberFormat();
  protected readonly meta = STATUS_META;
  protected readonly fill = STATUS_FILL;
  protected readonly ago = ago;
  protected readonly daysUntil = daysUntil;

  /** MRR per currency, the platform's base currency (USD, the plans' default) first, then by amount. */
  protected readonly mrr = computed(() => {
    const a = this.store.analytics();
    if (!a) return [];
    return a.mrr
      .map((m) => ({ ...m, arr: m.amount_minor * 12 }))
      .sort((x, y) => Number(y.currency === 'USD') - Number(x.currency === 'USD'));
  });

  /** Lifecycle segments with counts and shares. */
  protected readonly lifecycle = computed(() => {
    const a = this.store.analytics();
    if (!a) return [];
    return TENANT_STATUSES.map((s) => ({
      status: s,
      count: a.by_status[s] ?? 0,
      pct: a.total ? ((a.by_status[s] ?? 0) / a.total) * 100 : 0,
    }));
  });

  protected readonly topPlan = computed(() =>
    Math.max(1, ...(this.store.analytics()?.by_plan.map((p) => p.tenants) ?? [])),
  );

  protected readonly signupsThisMonth = computed(
    () => this.store.analytics()?.signups.at(-1)?.count ?? 0,
  );

  protected readonly signupsChart = computed(() => {
    const a = this.store.analytics();
    if (!a) return null;
    const last = a.signups.length - 1;
    return {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { left: 8, right: 8, top: 24, bottom: 8, containLabel: true },
      xAxis: { type: 'category', data: a.signups.map((s) => monthLabel(s.month)) },
      yAxis: { type: 'value', minInterval: 1 },
      series: [
        {
          name: 'New schools',
          type: 'bar',
          barMaxWidth: 28,
          itemStyle: { borderRadius: [4, 4, 0, 0] },
          label: {
            show: true,
            position: 'top',
            formatter: (p: { dataIndex: number; value: number }) =>
              p.dataIndex === last ? String(p.value) : '',
          },
          data: a.signups.map((s) => s.count),
        },
      ],
    };
  });

  /** Schools to look at: overdue, suspended, and paying schools nobody has signed in to for two weeks. */
  protected readonly attention = computed<Attention[]>(() => {
    const out: Attention[] = [];
    for (const t of this.store.tenants()) {
      if (t.status === 'past_due') out.push({ tenant: t, why: 'Payment overdue', tone: 'warning' });
      else if (t.status === 'suspended') out.push({ tenant: t, why: 'Suspended', tone: 'danger' });
      else if (paying(t.status) && dormant(t))
        out.push({ tenant: t, why: 'No sign-ins for 2 weeks', tone: 'info' });
    }
    return out;
  });

  protected initials(name: string): string {
    return name
      .split(/\s+/)
      .filter((w) => /^[A-Za-z]/.test(w))
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase();
  }

  protected count(n: number): string {
    return this.num.format(n);
  }
}
