import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TenantContext } from '../../../core/auth/tenant-context';
import { CsvExport } from '../../../shared/data/csv-export';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { csvMoney } from '../../../shared/utils/csv';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  DrawerService,
  UiBadge,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiDatePicker,
  UiEmptyState,
  UiFilterBar,
  UiPageHeader,
  UiPagination,
  UiSelect,
  type TableColumn,
} from '../../../shared/ui';
import { FeesNav } from '../components/fees-nav';
import { PaymentDrawer, type PaymentDrawerData } from '../components/payment.drawer';
import { PaymentsListStore, paymentQuery } from '../data-access/payments-list.store';
import {
  PAYMENT_MODES,
  PAYMENT_STATUS,
  type Payment,
  type PaymentStatus,
  type PaymentSummary,
  modeLabel,
} from '../data-access/payments.models';

/** /fees/payments — every payment received, latest first; open one to reprint or reverse it. */
@Component({
  selector: 'app-payments-page',
  imports: [
    DatePipe,
    FeesNav,
    FormsModule,
    HasPermissionDirective,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiDatePicker,
    UiEmptyState,
    UiFilterBar,
    UiPageHeader,
    UiPagination,
    UiSelect,
  ],
  providers: [PaymentsListStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Payments"
      description="Every payment received at this branch. Open one to reprint its receipt or reverse it."
      [breadcrumbs]="[{ label: 'Fees', link: '/fees' }, { label: 'Payments' }]"
    >
      <button
        uiButton
        variant="outline"
        icon="download"
        [loading]="csv.busy() === '/payments/export.csv'"
        (click)="export()"
      >
        Export
      </button>
      <a uiButton icon="wallet" routerLink="/fees/collect" *hasPermission="'fees.payment.create'"
        >Collect fees</a
      >
    </ui-page-header>
    <app-fees-nav />

    <ui-filter-bar
      class="mb-4"
      placeholder="Receipt no., student or admission no."
      [search]="store.filters().q"
      (searchChange)="store.setFilters({ q: $event })"
      [activeCount]="store.activeCount()"
      (clear)="store.reset()"
    >
      <select
        uiSelect
        class="sm:w-40!"
        aria-label="Mode"
        (change)="store.setFilters({ mode: $any($event.target).value })"
      >
        <option value="" [selected]="!store.filters().mode">Any mode</option>
        @for (m of modes; track m.value) {
          <option [value]="m.value" [selected]="m.value === store.filters().mode">
            {{ m.label }}
          </option>
        }
      </select>
      <select
        uiSelect
        class="sm:w-36!"
        aria-label="Status"
        (change)="store.setFilters({ status: $any($event.target).value })"
      >
        <option value="" [selected]="!store.filters().status">Any status</option>
        @for (s of statuses; track s) {
          <option [value]="s" [selected]="s === store.filters().status">
            {{ statusMeta[s].label }}
          </option>
        }
      </select>
      <div class="sm:w-40">
        <label class="sr-only" for="pay-from">Paid from</label>
        <ui-date-picker
          id="pay-from"
          placeholder="From"
          [max]="store.filters().to ?? undefined"
          [ngModel]="store.filters().from"
          (ngModelChange)="store.setFilters({ from: $event })"
        />
      </div>
      <div class="sm:w-40">
        <label class="sr-only" for="pay-to">Paid until</label>
        <ui-date-picker
          id="pay-to"
          placeholder="To"
          [min]="store.filters().from ?? undefined"
          [ngModel]="store.filters().to"
          (ngModelChange)="store.setFilters({ to: $event })"
        />
      </div>
    </ui-filter-bar>

    @if (store.error()) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load payments"
          [description]="store.error()!"
        >
          <button uiButton variant="outline" (click)="store.load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <ui-data-table
          [columns]="columns"
          [rows]="store.items()"
          [loading]="store.loading()"
          clickable
          (rowClick)="open($any($event))"
        >
          <ng-template uiCell="receipt_no" let-row>
            <p class="font-medium text-fg">{{ r(row).receipt_no }}</p>
            <p class="text-xs text-fg-muted">{{ r(row).paid_at | date: 'MMM d, y, h:mm a' }}</p>
          </ng-template>
          <ng-template uiCell="student_name" let-row>
            <p class="text-fg">{{ r(row).student_name }}</p>
            <p class="text-xs text-fg-muted">{{ r(row).admission_no }}</p>
          </ng-template>
          <ng-template uiCell="mode" let-row>
            <p class="text-fg">{{ mode(r(row).mode) }}</p>
            @if (r(row).reference) {
              <p class="max-w-40 truncate text-xs text-fg-muted">{{ r(row).reference }}</p>
            }
          </ng-template>
          <ng-template uiCell="amount_minor" let-row>
            <span
              class="font-medium tabular-nums"
              [class.line-through]="r(row).status === 'reversed'"
              [class.text-fg-subtle]="r(row).status === 'reversed'"
            >
              {{ r(row).amount_minor | money }}
            </span>
          </ng-template>
          <ng-template uiCell="status" let-row>
            <ui-badge [tone]="statusMeta[r(row).status].tone" dot>
              {{ statusMeta[r(row).status].label }}
            </ui-badge>
          </ng-template>
          <ui-empty-state
            empty
            icon="receipt"
            [title]="filtered() ? 'No payments match' : 'No payments yet'"
            [description]="
              filtered()
                ? 'Try other filters or dates.'
                : 'Payments collected at the desk appear here.'
            "
          >
            @if (filtered()) {
              <button uiButton variant="outline" (click)="store.reset()">Clear filters</button>
            } @else {
              <a uiButton routerLink="/fees/collect" *hasPermission="'fees.payment.create'"
                >Collect fees</a
              >
            }
          </ui-empty-state>
        </ui-data-table>
      </ui-card>
      <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
        @if (store.items().length) {
          <p class="text-sm text-fg-muted">
            Received on this page:
            <span class="font-medium text-fg tabular-nums">{{ store.pageTotal() | money }}</span>
          </p>
        }
        @if (store.page() > 1 || store.hasMore()) {
          <ui-pagination
            class="ml-auto"
            [hasPrev]="store.page() > 1"
            [hasNext]="store.hasMore()"
            [summary]="'Page ' + store.page()"
            (prev)="store.prev()"
            (next)="store.next()"
          />
        }
      </div>
    }
  `,
})
export class PaymentsPage {
  protected readonly store = inject(PaymentsListStore);
  protected readonly csv = inject(CsvExport);
  private readonly ctx = inject(TenantContext);

  /** Every row matching the filters (not just this page) as CSV. */
  protected export(): void {
    void this.csv.download({
      path: '/payments/export.csv',
      name: 'payments',
      params: paymentQuery(this.store.filters(), this.ctx),
      demo: () => [
        [
          'Receipt no',
          'Paid at',
          'Admission no',
          'Student',
          'Amount',
          'Mode',
          'Reference',
          'Status',
        ],
        ...this.store
          .items()
          .map((p) => [
            p.receipt_no,
            p.paid_at,
            p.admission_no,
            p.student_name,
            csvMoney(p.amount_minor),
            p.mode,
            p.reference,
            p.status,
          ]),
      ],
    });
  }
  private readonly drawers = inject(DrawerService);
  protected readonly modes = PAYMENT_MODES;
  protected readonly statusMeta = PAYMENT_STATUS;
  protected readonly statuses = Object.keys(PAYMENT_STATUS) as PaymentStatus[];
  protected readonly mode = modeLabel;
  protected readonly columns: TableColumn<PaymentSummary>[] = [
    { key: 'receipt_no', header: 'Receipt' },
    { key: 'student_name', header: 'Student' },
    { key: 'mode', header: 'Mode', class: 'hidden md:table-cell' },
    { key: 'amount_minor', header: 'Amount', align: 'right' },
    { key: 'status', header: 'Status', class: 'hidden sm:table-cell' },
  ];

  protected filtered(): boolean {
    return !!(this.store.activeCount() || this.store.filters().q);
  }

  protected r(row: unknown): PaymentSummary {
    return row as PaymentSummary;
  }

  protected open(p: PaymentSummary): void {
    this.drawers
      .open<Payment, PaymentDrawerData, PaymentDrawer>(PaymentDrawer, { id: p.id }, '32rem')
      .closed.subscribe((changed) => changed && this.store.put(changed));
  }
}
