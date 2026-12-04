import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { TenantContext } from '../../../core/auth/tenant-context';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  UiBadge,
  UiButton,
  UiCard,
  UiCardHeader,
  UiCellDef,
  UiChart,
  UiDataTable,
  UiEmptyState,
  UiIcon,
  UiPageHeader,
  UiSkeleton,
  UiStatCard,
  type IconName,
  type TableColumn,
} from '../../../shared/ui';
import type { AdminDashboard } from '../data-access/dashboard.models';
import { DashboardStore } from '../data-access/dashboard.store';

type Payment = AdminDashboard['recent_payments'][number];

const EVENT_META: Record<
  AdminDashboard['upcoming'][number]['type'],
  { icon: IconName; cls: string }
> = {
  exam: {
    icon: 'clipboard',
    cls: 'bg-primary-50 text-primary-600 dark:bg-primary-900/40 dark:text-primary-300',
  },
  ptm: { icon: 'users', cls: 'bg-info-soft text-info' },
  event: { icon: 'trophy', cls: 'bg-warning-soft text-warning' },
  holiday: { icon: 'calendar', cls: 'bg-success-soft text-success' },
};

@Component({
  selector: 'app-admin-dashboard-page',
  imports: [
    DatePipe,
    RouterLink,
    HasPermissionDirective,
    MoneyPipe,
    UiBadge,
    UiButton,
    UiCard,
    UiCardHeader,
    UiCellDef,
    UiChart,
    UiDataTable,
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

  protected readonly firstName = computed(() => this.auth.me()?.full_name.split(' ')[0] ?? '');
  protected readonly greeting = computed(() => {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  });
  protected readonly eventMeta = EVENT_META;

  protected readonly paymentCols: TableColumn<Payment>[] = [
    { key: 'student_name', header: 'Student' },
    { key: 'receipt_no', header: 'Receipt', class: 'hidden md:table-cell' },
    { key: 'mode', header: 'Mode', class: 'hidden sm:table-cell' },
    { key: 'paid_at', header: 'Time', class: 'hidden lg:table-cell' },
    { key: 'amount_minor', header: 'Amount', align: 'right' },
  ];

  protected readonly collectionChart = computed(() => {
    const d = this.store.data();
    if (!d) return null;
    return {
      legend: { top: 0, right: 0, itemWidth: 10, itemHeight: 10, icon: 'roundRect' },
      tooltip: {
        trigger: 'axis',
        valueFormatter: (v: number) => this.money.transform(v * 100, { compact: true }),
      },
      xAxis: { type: 'category', data: d.collection_trend.map((m) => m.month) },
      yAxis: {
        type: 'value',
        axisLabel: { formatter: (v: number) => this.money.transform(v * 100, { compact: true }) },
      },
      series: [
        {
          name: 'Collected',
          type: 'bar',
          barWidth: '38%',
          itemStyle: { borderRadius: [6, 6, 0, 0] },
          data: d.collection_trend.map((m) => m.collected_minor / 100),
        },
        {
          name: 'Billed',
          type: 'line',
          smooth: true,
          symbol: 'circle',
          symbolSize: 6,
          lineStyle: { width: 2, type: 'dashed' },
          data: d.collection_trend.map((m) => m.billed_minor / 100),
        },
      ],
    };
  });

  protected readonly feeStatusChart = computed(() => {
    const d = this.store.data();
    if (!d) return null;
    const labels: Record<string, string> = {
      paid: 'Paid',
      partially_paid: 'Partial',
      issued: 'Unpaid',
      overdue: 'Overdue',
    };
    return {
      tooltip: { trigger: 'item' },
      legend: { bottom: 0, itemWidth: 10, itemHeight: 10, icon: 'circle' },
      color: ['var(--success)', 'var(--warning)', 'var(--info)', 'var(--danger)'].map(cssVar),
      series: [
        {
          type: 'pie',
          radius: ['58%', '80%'],
          center: ['50%', '44%'],
          padAngle: 2,
          itemStyle: { borderRadius: 6 },
          label: { show: false },
          data: d.fee_status.map((s) => ({ name: labels[s.status], value: s.count })),
        },
      ],
    };
  });

  protected readonly attendanceChart = computed(() => {
    const d = this.store.data();
    if (!d) return null;
    return {
      tooltip: { trigger: 'axis', valueFormatter: (v: number) => v + '%' },
      xAxis: {
        type: 'category',
        data: d.attendance_by_class.map((c) => c.class_name),
        axisLabel: { interval: 0, rotate: 30 },
      },
      yAxis: { type: 'value', min: 80, max: 100, axisLabel: { formatter: '{value}%' } },
      series: [
        {
          type: 'bar',
          barWidth: '45%',
          itemStyle: { borderRadius: [6, 6, 0, 0] },
          data: d.attendance_by_class.map((c) => c.present_pct),
        },
      ],
    };
  });
}

function cssVar(v: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(v.slice(4, -1)).trim();
}
