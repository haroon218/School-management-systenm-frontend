import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { TenantContext } from '../../../core/auth/tenant-context';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  UiButton,
  UiCard,
  UiCardHeader,
  UiChart,
  UiEmptyState,
  UiIcon,
  UiPageHeader,
  UiSkeleton,
  UiStatCard,
  type IconName,
} from '../../../shared/ui';
import {
  AGEING_BUCKETS,
  type AdminDashboard,
  type CalendarEventType,
  collectionRate,
  overdueOf,
  studentStatusLabel,
} from '../data-access/dashboard.models';
import { DashboardStore } from '../data-access/dashboard.store';

const EVENT_META: Record<CalendarEventType, { icon: IconName; cls: string }> = {
  exam: {
    icon: 'clipboard',
    cls: 'bg-primary-50 text-primary-600 dark:bg-primary-900/40 dark:text-primary-300',
  },
  ptm: { icon: 'users', cls: 'bg-info-soft text-info' },
  event: { icon: 'trophy', cls: 'bg-warning-soft text-warning' },
  holiday: { icon: 'calendar', cls: 'bg-success-soft text-success' },
  vacation: { icon: 'sun', cls: 'bg-success-soft text-success' },
  other: { icon: 'calendar', cls: 'bg-surface-2 text-fg-muted' },
};

/** `/dashboard` — the owner/principal home: students, staff, fees, ageing, enrolment and events. */
@Component({
  selector: 'app-admin-dashboard-page',
  imports: [
    DatePipe,
    RouterLink,
    HasPermissionDirective,
    MoneyPipe,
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
  providers: [DashboardStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-dashboard.page.html',
})
export class AdminDashboardPage {
  protected readonly store = inject(DashboardStore);
  protected readonly ctx = inject(TenantContext);
  private readonly auth = inject(AuthService);
  private readonly money = new MoneyPipe();
  protected readonly eventMeta = EVENT_META;
  protected readonly buckets = AGEING_BUCKETS;
  protected readonly overdue = (d: AdminDashboard) => overdueOf(d.fees.ageing);

  protected readonly today = new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());
  protected readonly firstName = computed(() => this.auth.me()?.full_name.split(' ')[0] ?? '');
  protected readonly greeting = computed(() => {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  });

  protected readonly statuses = computed(() =>
    Object.entries(this.store.data()?.students.by_status ?? {})
      .sort((a, b) => b[1] - a[1])
      .map(([key, count]) => ({ key, label: studentStatusLabel(key), count })),
  );

  protected admissionsHint(n: number): string {
    return n ? `${n} admitted this month` : 'No admissions this month';
  }

  protected collectedHint(d: AdminDashboard): string {
    const rate = collectionRate(d.fees.collected_this_month_minor, d.fees.billed_this_month_minor);
    const today = this.money.transform(d.fees.collected_today_minor, { compact: true });
    return rate === null ? `${today} today` : `${rate}% of billed · ${today} today`;
  }

  /** One series over ordered buckets: a single hue, values in the tooltip. */
  protected readonly ageingChart = computed(() => {
    const d = this.store.data();
    if (!d) return null;
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        valueFormatter: (v: number) => this.money.transform(Math.round(v * 100)),
      },
      grid: { left: 8, right: 8, top: 16, bottom: 8, containLabel: true },
      xAxis: { type: 'category', data: AGEING_BUCKETS.map((b) => b.label) },
      yAxis: {
        type: 'value',
        axisLabel: {
          formatter: (v: number) => this.money.transform(v * 100, { compact: true }),
        },
      },
      series: [
        {
          name: 'Unpaid',
          type: 'bar',
          barMaxWidth: 40,
          itemStyle: { borderRadius: [4, 4, 0, 0] },
          data: AGEING_BUCKETS.map((b) => d.fees.ageing[b.key] / 100),
        },
      ],
    };
  });

  protected readonly enrolmentChart = computed(() => {
    const d = this.store.data();
    if (!d) return null;
    const years = [...d.enrolment_trend].sort((a, b) => a.start_date.localeCompare(b.start_date));
    return {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { left: 8, right: 8, top: 24, bottom: 8, containLabel: true },
      xAxis: { type: 'category', data: years.map((y) => y.name) },
      yAxis: { type: 'value', minInterval: 1 },
      series: [
        {
          name: 'Students',
          type: 'bar',
          barMaxWidth: 40,
          itemStyle: { borderRadius: [4, 4, 0, 0] },
          // Label only the latest year; the tooltip carries the rest.
          label: {
            show: true,
            position: 'top',
            formatter: (p: { dataIndex: number; value: number }) =>
              p.dataIndex === years.length - 1 ? p.value.toLocaleString() : '',
          },
          data: years.map((y) => y.students),
        },
      ],
    };
  });
}
