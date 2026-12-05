import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  type ComboOption,
  DrawerService,
  type TableColumn,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiEmptyState,
  UiPageHeader,
  UiSelect,
  UiStatCard,
} from '../../../shared/ui';
import { LoanDetailDrawer, type LoanDetailData } from '../components/loan-detail.drawer';
import { LoanDrawer, type LoanDrawerData } from '../components/loan.drawer';
import { LOAN_MANAGE, PayrollNav } from '../components/payroll-nav';
import { PayrollApi } from '../data-access/payroll.api';
import {
  LOAN_KIND_LABEL,
  LOAN_STATUS,
  periodLabel,
  type Loan,
  type LoanStatus,
} from '../data-access/payroll.models';

/** `/payroll/loans` — staff loans and salary advances with what's still to recover. */
@Component({
  selector: 'app-loans-page',
  imports: [
    FormsModule,
    HasPermissionDirective,
    MoneyPipe,
    PayrollNav,
    UiBadge,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiPageHeader,
    UiSelect,
    UiStatCard,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Loans and advances"
      description="Recovered from payslips automatically each time payroll is computed."
      [breadcrumbs]="[{ label: 'Payroll', link: '/payroll' }, { label: 'Loans' }]"
    >
      <button *hasPermission="manage" uiButton icon="plus" (click)="create()">New loan</button>
    </ui-page-header>
    <app-payroll-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load loans" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <div class="mb-4 grid gap-4 sm:grid-cols-3">
        <ui-stat-card label="Recovering" icon="users" [value]="loans() ? summary().active : '—'" />
        <ui-stat-card
          label="Outstanding"
          icon="wallet"
          [value]="loans() ? (summary().outstanding | money) : '—'"
        />
        <ui-stat-card
          label="Due next payroll"
          icon="calendar"
          [value]="loans() ? (summary().monthly | money) : '—'"
        />
      </div>
      <div class="mb-4 flex items-center gap-2">
        <select
          uiSelect
          aria-label="Status"
          class="max-w-52"
          [ngModel]="filter()"
          (ngModelChange)="filter.set($event)"
        >
          <option value="">All loans</option>
          <option value="active">Recovering</option>
          <option value="completed">Repaid</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>
      <ui-card flush>
        <ui-data-table
          [columns]="columns"
          [rows]="shown()"
          [loading]="!loans()"
          clickable
          (rowClick)="open($event)"
        >
          <ng-template uiCell="employee_name" let-row>
            <span class="block font-medium text-fg">{{ row.employee_name }}</span>
            <span class="text-xs text-fg-muted">{{ row.employee_code }}</span>
          </ng-template>
          <ng-template uiCell="kind" let-row>
            <span class="block text-fg">{{ kindLabel[row.kind] }}</span>
            <span class="text-xs text-fg-muted">from {{ label(row.start_period) }}</span>
          </ng-template>
          <ng-template uiCell="principal_minor" let-row>
            <span class="tabular-nums">{{ row.principal_minor | money }}</span>
          </ng-template>
          <ng-template uiCell="installment_minor" let-row>
            <span class="tabular-nums">{{ row.installment_minor | money }}</span>
          </ng-template>
          <ng-template uiCell="outstanding_minor" let-row>
            <span class="font-medium text-fg tabular-nums">{{
              row.outstanding_minor | money
            }}</span>
          </ng-template>
          <ng-template uiCell="status" let-row>
            <ui-badge [tone]="status[row.status].tone">{{ status[row.status].label }}</ui-badge>
          </ng-template>
          <ui-empty-state
            empty
            icon="wallet"
            [title]="filter() ? 'No loans match' : 'No loans yet'"
            description="Record a loan or salary advance and it's deducted from payroll."
          />
        </ui-data-table>
      </ui-card>
    }
  `,
})
export class LoansPage {
  private readonly api = inject(PayrollApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  protected readonly manage = LOAN_MANAGE;
  protected readonly kindLabel: Record<string, string> = LOAN_KIND_LABEL;
  protected readonly status: Record<string, (typeof LOAN_STATUS)[LoanStatus]> = LOAN_STATUS;
  protected readonly label = periodLabel;
  protected readonly loans = signal<Loan[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly filter = signal<'' | LoanStatus>('active');
  protected readonly shown = computed(() =>
    (this.loans() ?? []).filter((l) => !this.filter() || l.status === this.filter()),
  );
  protected readonly summary = computed(() => {
    const active = (this.loans() ?? []).filter((l) => l.status === 'active');
    return {
      active: active.length,
      outstanding: active.reduce((a, l) => a + l.outstanding_minor, 0),
      monthly: active.reduce((a, l) => a + Math.min(l.installment_minor, l.outstanding_minor), 0),
    };
  });

  protected readonly columns: TableColumn<Loan>[] = [
    { key: 'employee_name', header: 'Employee' },
    { key: 'kind', header: 'Type', class: 'hidden sm:table-cell' },
    { key: 'principal_minor', header: 'Amount', align: 'right', class: 'hidden md:table-cell' },
    {
      key: 'installment_minor',
      header: 'Instalment',
      align: 'right',
      class: 'hidden lg:table-cell',
    },
    { key: 'outstanding_minor', header: 'Outstanding', align: 'right' },
    { key: 'status', header: 'Status' },
  ];

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.loans.set(null);
    try {
      this.loans.set(await firstValueFrom(this.api.loans()));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected open(l: Loan): void {
    this.drawer
      .open<boolean, LoanDetailData, LoanDetailDrawer>(LoanDetailDrawer, {
        load: () => this.api.loan(l.id),
        cancel: () => this.api.cancelLoan(l.id),
      })
      .closed.subscribe((changed) => {
        if (changed) void this.load();
      });
  }

  protected async create(): Promise<void> {
    let employees: ComboOption[];
    try {
      const reg = await firstValueFrom(this.api.register({}));
      employees = reg.rows
        .filter((r) => r.has_salary)
        .map((r) => ({ value: r.employee_id, label: r.full_name, hint: r.employee_code }));
    } catch (e) {
      this.toast.error('Couldn’t load staff', toProblem(e).detail);
      return;
    }
    this.drawer
      .open<boolean, LoanDrawerData, LoanDrawer>(LoanDrawer, {
        employees,
        create: (input) => firstValueFrom(this.api.createLoan(input)),
      })
      .closed.subscribe((ok) => {
        if (!ok) return;
        this.toast.success('Loan recorded');
        this.filter.set('active');
        void this.load();
      });
  }
}
