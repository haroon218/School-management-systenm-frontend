import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  type TableColumn,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiEmptyState,
  UiPageHeader,
} from '../../../shared/ui';
import { PayrollApi } from '../data-access/payroll.api';
import { incrementRuleLabel, type Increment } from '../data-access/payroll.models';
import { SALARY_MANAGE } from '../data-access/payroll.perms';

/** `/payroll/increments` — bulk increments applied so far (P4). */
@Component({
  selector: 'app-increments-page',
  imports: [
    HasPermissionDirective,
    MoneyPipe,
    RouterLink,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiPageHeader,
  ],
  providers: [MoneyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Increments"
      description="Raise salaries for many staff at once. Dates in months already paid bring arrears on the next run."
      [breadcrumbs]="[{ label: 'Payroll', link: '/payroll' }, { label: 'Increments' }]"
    >
      <a *hasPermission="manage" uiButton icon="plus" routerLink="/payroll/increments/new">
        New increment
      </a>
    </ui-page-header>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load increments" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <ui-data-table [columns]="columns" [rows]="list() ?? []" [loading]="!list()">
          <ng-template uiCell="label" let-row>
            <span class="block font-medium text-fg">{{ i(row).label }}</span>
            <span class="text-xs text-fg-muted">{{ rule(i(row)) }}</span>
          </ng-template>
          <ng-template uiCell="effective_from" let-row>
            <span class="text-sm">{{ date(i(row).effective_from) }}</span>
          </ng-template>
          <ng-template uiCell="employees" let-row>
            <span class="text-sm">{{ i(row).employees }}</span>
            @if (i(row).live < i(row).employees) {
              <span class="block text-xs text-fg-muted">{{ i(row).live }} still on record</span>
            }
          </ng-template>
          <ng-template uiCell="gross_after_minor" let-row>
            <span class="tabular-nums"
              >+{{ i(row).gross_after_minor - i(row).gross_before_minor | money }}</span
            >
          </ng-template>
          <ng-template uiCell="created_at" let-row>
            <span class="block text-sm">{{ date(i(row).created_at.slice(0, 10)) }}</span>
            <span class="text-xs text-fg-muted">{{ i(row).created_by_name }}</span>
          </ng-template>
          <ui-empty-state
            empty
            icon="trending-up"
            title="No increments yet"
            description="Apply a percentage or fixed raise by department, designation or grade."
          />
        </ui-data-table>
      </ui-card>
    }
  `,
})
export class IncrementsPage {
  private readonly api = inject(PayrollApi);
  private readonly moneyPipe = inject(MoneyPipe);
  protected readonly manage = SALARY_MANAGE;
  protected readonly list = signal<Increment[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly columns: TableColumn<Increment>[] = [
    { key: 'label', header: 'Increment' },
    { key: 'effective_from', header: 'From', class: 'hidden sm:table-cell' },
    { key: 'employees', header: 'Staff' },
    { key: 'gross_after_minor', header: 'Monthly cost', align: 'right' },
    { key: 'created_at', header: 'Applied', class: 'hidden md:table-cell' },
  ];

  constructor() {
    void this.load();
  }

  protected i(row: unknown): Increment {
    return row as Increment;
  }

  protected rule(x: Increment): string {
    return incrementRuleLabel(x, (m) => this.moneyPipe.transform(m));
  }

  protected date(iso: string): string {
    return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.list.set(null);
    try {
      this.list.set(await firstValueFrom(this.api.increments()));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }
}
