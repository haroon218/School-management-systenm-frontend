import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  DrawerService,
  formatDate,
  type TableColumn,
  UiBadge,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiEmptyState,
  UiPageHeader,
} from '../../../shared/ui';
import { PayrollNav } from '../components/payroll-nav';
import { PayslipDrawer, type PayslipDrawerData } from '../components/payslip.drawer';
import { PayrollApi } from '../data-access/payroll.api';
import {
  periodLabel,
  RUN_STATUS,
  type MyPayslip,
  type RunStatus,
} from '../data-access/payroll.models';

/** `/payroll/my` — your own payslips, newest first. */
@Component({
  selector: 'app-my-payslips-page',
  imports: [
    MoneyPipe,
    PayrollNav,
    UiBadge,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiPageHeader,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="My payslips"
      description="Your monthly payslips once payroll is approved. Open one to download it."
      [breadcrumbs]="[{ label: 'Payroll', link: '/payroll' }, { label: 'My payslips' }]"
    />
    <app-payroll-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load your payslips" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <ui-data-table
          [columns]="columns"
          [rows]="items() ?? []"
          [loading]="!items()"
          clickable
          (rowClick)="open($event)"
        >
          <ng-template uiCell="period" let-row>
            <span class="block font-medium text-fg">{{ label(row.period) }}</span>
            <span class="text-xs text-fg-muted">{{ row.branch_name }}</span>
          </ng-template>
          <ng-template uiCell="run_status" let-row>
            @if (row.paid_on) {
              <ui-badge tone="success">Paid {{ date(row.paid_on) }}</ui-badge>
            } @else {
              <ui-badge [tone]="status[row.run_status].tone">{{
                status[row.run_status].label
              }}</ui-badge>
            }
          </ng-template>
          <ng-template uiCell="gross_minor" let-row>
            <span class="tabular-nums">{{ row.gross_minor | money }}</span>
          </ng-template>
          <ng-template uiCell="net_minor" let-row>
            <span class="font-medium text-fg tabular-nums">{{ row.net_minor | money }}</span>
          </ng-template>
          <ui-empty-state
            empty
            icon="receipt"
            title="No payslips yet"
            description="They appear here once the month's payroll is approved."
          />
        </ui-data-table>
      </ui-card>
    }
  `,
})
export class MyPayslipsPage {
  private readonly api = inject(PayrollApi);
  private readonly drawer = inject(DrawerService);
  protected readonly status: Record<string, (typeof RUN_STATUS)[RunStatus]> = RUN_STATUS;
  protected readonly label = periodLabel;
  protected readonly items = signal<MyPayslip[] | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly columns: TableColumn<MyPayslip>[] = [
    { key: 'period', header: 'Month' },
    { key: 'run_status', header: 'Status' },
    { key: 'gross_minor', header: 'Gross', align: 'right', class: 'hidden sm:table-cell' },
    { key: 'net_minor', header: 'Net pay', align: 'right' },
  ];

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.items.set(null);
    try {
      this.items.set(await firstValueFrom(this.api.myPayslips()));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected date(iso: string): string {
    return formatDate(iso);
  }

  protected open(row: MyPayslip): void {
    this.drawer.open<void, PayslipDrawerData, PayslipDrawer>(PayslipDrawer, {
      title: 'Payslip',
      load: () => this.api.myPayslip(row.id),
      pdf: () => this.api.pdf({ mine: row.id }),
    });
  }
}
