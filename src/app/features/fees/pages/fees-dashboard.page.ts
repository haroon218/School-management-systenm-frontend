import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  UiBadge,
  UiButton,
  UiCard,
  UiCardHeader,
  UiChart,
  UiEmptyState,
  UiPageHeader,
  UiSkeleton,
  UiStatCard,
} from '../../../shared/ui';
import { FeesNav } from '../components/fees-nav';
import { PaymentsApi } from '../data-access/payments.api';
import {
  type AccountantDashboard,
  FEE_AGEING_BUCKETS,
  daysTone,
  modeLabel,
  pctChange,
} from '../data-access/payments.models';

/** `/fees` — the fee desk's day: today's takings by mode, the month, ageing, top defaulters, latest receipts. */
@Component({
  selector: 'app-fees-dashboard-page',
  imports: [
    DatePipe,
    FeesNav,
    HasPermissionDirective,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiCardHeader,
    UiChart,
    UiEmptyState,
    UiPageHeader,
    UiSkeleton,
    UiStatCard,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Fee desk"
      [description]="
        (ctx.branch()?.name ?? 'All branches') +
        (data() ? ' · as of ' + (data()!.as_of | date: 'EEE, MMM d') : '')
      "
      [breadcrumbs]="[{ label: 'Fees' }]"
    >
      <a
        uiButton
        variant="outline"
        icon="plus"
        routerLink="/fees/generate"
        *hasPermission="'fees.invoice.create'"
        >Generate invoices</a
      >
      <a uiButton icon="wallet" routerLink="/fees/collect" *hasPermission="'fees.payment.create'"
        >Collect fees</a
      >
    </ui-page-header>
    <app-fees-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the fee desk" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      @let d = data();
      <section class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Key figures">
        <ui-stat-card
          label="Collected today"
          icon="wallet"
          tone="success"
          [loading]="!d"
          [value]="d ? (d.today.total_minor | money) : '—'"
          [hint]="d ? d.today.payments + (d.today.payments === 1 ? ' payment' : ' payments') : ''"
        />
        <ui-stat-card
          label="This month"
          icon="trending-up"
          [loading]="!d"
          [value]="d ? (d.this_month_minor | money: { compact: true }) : '—'"
          [delta]="d ? monthDelta(d) : undefined"
          deltaLabel="vs last month"
          [hint]="d && monthDelta(d) === undefined ? 'Nothing collected last month' : ''"
        />
        <ui-stat-card
          label="Billed this month"
          icon="file-text"
          tone="info"
          [loading]="!d"
          [value]="d ? (d.billed_this_month_minor | money: { compact: true }) : '—'"
          [hint]="d ? rateHint(d) : ''"
        />
        <ui-stat-card
          label="Overdue"
          icon="receipt"
          tone="danger"
          [loading]="!d"
          [value]="d ? (overdue(d) | money: { compact: true }) : '—'"
          [hint]="
            d ? 'of ' + (d.ageing.outstanding_minor | money: { compact: true }) + ' unpaid' : ''
          "
        />
      </section>

      <section class="mt-6 grid gap-4 lg:grid-cols-3">
        <ui-card>
          <ui-card-header title="Today by mode" subtitle="Completed payments" />
          @if (!d) {
            <ui-skeleton class="h-40 w-full" />
          } @else if (!d.today.by_mode.length) {
            <ui-empty-state
              icon="wallet"
              title="Nothing collected yet today"
              description="Payments taken at the desk show up here."
            />
          } @else {
            <ul class="flex flex-col gap-3">
              @for (m of d.today.by_mode; track m.mode) {
                <li>
                  <div class="mb-1 flex justify-between gap-3 text-sm">
                    <span class="text-fg">
                      {{ mode(m.mode) }}
                      <span class="text-fg-muted">· {{ m.payments }}</span>
                    </span>
                    <span class="font-medium text-fg tabular-nums">{{
                      m.amount_minor | money
                    }}</span>
                  </div>
                  <div class="h-2 rounded-full bg-surface-2" aria-hidden="true">
                    <div
                      class="h-2 rounded-full bg-primary-600"
                      [style.width.%]="share(m.amount_minor, d.today.total_minor)"
                    ></div>
                  </div>
                </li>
              }
            </ul>
          }
        </ui-card>

        <ui-card class="lg:col-span-2">
          <ui-card-header
            title="Unpaid fees by age"
            subtitle="Outstanding balance by days past due"
          >
            <a
              uiButton
              variant="ghost"
              size="sm"
              iconRight="chevron-right"
              routerLink="/fees/defaulters"
              >Defaulters</a
            >
          </ui-card-header>
          @if (!d) {
            <ui-skeleton class="h-[240px] w-full" />
          } @else if (!d.ageing.outstanding_minor) {
            <ui-empty-state
              icon="circle-check"
              title="Nothing outstanding"
              description="Every issued invoice is paid."
            />
          } @else {
            <ui-chart [option]="ageingChart()!" [height]="240" />
            <table class="sr-only">
              <caption>
                Unpaid fees by age
              </caption>
              @for (b of buckets; track b.key) {
                <tr>
                  <th scope="row">{{ b.label }}</th>
                  <td>{{ d.ageing[b.key] | money }}</td>
                </tr>
              }
            </table>
          }
        </ui-card>
      </section>

      <section class="mt-6 grid gap-4 lg:grid-cols-2">
        <ui-card flush>
          <div class="p-5 pb-3">
            <ui-card-header title="Largest overdue balances">
              <a
                uiButton
                variant="ghost"
                size="sm"
                iconRight="chevron-right"
                routerLink="/fees/defaulters"
                >All defaulters</a
              >
            </ui-card-header>
          </div>
          @if (!d) {
            <div class="px-5 pb-5"><ui-skeleton class="h-40 w-full" /></div>
          } @else if (!d.defaulters.length) {
            <ui-empty-state icon="circle-check" title="No overdue fees" />
          } @else {
            <ul class="divide-y divide-border border-t border-border">
              @for (x of d.defaulters; track x.student_id) {
                <li>
                  <a
                    class="flex items-center gap-3 px-5 py-3 hover:bg-surface-2"
                    [routerLink]="['/fees/ledger', x.student_id]"
                  >
                    <span class="min-w-0 flex-1">
                      <span class="block truncate text-sm font-medium text-fg">{{
                        x.full_name
                      }}</span>
                      <span class="block text-xs text-fg-muted">
                        {{ x.admission_no }} · {{ x.invoices }}
                        {{ x.invoices === 1 ? 'invoice' : 'invoices' }}
                      </span>
                    </span>
                    <ui-badge [tone]="tone(x.days_overdue)">{{ x.days_overdue }}d</ui-badge>
                    <span class="w-28 text-right text-sm font-semibold text-danger tabular-nums">
                      {{ x.overdue_minor | money }}
                    </span>
                  </a>
                </li>
              }
            </ul>
          }
        </ui-card>

        <ui-card flush>
          <div class="p-5 pb-3">
            <ui-card-header title="Latest payments">
              <a
                uiButton
                variant="ghost"
                size="sm"
                iconRight="chevron-right"
                routerLink="/fees/payments"
                >Payments log</a
              >
            </ui-card-header>
          </div>
          @if (!d) {
            <div class="px-5 pb-5"><ui-skeleton class="h-40 w-full" /></div>
          } @else if (!d.recent_payments.length) {
            <ui-empty-state icon="receipt" title="No payments yet" />
          } @else {
            <ul class="divide-y divide-border border-t border-border">
              @for (p of d.recent_payments; track p.id) {
                <li>
                  <a
                    class="flex items-center gap-3 px-5 py-3 hover:bg-surface-2"
                    [routerLink]="['/fees/payments', p.id, 'receipt']"
                  >
                    <span class="min-w-0 flex-1">
                      <span class="block truncate text-sm font-medium text-fg">{{
                        p.student_name
                      }}</span>
                      <span class="block text-xs text-fg-muted">
                        {{ p.receipt_no }} · {{ mode(p.mode) }} ·
                        {{ p.paid_at | date: 'MMM d, h:mm a' }}
                      </span>
                    </span>
                    @if (p.status === 'reversed') {
                      <ui-badge tone="neutral">Reversed</ui-badge>
                    }
                    <span
                      class="w-28 text-right text-sm font-medium tabular-nums"
                      [class.line-through]="p.status === 'reversed'"
                      [class.text-fg-subtle]="p.status === 'reversed'"
                    >
                      {{ p.amount_minor | money }}
                    </span>
                  </a>
                </li>
              }
            </ul>
          }
        </ui-card>
      </section>
    }
  `,
})
export class FeesDashboardPage {
  protected readonly ctx = inject(TenantContext);
  private readonly api = inject(PaymentsApi);
  private readonly money = new MoneyPipe();
  protected readonly buckets = FEE_AGEING_BUCKETS;
  protected readonly mode = modeLabel;
  protected readonly tone = daysTone;

  protected readonly data = signal<AccountantDashboard | null>(null);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  constructor() {
    effect(() => {
      this.ctx.branchId();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.data.set(null);
    try {
      const d = await firstValueFrom(this.api.dashboard(this.ctx.branchId() ?? undefined));
      if (mine === this.seq) this.data.set(d);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected overdue(d: AccountantDashboard): number {
    return d.ageing.outstanding_minor - d.ageing.current_minor;
  }

  protected monthDelta(d: AccountantDashboard): number | undefined {
    return pctChange(d.this_month_minor, d.last_month_minor);
  }

  protected rateHint(d: AccountantDashboard): string {
    if (!d.billed_this_month_minor) return 'Nothing billed yet this month';
    return `${Math.round((d.this_month_minor / d.billed_this_month_minor) * 100)}% collected so far`;
  }

  protected share(part: number, total: number): number {
    return total ? Math.max(2, (part / total) * 100) : 0;
  }

  /** One series over ordered buckets: a single hue, values in the tooltip. */
  protected readonly ageingChart = computed(() => {
    const d = this.data();
    if (!d) return null;
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        valueFormatter: (v: number) => this.money.transform(Math.round(v * 100)),
      },
      grid: { left: 8, right: 8, top: 16, bottom: 8, containLabel: true },
      xAxis: { type: 'category', data: FEE_AGEING_BUCKETS.map((b) => b.label) },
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
          data: FEE_AGEING_BUCKETS.map((b) => d.ageing[b.key] / 100),
        },
      ],
    };
  });
}
