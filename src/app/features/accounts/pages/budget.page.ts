import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  DialogService,
  DrawerService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiDatePicker,
  UiEmptyState,
  UiPageHeader,
  UiSkeleton,
} from '../../../shared/ui';
import { AccountsNav, SETUP } from '../components/accounts-nav';
import { BudgetDrawer, type BudgetDrawerData } from '../components/budget.drawer';
import { AccountsApi } from '../data-access/accounts.api';
import {
  REPORT_ERRORS,
  budgetAccountOptions,
  varianceTone,
  type BudgetDetail,
  type BudgetVariance,
  type VarianceRow,
  type VarianceTotals,
} from '../data-access/reports.models';

/** `/accounts/budgets/:id` — budget against actuals to date. */
@Component({
  selector: 'app-budget-page',
  imports: [
    AccountsNav,
    DatePipe,
    DecimalPipe,
    FormsModule,
    HasPermissionDirective,
    MoneyPipe,
    UiBadge,
    UiButton,
    UiCard,
    UiDatePicker,
    UiEmptyState,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      [title]="v()?.budget?.name ?? 'Budget'"
      [description]="
        v()
          ? v()!.budget.fiscal_year_name + ' · ' + (v()!.budget.branch_name ?? 'Whole school')
          : ''
      "
      [breadcrumbs]="[
        { label: 'Accounts', link: '/accounts' },
        { label: 'Budgets', link: '/accounts/budgets' },
        { label: v()?.budget?.name ?? 'Budget' },
      ]"
    >
      @if (v()) {
        <ng-container *hasPermission="setupPerm">
          <button
            uiButton
            variant="outline"
            icon="trash"
            [loading]="busy() === 'delete'"
            (click)="remove()"
          >
            Delete
          </button>
          <button uiButton icon="pencil" [loading]="busy() === 'edit'" (click)="edit()">
            Edit
          </button>
        </ng-container>
      }
    </ui-page-header>
    <app-accounts-nav />

    <div class="mb-4 flex flex-wrap items-center gap-2">
      <div class="w-36">
        <label class="sr-only" for="bv-to">Actuals to</label>
        <ui-date-picker
          id="bv-to"
          placeholder="Actuals to"
          [ngModel]="to()"
          (ngModelChange)="to.set($event); load()"
        />
      </div>
      @if (v(); as x) {
        <p class="text-sm text-fg-muted">
          {{ x.from | date: 'd MMM y' }} – {{ x.to | date: 'd MMM y' }} · day
          {{ x.days_elapsed }} of {{ x.days_in_year }}
        </p>
      }
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the budget" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!v()) {
      <ui-card
        ><div class="flex flex-col gap-2">
          <ui-skeleton class="h-8" /><ui-skeleton class="h-48" /></div
      ></ui-card>
    } @else if (!v()!.rows.length) {
      <ui-card>
        <ui-empty-state
          icon="chart"
          title="No accounts in this budget"
          description="Edit the budget to add income and expense amounts."
        />
      </ui-card>
    } @else {
      @let x = v()!;
      <div class="mb-4 grid gap-4 sm:grid-cols-2">
        @for (s of summary(); track s.label) {
          <ui-card [attr.data-testid]="'summary-' + s.key">
            <p class="text-sm text-fg-muted">{{ s.label }}</p>
            <p class="mt-1 text-2xl font-semibold tracking-tight text-fg tabular-nums">
              {{ s.t.actual_minor | money }}
            </p>
            <p class="mt-1 text-sm text-fg-muted">
              of {{ s.t.budget_to_date_minor | money }} planned to date ·
              {{ s.t.budget_minor | money }} for the year
            </p>
            <ui-badge class="mt-3" [tone]="tone(s.t.variance_minor)">
              {{ s.t.variance_minor >= 0 ? 'Favourable' : 'Adverse' }}
              {{ abs(s.t.variance_minor) | money }}
            </ui-badge>
          </ui-card>
        }
      </div>
      <ui-card flush>
        <div class="overflow-x-auto">
          <table class="w-full text-sm" aria-label="Budget variance">
            <thead class="border-b border-border text-xs text-fg-muted">
              <tr>
                <th scope="col" class="px-4 py-2 text-left font-medium">Account</th>
                <th scope="col" class="hidden px-4 py-2 text-right font-medium md:table-cell">
                  Annual
                </th>
                <th scope="col" class="px-4 py-2 text-right font-medium">Planned to date</th>
                <th scope="col" class="px-4 py-2 text-right font-medium">Actual</th>
                <th scope="col" class="px-4 py-2 text-right font-medium">Variance</th>
                <th scope="col" class="hidden px-4 py-2 text-left font-medium sm:table-cell">
                  Used of year
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (r of x.rows; track r.account_id) {
                <tr [attr.data-code]="r.code">
                  <td class="px-4 py-2">
                    <span class="text-fg-muted tabular-nums">{{ r.code }}</span> · {{ r.name }}
                    <span class="text-xs text-fg-muted">
                      · {{ r.type === 'income' ? 'Income' : 'Expense' }}</span
                    >
                  </td>
                  <td class="hidden px-4 py-2 text-right tabular-nums md:table-cell">
                    {{ r.amount_minor | money }}
                  </td>
                  <td class="px-4 py-2 text-right tabular-nums">
                    {{ r.budget_to_date_minor | money }}
                  </td>
                  <td class="px-4 py-2 text-right tabular-nums">{{ r.actual_minor | money }}</td>
                  <td
                    class="px-4 py-2 text-right tabular-nums"
                    [class]="r.variance_minor < 0 ? 'text-danger' : 'text-fg'"
                  >
                    {{ r.variance_minor | money }}
                  </td>
                  <td class="hidden px-4 py-2 sm:table-cell">
                    <div class="flex items-center gap-2">
                      <div
                        class="h-1.5 w-20 overflow-hidden rounded-full bg-surface-3"
                        role="meter"
                        aria-valuemin="0"
                        aria-valuemax="100"
                        [attr.aria-valuenow]="r.used_pct"
                        [attr.aria-label]="r.name + ' used'"
                      >
                        <div
                          class="h-full rounded-full"
                          [class]="overBudget(r) ? 'bg-danger' : 'bg-primary-600'"
                          [style.width.%]="r.used_pct > 100 ? 100 : r.used_pct"
                        ></div>
                      </div>
                      <span class="text-xs text-fg-muted tabular-nums"
                        >{{ r.used_pct | number: '1.0-0' }}%</span
                      >
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <p class="border-t border-border px-4 py-2 text-xs text-fg-muted">
          Annual amounts are spread evenly over the year. A positive variance is favourable: income
          ahead of plan or spending under it.
        </p>
      </ui-card>
    }
  `,
})
export class BudgetPage {
  readonly id = input.required<string>();
  private readonly api = inject(AccountsApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly ctx = inject(TenantContext);
  protected readonly setupPerm = SETUP;
  protected readonly tone = varianceTone;
  protected readonly abs = Math.abs;
  protected readonly to = signal<string | null>(null);
  protected readonly v = signal<BudgetVariance | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal<string | null>(null);
  protected readonly summary = computed(() => {
    const x = this.v();
    if (!x) return [];
    const out: { key: string; label: string; t: VarianceTotals }[] = [];
    if (x.rows.some((r) => r.type === 'income'))
      out.push({ key: 'income', label: 'Income', t: x.income });
    if (x.rows.some((r) => r.type === 'expense'))
      out.push({ key: 'expenses', label: 'Expenses', t: x.expenses });
    return out;
  });
  private seq = 0;

  constructor() {
    effect(() => {
      this.id();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.v.set(null);
    try {
      const r = await firstValueFrom(this.api.budgetVariance(this.id(), this.to() ?? undefined));
      if (mine === this.seq) this.v.set(r);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  /** Spending already past the whole year's amount. */
  protected overBudget(r: VarianceRow): boolean {
    return r.type === 'expense' && r.used_pct > 100;
  }

  protected async edit(): Promise<void> {
    this.busy.set('edit');
    let budget: BudgetDetail;
    let accounts;
    let years;
    try {
      [budget, accounts, years] = await Promise.all([
        firstValueFrom(this.api.budget(this.id())),
        firstValueFrom(this.api.chart()),
        firstValueFrom(this.api.fiscalYears()),
      ]);
    } catch (e) {
      this.toast.error('Couldn’t open the budget', toProblem(e).detail);
      return;
    } finally {
      this.busy.set(null);
    }
    this.drawer
      .open<BudgetDetail, BudgetDrawerData, BudgetDrawer>(
        BudgetDrawer,
        {
          accounts: budgetAccountOptions(
            accounts,
            budget.lines.map((l) => l.account_id),
          ),
          years: years
            .filter((y) => y.status === 'open' || y.id === budget.fiscal_year_id)
            .map((y) => ({ id: y.id, name: y.name })),
          yearId: budget.fiscal_year_id,
          branches: this.ctx.branches().map((b) => ({ id: b.id, name: b.name })),
          budget,
          save: (input) => firstValueFrom(this.api.saveBudget(budget.id, input)),
        },
        '36rem',
      )
      .closed.subscribe((b) => {
        if (!b) return;
        this.toast.success('Budget updated');
        void this.load();
      });
  }

  protected async remove(): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: 'Delete this budget?',
      message: 'Its amounts are removed. Posted entries are not affected.',
      confirmText: 'Delete budget',
      tone: 'danger',
    });
    if (!ok) return;
    this.busy.set('delete');
    try {
      await firstValueFrom(this.api.deleteBudget(this.id()));
      this.toast.success('Budget deleted');
      void this.router.navigateByUrl('/accounts/budgets');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t delete the budget', REPORT_ERRORS[p.code] ?? p.detail);
    } finally {
      this.busy.set(null);
    }
  }
}
