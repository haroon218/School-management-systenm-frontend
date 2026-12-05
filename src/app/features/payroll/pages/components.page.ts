import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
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
} from '../../../shared/ui';
import { ComponentDrawer, type ComponentDrawerData } from '../components/component.drawer';
import { PayrollNav, SETUP } from '../components/payroll-nav';
import { PayrollApi } from '../data-access/payroll.api';
import { percentLabel, type SalaryComponent } from '../data-access/payroll.models';

/** `/payroll/components` — earnings and deductions that make up a salary. */
@Component({
  selector: 'app-payroll-components-page',
  imports: [
    HasPermissionDirective,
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
      title="Salary components"
      description="Earnings and deductions. Percentages are worked out from basic salary."
      [breadcrumbs]="[{ label: 'Payroll', link: '/payroll' }, { label: 'Components' }]"
    >
      <button *hasPermission="setup" uiButton icon="plus" (click)="edit(null)">
        Add component
      </button>
    </ui-page-header>
    <app-payroll-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load components" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <ui-data-table [columns]="columns" [rows]="items() ?? []" [loading]="!items()">
          <ng-template uiCell="name" let-row>
            <span class="text-fg">{{ row.name }}</span>
            <span class="ml-2 text-xs text-fg-muted">{{ row.code }}</span>
          </ng-template>
          <ng-template uiCell="kind" let-row>
            <ui-badge [tone]="row.kind === 'earning' ? 'success' : 'warning'">{{
              row.kind === 'earning' ? 'Earning' : 'Deduction'
            }}</ui-badge>
          </ng-template>
          <ng-template uiCell="calc" let-row>
            {{
              row.calc === 'fixed' ? 'Fixed amount' : percentLabel(row.rate_bp ?? 0) + ' of basic'
            }}
          </ng-template>
          <ng-template uiCell="is_active" let-row>
            <span class="flex flex-wrap gap-1">
              @if (row.is_basic) {
                <ui-badge tone="primary">Basic</ui-badge>
              }
              @if (row.is_taxable) {
                <ui-badge tone="neutral">Taxable</ui-badge>
              }
              @if (!row.is_active) {
                <ui-badge tone="warning">Inactive</ui-badge>
              }
            </span>
          </ng-template>
          <ng-template uiCell="id" let-row>
            <button
              *hasPermission="setup"
              uiButton
              variant="ghost"
              size="sm"
              icon="pencil"
              [attr.aria-label]="'Edit ' + row.name"
              (click)="edit(row)"
            >
              Edit
            </button>
          </ng-template>
          <ui-empty-state
            empty
            icon="wallet"
            title="No components"
            description="Add the earnings and deductions your salaries use."
          />
        </ui-data-table>
      </ui-card>
    }
  `,
})
export class ComponentsPage {
  private readonly api = inject(PayrollApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  protected readonly setup = SETUP;
  protected readonly percentLabel = percentLabel;
  protected readonly items = signal<SalaryComponent[] | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly columns: TableColumn<SalaryComponent>[] = [
    { key: 'name', header: 'Component' },
    { key: 'kind', header: 'Type' },
    { key: 'calc', header: 'Calculation', class: 'hidden sm:table-cell' },
    { key: 'is_active', header: '', class: 'hidden md:table-cell' },
    { key: 'id', header: '', align: 'right' },
  ];

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.items.set(null);
    try {
      this.items.set(await firstValueFrom(this.api.components()));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected edit(c: SalaryComponent | null): void {
    const list = this.items() ?? [];
    this.drawer
      .open<boolean, ComponentDrawerData, ComponentDrawer>(ComponentDrawer, {
        component: c,
        nextSort: Math.max(0, ...list.map((x) => x.sort)) + 1,
        save: async (input) => {
          const saved = await firstValueFrom(this.api.saveComponent(c?.id ?? null, input));
          this.items.update((l) =>
            [...(l ?? []).filter((x) => x.id !== saved.id), saved].sort((a, b) => a.sort - b.sort),
          );
        },
      })
      .closed.subscribe(
        (ok) => ok && this.toast.success(c ? 'Component saved' : 'Component added'),
      );
  }
}
