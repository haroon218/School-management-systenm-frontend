import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TenantContext } from '../../../core/auth/tenant-context';
import { CsvExport } from '../../../shared/data/csv-export';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { csvMoney } from '../../../shared/utils/csv';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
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
  DialogService,
  ToastService,
  type TableColumn,
} from '../../../shared/ui';
import { RemindersDialog, type RemindersDialogData } from '../components/reminders.dialog';
import { PaymentsApi } from '../data-access/payments.api';
import { FeesNav } from '../components/fees-nav';
import { DefaultersStore, defaulterQuery } from '../data-access/defaulters.store';
import {
  type Defaulter,
  OVERDUE_BUCKETS,
  type ReminderResult,
  daysTone,
} from '../data-access/payments.models';

/** /fees/defaulters — students with overdue fees, longest overdue first, with the payer's phone. */
@Component({
  selector: 'app-defaulters-page',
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
  ],
  providers: [DefaultersStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Defaulters"
      description="Students with unpaid invoices past their due date, longest overdue first."
      [breadcrumbs]="[{ label: 'Fees', link: '/fees' }, { label: 'Defaulters' }]"
    >
      <button
        uiButton
        variant="outline"
        icon="download"
        [loading]="csv.busy() === '/fee-defaulters/export.csv'"
        (click)="export()"
      >
        Export
      </button>
      <button
        uiButton
        variant="outline"
        icon="send"
        *hasPermission="'fees.reminder.send'"
        (click)="remind()"
      >
        Send reminders
      </button>
    </ui-page-header>
    <app-fees-nav />

    <ui-filter-bar
      class="mb-4"
      placeholder="Student name or admission no."
      [search]="store.filters().q"
      (searchChange)="store.setFilters({ q: $event })"
      [activeCount]="store.activeCount()"
      (clear)="store.reset()"
    >
      <select
        uiSelect
        class="sm:w-36!"
        aria-label="Overdue for"
        (change)="store.setFilters({ min_days: +$any($event.target).value })"
      >
        @for (b of buckets; track b.value) {
          <option [value]="b.value" [selected]="b.value === store.filters().min_days">
            {{ b.label }}
          </option>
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
    </ui-filter-bar>

    @if (store.total() !== null && store.items().length && !store.error()) {
      <p class="mb-3 text-sm text-fg-muted" role="status">
        {{ store.total() }} {{ store.total() === 1 ? 'student owes' : 'students owe' }} overdue fees
        @if (!store.hasMore() && store.page() === 1) {
          · <span class="font-medium text-fg tabular-nums">{{ store.pageOverdue() | money }}</span>
          in total
        }
      </p>
    }

    @if (store.error()) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load defaulters"
          [description]="store.error()!"
        >
          <button uiButton variant="outline" (click)="store.load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <ui-data-table
          [columns]="columns"
          trackBy="student_id"
          [rows]="store.items()"
          [loading]="store.loading()"
          clickable
          (rowClick)="open($any($event))"
        >
          <ng-template uiCell="full_name" let-row>
            <p class="font-medium text-fg">{{ r(row).full_name }}</p>
            <p class="text-xs text-fg-muted">
              {{ r(row).admission_no }}
              @if (r(row).class_name) {
                · {{ r(row).class_name }}{{ r(row).section_name ? ' ' + r(row).section_name : '' }}
              }
            </p>
          </ng-template>
          <ng-template uiCell="guardian_name" let-row>
            @if (r(row).guardian_name) {
              <p class="text-fg">{{ r(row).guardian_name }}</p>
              @if (r(row).guardian_phone) {
                <a
                  class="text-xs text-primary-600 hover:underline"
                  [href]="'tel:' + r(row).guardian_phone"
                  (click)="$event.stopPropagation()"
                  >{{ r(row).guardian_phone }}</a
                >
              }
            } @else {
              <span class="text-fg-subtle">—</span>
            }
          </ng-template>
          <ng-template uiCell="oldest_due_date" let-row>
            <ui-badge [tone]="tone(r(row).days_overdue)">
              {{ r(row).days_overdue }} {{ r(row).days_overdue === 1 ? 'day' : 'days' }}
            </ui-badge>
            <p class="mt-0.5 text-xs text-fg-muted">
              since {{ r(row).oldest_due_date | date: 'MMM d' }} · {{ r(row).invoices }}
              {{ r(row).invoices === 1 ? 'invoice' : 'invoices' }}
            </p>
          </ng-template>
          <ng-template uiCell="overdue_minor" let-row>
            <span class="font-semibold text-danger tabular-nums">{{
              r(row).overdue_minor | money
            }}</span>
          </ng-template>
          <ng-template uiCell="actions" let-row>
            <a
              uiButton
              variant="outline"
              size="sm"
              icon="wallet"
              routerLink="/fees/collect"
              [queryParams]="{ student: r(row).student_id }"
              (click)="$event.stopPropagation()"
              *hasPermission="'fees.payment.create'"
              >Collect</a
            >
          </ng-template>
          <ui-empty-state
            empty
            [icon]="filtered() ? 'filter' : 'circle-check'"
            [title]="filtered() ? 'No defaulters match' : 'No overdue fees'"
            [description]="
              filtered()
                ? 'Try other filters.'
                : 'Everyone has paid what was due. Unpaid invoices show up here once their due date passes.'
            "
          >
            @if (filtered()) {
              <button uiButton variant="outline" (click)="store.reset()">Clear filters</button>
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
export class DefaultersPage {
  protected readonly store = inject(DefaultersStore);
  protected readonly csv = inject(CsvExport);

  /** Every row matching the filters (not just this page) as CSV. */
  protected export(): void {
    void this.csv.download({
      path: '/fee-defaulters/export.csv',
      name: 'fee-defaulters',
      params: defaulterQuery(this.store.filters(), this.ctx),
      demo: () => [
        [
          'Admission no',
          'Student',
          'Class',
          'Section',
          'Guardian',
          'Guardian phone',
          'Overdue',
          'Oldest due',
          'Days overdue',
          'Invoices',
        ],
        ...this.store
          .items()
          .map((d) => [
            d.admission_no,
            d.full_name,
            d.class_name,
            d.section_name,
            d.guardian_name,
            d.guardian_phone,
            csvMoney(d.overdue_minor),
            d.oldest_due_date,
            d.days_overdue,
            d.invoices,
          ]),
      ],
    });
  }
  private readonly router = inject(Router);
  private readonly api = inject(PaymentsApi);
  private readonly ctx = inject(TenantContext);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly buckets = OVERDUE_BUCKETS;
  protected readonly tone = daysTone;
  protected readonly columns: TableColumn<Defaulter & { actions?: never }>[] = [
    { key: 'full_name', header: 'Student' },
    { key: 'guardian_name', header: 'Fee payer', class: 'hidden md:table-cell' },
    { key: 'oldest_due_date', header: 'Overdue for', class: 'hidden sm:table-cell' },
    { key: 'overdue_minor', header: 'Overdue', align: 'right' },
    { key: 'actions', header: '', align: 'right', class: 'hidden lg:table-cell w-28' },
  ];

  protected filtered(): boolean {
    return !!(this.store.activeCount() || this.store.filters().q);
  }

  protected r(row: unknown): Defaulter {
    return row as Defaulter;
  }

  protected open(d: Defaulter): void {
    void this.router.navigate(['/fees/ledger', d.student_id]);
  }

  protected remind(): void {
    const f = this.store.filters();
    const cls = this.store.classes().find((c) => c.id === f.class_id);
    const sec = this.store.classSections().find((x) => x.id === f.section_id);
    const scopeLabel = cls ? `${cls.name}${sec ? ' · Section ' + sec.name : ''}` : 'all classes';
    this.dialogs
      .open<ReminderResult, RemindersDialogData, RemindersDialog>(RemindersDialog, {
        scope: {
          branch_id: this.ctx.branchId() ?? undefined,
          class_id: f.class_id || undefined,
          section_id: f.section_id || undefined,
          min_days: f.min_days || undefined,
        },
        scopeLabel,
        send: (r) => this.api.sendReminders(r),
      })
      .closed.subscribe((res) => {
        if (res)
          this.toast.success(
            `Reminders sent for ${res.students} ${res.students === 1 ? 'student' : 'students'}`,
          );
      });
  }
}
