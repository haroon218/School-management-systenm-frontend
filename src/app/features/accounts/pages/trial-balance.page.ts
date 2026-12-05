import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  UiBadge,
  UiButton,
  UiCard,
  UiDatePicker,
  UiEmptyState,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
} from '../../../shared/ui';
import { AccountsNav } from '../components/accounts-nav';
import { AccountsApi } from '../data-access/accounts.api';
import { type TrialBalance } from '../data-access/accounts.models';

/** `/accounts/trial-balance` — every posting account's movement and closing balance; debits must equal credits. */
@Component({
  selector: 'app-trial-balance-page',
  imports: [
    AccountsNav,
    DatePipe,
    FormsModule,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiDatePicker,
    UiEmptyState,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Trial balance"
      description="Movement in the period and closing balances. Defaults to this fiscal year to date."
      [breadcrumbs]="[{ label: 'Accounts', link: '/accounts' }, { label: 'Trial balance' }]"
    />
    <app-accounts-nav />

    <div class="mb-4 flex flex-wrap items-center gap-2">
      <select
        uiSelect
        aria-label="Branch"
        class="max-w-48"
        [ngModel]="branch()"
        (ngModelChange)="branch.set($event); load()"
      >
        <option value="">All branches</option>
        @for (b of ctx.branches(); track b.id) {
          <option [value]="b.id">{{ b.name }}</option>
        }
      </select>
      <div class="w-36">
        <label class="sr-only" for="tb-from">From</label>
        <ui-date-picker
          id="tb-from"
          placeholder="From"
          [ngModel]="from()"
          (ngModelChange)="from.set($event); load()"
        />
      </div>
      <div class="w-36">
        <label class="sr-only" for="tb-to">To</label>
        <ui-date-picker
          id="tb-to"
          placeholder="To"
          [ngModel]="to()"
          (ngModelChange)="to.set($event); load()"
        />
      </div>
      @if (tb(); as t) {
        <ui-badge class="ml-auto" [tone]="t.balanced ? 'success' : 'danger'" data-testid="balanced">
          {{ t.balanced ? 'Balanced' : 'Out of balance' }}
        </ui-badge>
      }
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load the trial balance"
          [description]="err"
        >
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!tb()) {
      <ui-card
        ><div class="flex flex-col gap-2">
          <ui-skeleton class="h-8" /><ui-skeleton class="h-48" /></div
      ></ui-card>
    } @else if (!tb()!.rows.length) {
      <ui-card>
        <ui-empty-state
          icon="scale"
          title="Nothing posted yet"
          description="Balances appear once vouchers are posted in this period."
        />
      </ui-card>
    } @else {
      @let t = tb()!;
      <ui-card flush>
        <div class="border-b border-border px-4 py-3 text-sm text-fg-muted">
          {{ t.from | date: 'd MMM y' }} – {{ t.to | date: 'd MMM y' }}
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-sm" aria-label="Trial balance">
            <thead class="border-b border-border text-xs text-fg-muted">
              <tr>
                <th scope="col" rowspan="2" class="px-4 py-2 text-left font-medium">Account</th>
                <th
                  scope="colgroup"
                  colspan="2"
                  class="hidden px-4 pt-2 text-center font-medium md:table-cell"
                >
                  In the period
                </th>
                <th scope="colgroup" colspan="2" class="px-4 pt-2 text-center font-medium">
                  Closing balance
                </th>
              </tr>
              <tr>
                <th scope="col" class="hidden px-4 pb-2 text-right font-medium md:table-cell">
                  Debit
                </th>
                <th scope="col" class="hidden px-4 pb-2 text-right font-medium md:table-cell">
                  Credit
                </th>
                <th scope="col" class="px-4 pb-2 text-right font-medium">Debit</th>
                <th scope="col" class="px-4 pb-2 text-right font-medium">Credit</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (r of t.rows; track r.account_id) {
                <tr class="hover:bg-surface-2">
                  <td class="px-4 py-2">
                    <a
                      class="text-fg hover:text-primary-600 hover:underline"
                      routerLink="/accounts/ledger"
                      [queryParams]="{ account: r.account_id }"
                    >
                      <span class="text-fg-muted tabular-nums">{{ r.code }}</span> · {{ r.name }}
                    </a>
                  </td>
                  <td class="hidden px-4 py-2 text-right tabular-nums md:table-cell">
                    {{ r.debit_minor ? (r.debit_minor | money) : '' }}
                  </td>
                  <td class="hidden px-4 py-2 text-right tabular-nums md:table-cell">
                    {{ r.credit_minor ? (r.credit_minor | money) : '' }}
                  </td>
                  <td class="px-4 py-2 text-right tabular-nums">
                    {{ r.closing_debit_minor ? (r.closing_debit_minor | money) : '' }}
                  </td>
                  <td class="px-4 py-2 text-right tabular-nums">
                    {{ r.closing_credit_minor ? (r.closing_credit_minor | money) : '' }}
                  </td>
                </tr>
              }
            </tbody>
            <tfoot class="border-t-2 border-border font-semibold text-fg">
              <tr>
                <td class="px-4 py-2">Total</td>
                <td class="hidden px-4 py-2 text-right tabular-nums md:table-cell">
                  {{ t.debit_minor | money }}
                </td>
                <td class="hidden px-4 py-2 text-right tabular-nums md:table-cell">
                  {{ t.credit_minor | money }}
                </td>
                <td class="px-4 py-2 text-right tabular-nums" data-testid="total-dr">
                  {{ t.closing_debit_minor | money }}
                </td>
                <td class="px-4 py-2 text-right tabular-nums" data-testid="total-cr">
                  {{ t.closing_credit_minor | money }}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </ui-card>
    }
  `,
})
export class TrialBalancePage {
  private readonly api = inject(AccountsApi);
  protected readonly ctx = inject(TenantContext);
  protected readonly branch = signal('');
  protected readonly from = signal<string | null>(null);
  protected readonly to = signal<string | null>(null);
  protected readonly tb = signal<TrialBalance | null>(null);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.tb.set(null);
    try {
      const t = await firstValueFrom(
        this.api.trialBalance({
          branch_id: this.branch() || undefined,
          from: this.from() ?? undefined,
          to: this.to() ?? undefined,
        }),
      );
      if (mine === this.seq) this.tb.set(t);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }
}
