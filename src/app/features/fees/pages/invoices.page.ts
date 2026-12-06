import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { CsvExport } from '../../../shared/data/csv-export';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { csvMoney } from '../../../shared/utils/csv';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  DialogService,
  DrawerService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiEmptyState,
  UiFilterBar,
  UiPageHeader,
  UiPagination,
  UiSelect,
  UiSwitch,
  type TableColumn,
} from '../../../shared/ui';
import { InvoiceDrawer, type InvoiceDrawerData } from '../components/invoice.drawer';
import { FeesNav } from '../components/fees-nav';
import { InvoicesApi } from '../data-access/invoices.api';
import { InvoicesListStore, invoiceQuery } from '../data-access/invoices-list.store';
import {
  INVOICE_STATUS,
  type Invoice,
  type InvoiceStatus,
  type InvoiceSummary,
  isOverdue,
  periodText,
  todayIso,
} from '../data-access/invoices.models';

/** /fees/invoices — the year's invoices with filters, detail drawer and challans. */
@Component({
  selector: 'app-invoices-page',
  imports: [
    DatePipe,
    FeesNav,
    HasPermissionDirective,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiFilterBar,
    UiPageHeader,
    UiPagination,
    UiSelect,
    UiSwitch,
  ],
  providers: [InvoicesListStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Invoices"
      description="Fee invoices for the selected year. Open one for its charges, fines and challan."
      [breadcrumbs]="[{ label: 'Fees', link: '/fees' }, { label: 'Invoices' }]"
    >
      <button
        uiButton
        variant="outline"
        icon="download"
        [loading]="csv.busy() === '/invoices/export.csv'"
        (click)="export()"
      >
        Export
      </button>
      <ng-container *hasPermission="'fees.invoice.create'">
        <button uiButton variant="outline" icon="clock" [loading]="applying()" (click)="lateFees()">
          Apply late fees
        </button>
        <a uiButton icon="plus" routerLink="/fees/generate">Generate invoices</a>
      </ng-container>
    </ui-page-header>
    <app-fees-nav />

    @if (store.filters().batch_id) {
      <div
        class="mb-3 flex flex-wrap items-center gap-2 rounded-md bg-info-soft px-3 py-2 text-sm text-info"
        role="status"
      >
        Showing one generation run.
        <button uiButton variant="link" size="sm" (click)="store.setFilters({ batch_id: '' })">
          Show all invoices
        </button>
      </div>
    }

    <ui-filter-bar
      class="mb-4"
      placeholder="Invoice no., student or admission no."
      [search]="store.filters().q"
      (searchChange)="store.setFilters({ q: $event })"
      [activeCount]="store.activeCount()"
      (clear)="store.reset()"
    >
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
      <select
        uiSelect
        class="sm:w-40!"
        aria-label="Period"
        (change)="store.setFilters({ period: $any($event.target).value })"
      >
        <option value="" [selected]="!store.filters().period">Any period</option>
        @for (p of store.periods(); track p) {
          <option [value]="p" [selected]="p === store.filters().period">{{ text(p) }}</option>
        }
      </select>
      <select
        uiSelect
        class="sm:w-36!"
        aria-label="Class"
        (change)="store.setFilters({ class_id: $any($event.target).value })"
      >
        <option value="" [selected]="!store.filters().class_id">All classes</option>
        @for (c of store.classes(); track c.id) {
          <option [value]="c.id" [selected]="c.id === store.filters().class_id">
            {{ c.name }}
          </option>
        }
      </select>
      @if (store.classSections().length > 1) {
        <select
          uiSelect
          class="sm:w-32!"
          aria-label="Section"
          (change)="store.setFilters({ section_id: $any($event.target).value })"
        >
          <option value="" [selected]="!store.filters().section_id">All sections</option>
          @for (s of store.classSections(); track s.id) {
            <option [value]="s.id" [selected]="s.id === store.filters().section_id">
              Section {{ s.name }}
            </option>
          }
        </select>
      }
      <ui-switch
        [checked]="store.filters().overdue"
        (checkedChange)="store.setFilters({ overdue: $event })"
      >
        Overdue only
      </ui-switch>
    </ui-filter-bar>

    @if (store.error()) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load invoices"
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
          <ng-template uiCell="number" let-row>
            <p class="font-medium text-fg">{{ r(row).number }}</p>
            <p class="text-xs text-fg-muted">{{ text(r(row).period_label) }}</p>
          </ng-template>
          <ng-template uiCell="student_name" let-row>
            <p class="text-fg">{{ r(row).student_name }}</p>
            <p class="text-xs text-fg-muted">{{ r(row).admission_no }}</p>
          </ng-template>
          <ng-template uiCell="due_date" let-row>
            <span
              class="whitespace-nowrap"
              [class.text-danger]="late(r(row))"
              [class.font-medium]="late(r(row))"
            >
              {{ r(row).due_date | date: 'MMM d, y' }}
            </span>
          </ng-template>
          <ng-template uiCell="net_minor" let-row>
            <span class="tabular-nums">{{ r(row).net_minor | money }}</span>
          </ng-template>
          <ng-template uiCell="balance_minor" let-row>
            <span class="font-medium tabular-nums" [class.text-fg-subtle]="!r(row).balance_minor">
              {{ r(row).balance_minor | money }}
            </span>
          </ng-template>
          <ng-template uiCell="status" let-row>
            <ui-badge [tone]="late(r(row)) ? 'danger' : statusMeta[r(row).status].tone" dot>
              {{ late(r(row)) ? 'Overdue' : statusMeta[r(row).status].label }}
            </ui-badge>
          </ng-template>
          <ui-empty-state
            empty
            icon="file-text"
            [title]="
              store.activeCount() || store.filters().q ? 'No invoices match' : 'No invoices yet'
            "
            [description]="
              store.activeCount() || store.filters().q
                ? 'Try other filters.'
                : 'Generate the first month or installment for the year.'
            "
          >
            @if (store.activeCount() || store.filters().q) {
              <button uiButton variant="outline" (click)="store.reset()">Clear filters</button>
            } @else {
              <a uiButton routerLink="/fees/generate" *hasPermission="'fees.invoice.create'"
                >Generate invoices</a
              >
            }
          </ui-empty-state>
        </ui-data-table>
      </ui-card>
      @if (store.page() > 1 || store.hasMore()) {
        <ui-pagination
          class="mt-3"
          [hasPrev]="store.page() > 1"
          [hasNext]="store.hasMore()"
          [summary]="'Page ' + store.page()"
          (prev)="store.prev()"
          (next)="store.next()"
        />
      }
    }
  `,
})
export class InvoicesPage {
  protected readonly store = inject(InvoicesListStore);
  protected readonly csv = inject(CsvExport);

  /** Every row matching the filters (not just this page) as CSV. */
  protected export(): void {
    void this.csv.download({
      path: '/invoices/export.csv',
      name: 'invoices',
      params: invoiceQuery(this.store.filters(), this.ctx),
      demo: () => [
        [
          'Invoice no',
          'Admission no',
          'Student',
          'Period',
          'Issued',
          'Due',
          'Gross',
          'Discount',
          'Fine',
          'Net',
          'Paid',
          'Balance',
          'Status',
        ],
        ...this.store
          .items()
          .map((i) => [
            i.number,
            i.admission_no,
            i.student_name,
            i.period_label,
            i.issue_date,
            i.due_date,
            csvMoney(i.gross_minor),
            csvMoney(i.discount_minor),
            csvMoney(i.fine_minor),
            csvMoney(i.net_minor),
            csvMoney(i.paid_minor),
            csvMoney(i.balance_minor),
            i.status,
          ]),
      ],
    });
  }
  private readonly drawers = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly api = inject(InvoicesApi);
  private readonly ctx = inject(TenantContext);
  protected readonly statusMeta = INVOICE_STATUS;
  protected readonly statuses = Object.keys(INVOICE_STATUS) as InvoiceStatus[];
  protected readonly text = periodText;
  protected readonly applying = signal(false);
  private readonly today = todayIso();
  protected readonly columns: TableColumn<InvoiceSummary>[] = [
    { key: 'number', header: 'Invoice' },
    { key: 'student_name', header: 'Student' },
    { key: 'due_date', header: 'Due', class: 'hidden md:table-cell' },
    { key: 'net_minor', header: 'Total', align: 'right', class: 'hidden sm:table-cell' },
    { key: 'balance_minor', header: 'Balance', align: 'right' },
    { key: 'status', header: 'Status', class: 'hidden sm:table-cell' },
  ];

  constructor() {
    const q = inject(ActivatedRoute).snapshot.queryParamMap;
    const batch = q.get('batch');
    const student = q.get('q');
    if (batch || student) this.store.setFilters({ batch_id: batch ?? '', q: student ?? '' });
  }

  protected r(row: unknown): InvoiceSummary {
    return row as InvoiceSummary;
  }

  protected late(i: InvoiceSummary): boolean {
    return isOverdue(i, this.today);
  }

  protected open(i: InvoiceSummary): void {
    this.drawers
      .open<Invoice, InvoiceDrawerData, InvoiceDrawer>(InvoiceDrawer, { id: i.id }, '36rem')
      .closed.subscribe((changed) => changed && this.store.put(changed));
  }

  protected async lateFees(): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: 'Apply late fees now?',
      message:
        'Overdue invoices get the late fee from Settings → Preferences. Running it again the same day adds nothing; waived amounts are never charged again.',
      confirmText: 'Apply late fees',
    });
    if (!ok) return;
    this.applying.set(true);
    try {
      const r = await firstValueFrom(this.api.applyLateFees(this.ctx.branchId()!));
      this.toast.success(
        r.invoices
          ? `Late fees added to ${r.invoices} ${r.invoices === 1 ? 'invoice' : 'invoices'}`
          : 'No late fees due',
        r.invoices ? undefined : 'Nothing is overdue past the grace period, or the policy is off.',
      );
      if (r.invoices) void this.store.load();
    } catch (e) {
      this.toast.error('Could not apply late fees', toProblem(e).detail);
    } finally {
      this.applying.set(false);
    }
  }
}
