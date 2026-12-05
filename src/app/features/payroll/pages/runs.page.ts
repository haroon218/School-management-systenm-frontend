import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  DrawerService,
  formatDate,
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
} from '../../../shared/ui';
import { PayrollNav, RUN_MANAGE } from '../components/payroll-nav';
import { RunDrawer, type RunDrawerData } from '../components/run.drawer';
import { PayrollApi } from '../data-access/payroll.api';
import {
  periodLabel,
  RUN_STATUS,
  type RunStatus,
  type PayrollRun,
  type PayrollRunSummary,
} from '../data-access/payroll.models';

/** `/payroll/runs` — monthly payroll runs per branch. */
@Component({
  selector: 'app-runs-page',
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
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Payroll runs"
      description="One run per branch and month: compute, approve, pay, lock."
      [breadcrumbs]="[{ label: 'Payroll', link: '/payroll' }, { label: 'Runs' }]"
    >
      <button *hasPermission="manage" uiButton icon="plus" (click)="create()">New run</button>
    </ui-page-header>
    <app-payroll-nav />

    <div class="mb-4 flex items-center gap-2">
      <select
        uiSelect
        aria-label="Year"
        class="max-w-32"
        [ngModel]="year()"
        (ngModelChange)="setYear(+$event)"
      >
        @for (y of years; track y) {
          <option [value]="y">{{ y }}</option>
        }
      </select>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load payroll runs" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <ui-data-table
          [columns]="columns"
          [rows]="runs() ?? []"
          [loading]="!runs()"
          clickable
          (rowClick)="open($event)"
        >
          <ng-template uiCell="period" let-row>
            <span class="block font-medium text-fg">{{ label(row.period) }}</span>
            <span class="text-xs text-fg-muted">{{ row.branch_name }}</span>
          </ng-template>
          <ng-template uiCell="status" let-row>
            <ui-badge [tone]="status[row.status].tone">{{ status[row.status].label }}</ui-badge>
          </ng-template>
          <ng-template uiCell="employees" let-row>
            {{ row.employees }}
            @if (row.skipped_count) {
              <span class="ml-1 text-xs text-warning">+{{ row.skipped_count }} skipped</span>
            }
          </ng-template>
          <ng-template uiCell="gross_minor" let-row>
            <span class="tabular-nums">{{ row.gross_minor | money }}</span>
          </ng-template>
          <ng-template uiCell="net_minor" let-row>
            <span class="font-medium text-fg tabular-nums">{{ row.net_minor | money }}</span>
          </ng-template>
          <ng-template uiCell="paid_on" let-row>
            {{ row.paid_on ? date(row.paid_on) : '—' }}
          </ng-template>
          <ui-empty-state
            empty
            icon="wallet"
            [title]="'No runs in ' + year()"
            description="Start a run to compute the month's payslips."
          />
        </ui-data-table>
      </ui-card>
    }
  `,
})
export class RunsPage {
  private readonly api = inject(PayrollApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly manage = RUN_MANAGE;
  protected readonly status: Record<string, (typeof RUN_STATUS)[RunStatus]> = RUN_STATUS;
  protected readonly label = periodLabel;
  private readonly thisYear = new Date().getFullYear();
  protected readonly years = [this.thisYear, this.thisYear - 1, this.thisYear - 2];
  protected readonly year = signal(this.thisYear);
  protected readonly runs = signal<PayrollRunSummary[] | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly columns: TableColumn<PayrollRunSummary>[] = [
    { key: 'period', header: 'Month' },
    { key: 'status', header: 'Status' },
    { key: 'employees', header: 'Staff', class: 'hidden sm:table-cell' },
    { key: 'gross_minor', header: 'Gross', align: 'right', class: 'hidden md:table-cell' },
    { key: 'net_minor', header: 'Net', align: 'right' },
    { key: 'paid_on', header: 'Paid on', class: 'hidden lg:table-cell' },
  ];

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.runs.set(null);
    try {
      this.runs.set(await firstValueFrom(this.api.runs(this.year())));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected date(iso: string): string {
    return formatDate(iso);
  }

  protected setYear(y: number): void {
    this.year.set(y);
    void this.load();
  }

  protected open(r: PayrollRunSummary): void {
    void this.router.navigate(['/payroll/runs', r.id]);
  }

  protected create(): void {
    let created: PayrollRun | null = null;
    this.drawer
      .open<boolean, RunDrawerData, RunDrawer>(RunDrawer, {
        create: async (branchId, period, note) => {
          created = await firstValueFrom(this.api.createRun(branchId, period, note));
        },
      })
      .closed.subscribe((ok) => {
        if (!ok || !created) return;
        this.toast.success('Payroll computed');
        void this.router.navigate(['/payroll/runs', (created as PayrollRun).id]);
      });
  }
}
