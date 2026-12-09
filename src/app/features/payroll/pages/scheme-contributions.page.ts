import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  type TableColumn,
  ToastService,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiEmptyState,
  UiInput,
  UiPageHeader,
  UiStatCard,
} from '../../../shared/ui';
import { saveBlob } from '../../../shared/utils/download';
import { PayrollApi } from '../data-access/payroll.api';
import {
  type ContributionReport,
  periodLabel,
  SCHEME_CATEGORY_LABEL,
} from '../data-access/payroll.models';

type Row = ContributionReport['rows'][number];

function monthOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** `/payroll/schemes/:id/contributions` — what each employee and the school paid in, month by month. */
@Component({
  selector: 'app-scheme-contributions-page',
  imports: [
    FormsModule,
    MoneyPipe,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiInput,
    UiPageHeader,
    UiStatCard,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      [title]="report()?.scheme?.name ?? 'Contributions'"
      [description]="
        report()
          ? category[report()!.scheme.category] + ' contributions on approved payroll'
          : 'Contributions on approved payroll'
      "
      [breadcrumbs]="[
        { label: 'Payroll', link: '/payroll' },
        { label: 'Schemes', link: '/payroll/schemes' },
        { label: 'Contributions' },
      ]"
    >
      <button
        uiButton
        variant="outline"
        icon="download"
        [disabled]="!report()?.rows?.length"
        [loading]="downloading()"
        (click)="csv()"
      >
        Download CSV
      </button>
    </ui-page-header>

    <div class="mb-4 flex flex-wrap items-end gap-3">
      <label class="flex flex-col gap-1.5 text-xs font-medium text-fg" for="sc-from">
        From
        <input
          uiInput
          id="sc-from"
          type="month"
          class="w-44"
          [ngModel]="from()"
          (ngModelChange)="from.set($event)"
        />
      </label>
      <label class="flex flex-col gap-1.5 text-xs font-medium text-fg" for="sc-to">
        To
        <input
          uiInput
          id="sc-to"
          type="month"
          class="w-44"
          [ngModel]="to()"
          (ngModelChange)="to.set($event)"
        />
      </label>
      <button uiButton variant="outline" (click)="load()">Show</button>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the report" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <div class="mb-4 grid gap-4 sm:grid-cols-3">
        <ui-stat-card label="Staff" icon="users" [value]="report() ? report()!.employees : '—'" />
        <ui-stat-card
          label="Staff share"
          icon="wallet"
          [value]="report() ? (report()!.employee_minor | money) : '—'"
        />
        <ui-stat-card
          label="School share"
          icon="landmark"
          [value]="report() ? (report()!.employer_minor | money) : '—'"
        />
      </div>
      <ui-card flush>
        <ui-data-table [columns]="columns" [rows]="report()?.rows ?? []" [loading]="!report()">
          <ng-template uiCell="period" let-row>
            <span class="text-sm">{{ label(r(row).period) }}</span>
          </ng-template>
          <ng-template uiCell="employee_name" let-row>
            <span class="block font-medium text-fg">{{ r(row).employee_name }}</span>
            <span class="text-xs text-fg-muted">
              {{ r(row).employee_code
              }}{{ r(row).member_number ? ' · No. ' + r(row).member_number : '' }}
            </span>
          </ng-template>
          <ng-template uiCell="base_minor" let-row>
            <span class="tabular-nums">{{ r(row).base_minor | money }}</span>
          </ng-template>
          <ng-template uiCell="employee_minor" let-row>
            <span class="tabular-nums">{{ r(row).employee_minor | money }}</span>
          </ng-template>
          <ng-template uiCell="employer_minor" let-row>
            <span class="tabular-nums">{{ r(row).employer_minor | money }}</span>
          </ng-template>
          <ui-empty-state
            empty
            icon="file-text"
            title="No contributions in these months"
            description="Contributions appear once a payroll run is approved."
          />
        </ui-data-table>
      </ui-card>
    }
  `,
})
export class SchemeContributionsPage {
  readonly id = input.required<string>();
  private readonly api = inject(PayrollApi);
  private readonly toast = inject(ToastService);
  protected readonly category = SCHEME_CATEGORY_LABEL;
  protected readonly label = periodLabel;
  protected readonly from = signal(monthOf(new Date(new Date().getFullYear(), 0, 1)));
  protected readonly to = signal(monthOf(new Date()));
  protected readonly report = signal<ContributionReport | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly downloading = signal(false);
  private readonly range = computed(() => [this.from(), this.to()] as const);

  protected readonly columns: TableColumn<Row>[] = [
    { key: 'period', header: 'Month' },
    { key: 'employee_name', header: 'Employee' },
    { key: 'base_minor', header: 'On', align: 'right', class: 'hidden md:table-cell' },
    { key: 'employee_minor', header: 'Staff', align: 'right' },
    { key: 'employer_minor', header: 'School', align: 'right', class: 'hidden sm:table-cell' },
  ];

  constructor() {
    queueMicrotask(() => void this.load());
  }

  protected r(row: unknown): Row {
    return row as Row;
  }

  async load(): Promise<void> {
    const [from, to] = this.range();
    this.error.set(null);
    this.report.set(null);
    try {
      this.report.set(await firstValueFrom(this.api.contributions(this.id(), from, to)));
    } catch (e) {
      const p = toProblem(e);
      this.error.set(p.errors?.[0]?.message ?? p.detail ?? 'Something went wrong.');
    }
  }

  protected async csv(): Promise<void> {
    const [from, to] = this.range();
    this.downloading.set(true);
    try {
      const blob = await firstValueFrom(this.api.contributionsCsv(this.id(), from, to));
      saveBlob(blob, `${this.report()?.scheme.code ?? 'scheme'}-${from}-to-${to}.csv`);
    } catch (e) {
      this.toast.error('Couldn’t download', toProblem(e).detail);
    } finally {
      this.downloading.set(false);
    }
  }
}
