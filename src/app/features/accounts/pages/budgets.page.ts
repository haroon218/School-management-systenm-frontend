import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  DrawerService,
  ToastService,
  UiButton,
  UiCard,
  UiEmptyState,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
} from '../../../shared/ui';
import { AccountsNav, SETUP } from '../components/accounts-nav';
import { BudgetDrawer, type BudgetDrawerData } from '../components/budget.drawer';
import { AccountsApi } from '../data-access/accounts.api';
import type { FiscalYear } from '../data-access/accounts.models';
import {
  budgetAccountOptions,
  type Budget,
  type BudgetDetail,
} from '../data-access/reports.models';

/** `/accounts/budgets` — budgets per fiscal year. */
@Component({
  selector: 'app-budgets-page',
  imports: [
    AccountsNav,
    FormsModule,
    HasPermissionDirective,
    MoneyPipe,
    RouterLink,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Budgets"
      description="Plan income and spending for the year, then track actuals against it."
      [breadcrumbs]="[{ label: 'Accounts', link: '/accounts' }, { label: 'Budgets' }]"
    >
      <button *hasPermission="setupPerm" uiButton icon="plus" (click)="create()">New budget</button>
    </ui-page-header>
    <app-accounts-nav />

    <div class="mb-4">
      <select
        uiSelect
        class="sm:w-48!"
        aria-label="Fiscal year"
        [ngModel]="year()"
        (ngModelChange)="year.set($event); load()"
      >
        <option value="">All years</option>
        @for (y of years(); track y.id) {
          <option [value]="y.id">{{ y.name }}</option>
        }
      </select>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load budgets" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (loading()) {
      <ui-card
        ><div class="flex flex-col gap-2">
          @for (i of [1, 2, 3]; track i) {
            <ui-skeleton class="h-10" />
          }</div
      ></ui-card>
    } @else if (!items().length) {
      <ui-card>
        <ui-empty-state
          icon="chart"
          title="No budgets yet"
          description="Create a budget to compare what's spent and earned with the plan."
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <ul class="divide-y divide-border">
          @for (b of items(); track b.id) {
            <li>
              <a
                class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-surface-2"
                [routerLink]="['/accounts/budgets', b.id]"
                [attr.data-testid]="'budget-' + b.name"
              >
                <div class="min-w-0">
                  <p class="font-medium text-fg">{{ b.name }}</p>
                  <p class="text-xs text-fg-muted">
                    {{ b.fiscal_year_name }} · {{ b.branch_name ?? 'Whole school' }} ·
                    {{ b.line_count }} {{ b.line_count === 1 ? 'account' : 'accounts' }}
                  </p>
                </div>
                <span class="font-medium text-fg tabular-nums">{{ b.total_minor | money }}</span>
              </a>
            </li>
          }
        </ul>
      </ui-card>
    }
  `,
})
export class BudgetsPage {
  private readonly api = inject(AccountsApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly ctx = inject(TenantContext);
  protected readonly setupPerm = SETUP;
  protected readonly year = signal('');
  protected readonly years = signal<FiscalYear[]>([]);
  protected readonly items = signal<Budget[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  constructor() {
    void this.load();
    firstValueFrom(this.api.fiscalYears()).then(
      (ys) => this.years.set(ys),
      () => undefined,
    );
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.loading.set(true);
    this.error.set(null);
    try {
      const rows = await firstValueFrom(
        this.api.budgets({ fiscal_year_id: this.year() || undefined }),
      );
      if (mine === this.seq) this.items.set(rows);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    } finally {
      if (mine === this.seq) this.loading.set(false);
    }
  }

  protected async create(): Promise<void> {
    let accounts;
    let years: FiscalYear[];
    try {
      [accounts, years] = await Promise.all([
        firstValueFrom(this.api.chart()),
        firstValueFrom(this.api.fiscalYears()),
      ]);
    } catch (e) {
      this.toast.error('Couldn’t load accounts', toProblem(e).detail);
      return;
    }
    const open = years.filter((y) => y.status === 'open');
    this.drawer
      .open<BudgetDetail, BudgetDrawerData, BudgetDrawer>(
        BudgetDrawer,
        {
          accounts: budgetAccountOptions(accounts),
          years: open.map((y) => ({ id: y.id, name: y.name })),
          yearId: this.year() || (open.find((y) => y.is_current)?.id ?? null),
          branches: this.ctx.branches().map((b) => ({ id: b.id, name: b.name })),
          save: (input) => firstValueFrom(this.api.saveBudget(null, input)),
        },
        '36rem',
      )
      .closed.subscribe((b) => {
        if (!b) return;
        this.toast.success('Budget created');
        void this.load();
      });
  }
}
