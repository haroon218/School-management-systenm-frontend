import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  formatDate,
  type TableColumn,
  UiBadge,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiEmptyState,
  UiFilterBar,
  UiPageHeader,
  UiStatCard,
  UiSwitch,
} from '../../../shared/ui';
import { PayrollNav } from '../components/payroll-nav';
import { PayrollApi } from '../data-access/payroll.api';
import type { SalaryRegister, SalaryRow } from '../data-access/payroll.models';

/** `/payroll` — the salary register: active staff with the salary in force today. */
@Component({
  selector: 'app-salaries-page',
  imports: [
    MoneyPipe,
    PayrollNav,
    UiBadge,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiFilterBar,
    UiPageHeader,
    UiStatCard,
    UiSwitch,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Salaries"
      description="Monthly salary in force today for active staff. Open a person to revise it."
      [breadcrumbs]="[{ label: 'Payroll' }]"
    />
    <app-payroll-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load salaries" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <div class="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <ui-stat-card
          label="Staff"
          icon="users"
          [loading]="!data()"
          [value]="data()?.totals?.employees ?? 0"
        />
        <ui-stat-card
          label="Without a salary"
          icon="circle-alert"
          [tone]="(data()?.totals?.missing ?? 0) > 0 ? 'warning' : 'success'"
          [loading]="!data()"
          [value]="data()?.totals?.missing ?? 0"
        />
        <ui-stat-card
          label="Monthly gross"
          icon="wallet"
          [loading]="!data()"
          [value]="data()?.totals?.gross_minor ?? 0 | money: { compact: true }"
        />
        <ui-stat-card
          label="Monthly net"
          icon="receipt"
          tone="success"
          [loading]="!data()"
          [value]="data()?.totals?.net_minor ?? 0 | money: { compact: true }"
        />
      </div>

      <ui-filter-bar
        class="mb-4"
        placeholder="Search staff"
        [search]="q()"
        (searchChange)="setQ($event)"
        [activeCount]="missing() ? 1 : 0"
        (clear)="reset()"
      >
        <ui-switch [checked]="missing()" (checkedChange)="setMissing($event)">
          Without a salary only
        </ui-switch>
      </ui-filter-bar>

      <ui-card flush>
        <ui-data-table
          [columns]="columns"
          [rows]="data()?.rows ?? []"
          [loading]="!data()"
          trackBy="employee_id"
          clickable
          (rowClick)="open($event)"
        >
          <ng-template uiCell="full_name" let-row>
            <span class="block text-fg">{{ row.full_name }}</span>
            <span class="text-xs text-fg-muted"
              >{{ row.employee_code
              }}{{ row.designation_name ? ' · ' + row.designation_name : '' }}</span
            >
          </ng-template>
          <ng-template uiCell="structure_name" let-row>
            @if (row.has_salary) {
              <span class="block text-fg">{{ row.structure_name }}</span>
              <span class="text-xs text-fg-muted">since {{ date(row.effective_from) }}</span>
            } @else {
              <ui-badge tone="warning">No salary</ui-badge>
            }
          </ng-template>
          <ng-template uiCell="gross_minor" let-row>
            <span class="tabular-nums">{{ row.has_salary ? (row.gross_minor | money) : '—' }}</span>
          </ng-template>
          <ng-template uiCell="deductions_minor" let-row>
            <span class="tabular-nums">{{
              row.has_salary ? (row.deductions_minor | money) : '—'
            }}</span>
          </ng-template>
          <ng-template uiCell="net_minor" let-row>
            <span class="font-medium text-fg tabular-nums">{{
              row.has_salary ? (row.net_minor | money) : '—'
            }}</span>
          </ng-template>
          <ui-empty-state
            empty
            icon="wallet"
            [title]="filtered() ? 'No matching staff' : 'No active staff'"
            [description]="
              filtered() ? 'Try a different search or filter.' : 'Add staff to give them salaries.'
            "
          />
        </ui-data-table>
      </ui-card>
    }
  `,
})
export class SalariesPage {
  private readonly api = inject(PayrollApi);
  private readonly router = inject(Router);
  protected readonly data = signal<SalaryRegister | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly q = signal('');
  protected readonly missing = signal(false);
  protected readonly filtered = computed(() => !!this.q() || this.missing());

  protected readonly columns: TableColumn<SalaryRow>[] = [
    { key: 'full_name', header: 'Staff member' },
    { key: 'structure_name', header: 'Structure', class: 'hidden md:table-cell' },
    { key: 'gross_minor', header: 'Gross', align: 'right', class: 'hidden sm:table-cell' },
    {
      key: 'deductions_minor',
      header: 'Deductions',
      align: 'right',
      class: 'hidden lg:table-cell',
    },
    { key: 'net_minor', header: 'Net', align: 'right' },
  ];

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.data.set(null);
    try {
      this.data.set(
        await firstValueFrom(this.api.register({ q: this.q(), missing: this.missing() })),
      );
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected date(iso: string | null): string {
    return iso ? formatDate(iso) : '';
  }

  protected setQ(q: string): void {
    this.q.set(q);
    void this.load();
  }

  protected setMissing(v: boolean): void {
    this.missing.set(v);
    void this.load();
  }

  protected reset(): void {
    this.q.set('');
    this.missing.set(false);
    void this.load();
  }

  protected open(row: SalaryRow): void {
    void this.router.navigate(['/payroll/employees', row.employee_id]);
  }
}
