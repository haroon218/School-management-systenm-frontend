import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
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
  UiTabs,
  type TabItem,
} from '../../../shared/ui';
import { StatementTable } from '../components/statement-table';
import { AccountsApi } from '../data-access/accounts.api';
import { SOURCE_LABEL } from '../data-access/accounts.models';
import type { BalanceSheet, CashFlow, DayBook, ProfitLoss } from '../data-access/reports.models';

type Tab = 'pl' | 'bs' | 'cf' | 'db';

/** `/accounts/reports` — profit & loss, balance sheet, cash flow and day book. */
@Component({
  selector: 'app-reports-page',
  imports: [
    DatePipe,
    FormsModule,
    MoneyPipe,
    StatementTable,
    UiBadge,
    UiButton,
    UiCard,
    UiDatePicker,
    UiEmptyState,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
    UiTabs,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Financial reports"
      description="Statements built from posted entries. Periods default to this fiscal year to date."
      [breadcrumbs]="[{ label: 'Accounts', link: '/accounts' }, { label: 'Reports' }]"
    />

    <ui-tabs class="mb-4" [tabs]="tabs" [active]="tab()" (activeChange)="switch($event)" />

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
      @if (tab() !== 'bs') {
        <div class="w-36">
          <label class="sr-only" for="rp-from">From</label>
          <ui-date-picker
            id="rp-from"
            placeholder="From"
            [ngModel]="from()"
            (ngModelChange)="from.set($event); load()"
          />
        </div>
      }
      <div class="w-36">
        <label class="sr-only" for="rp-to">{{ tab() === 'bs' ? 'As of' : 'To' }}</label>
        <ui-date-picker
          id="rp-to"
          [placeholder]="tab() === 'bs' ? 'As of' : 'To'"
          [ngModel]="to()"
          (ngModelChange)="to.set($event); load()"
        />
      </div>
      @if (!loading() && !error()) {
        @switch (tab()) {
          @case ('bs') {
            @if (bs(); as b) {
              <ui-badge
                class="ml-auto"
                [tone]="b.balanced ? 'success' : 'danger'"
                data-testid="bs-balanced"
              >
                {{ b.balanced ? 'Balanced' : 'Out of balance' }}
              </ui-badge>
            }
          }
          @case ('db') {
            @if (db()?.truncated) {
              <ui-badge class="ml-auto" tone="warning">Showing the first entries only</ui-badge>
            }
          }
        }
      }
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the report" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (loading()) {
      <ui-card
        ><div class="flex flex-col gap-2">
          <ui-skeleton class="h-8" /><ui-skeleton class="h-48" /></div
      ></ui-card>
    } @else {
      @switch (tab()) {
        @case ('pl') {
          @if (pl(); as p) {
            <ui-card flush>
              <div class="border-b border-border px-4 py-3 text-sm text-fg-muted">
                {{ p.from | date: 'd MMM y' }} – {{ p.to | date: 'd MMM y' }}
              </div>
              <div class="overflow-x-auto">
                <app-statement-table title="Income" [section]="p.income" />
                <app-statement-table title="Expenses" [section]="p.expenses" />
              </div>
              <div
                class="flex justify-between border-t-2 border-border px-4 py-3 font-semibold"
                data-testid="pl-net"
              >
                <span class="text-fg">{{ p.net_minor >= 0 ? 'Surplus' : 'Deficit' }}</span>
                <span class="tabular-nums" [class]="p.net_minor < 0 ? 'text-danger' : 'text-fg'">{{
                  p.net_minor | money
                }}</span>
              </div>
            </ui-card>
          }
        }
        @case ('bs') {
          @if (bs(); as b) {
            <div class="grid gap-4 lg:grid-cols-2">
              <ui-card flush class="self-start">
                <div class="border-b border-border px-4 py-3 text-sm text-fg-muted">
                  As of {{ b.as_of | date: 'd MMM y' }}
                </div>
                <div class="overflow-x-auto">
                  <app-statement-table title="Assets" [section]="b.assets" />
                </div>
              </ui-card>
              <ui-card flush class="self-start">
                <div class="overflow-x-auto">
                  <app-statement-table title="Liabilities" [section]="b.liabilities" />
                  <app-statement-table
                    title="Equity"
                    [section]="b.equity"
                    [extra]="
                      b.surplus_minor ? [{ label: 'Surplus to date', amount: b.surplus_minor }] : []
                    "
                    [total]="b.equity.total_minor + b.surplus_minor"
                  />
                </div>
                <div
                  class="flex justify-between border-t-2 border-border px-4 py-3 font-semibold text-fg"
                >
                  <span>Liabilities and equity</span>
                  <span class="tabular-nums" data-testid="bs-le">{{
                    b.liabilities_and_equity_minor | money
                  }}</span>
                </div>
              </ui-card>
            </div>
          }
        }
        @case ('cf') {
          @if (cf(); as c) {
            <ui-card flush>
              <div class="border-b border-border px-4 py-3 text-sm text-fg-muted">
                Bank and cash movement, {{ c.from | date: 'd MMM y' }} –
                {{ c.to | date: 'd MMM y' }}
              </div>
              <div class="overflow-x-auto">
                <table class="w-full text-sm" aria-label="Cash flow">
                  <thead class="border-b border-border text-xs text-fg-muted">
                    <tr>
                      <th scope="col" class="px-4 py-2 text-left font-medium">Source</th>
                      <th scope="col" class="px-4 py-2 text-right font-medium">In</th>
                      <th scope="col" class="px-4 py-2 text-right font-medium">Out</th>
                      <th scope="col" class="px-4 py-2 text-right font-medium">Net</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-border">
                    <tr class="bg-surface-2">
                      <td class="px-4 py-2 font-medium text-fg">Opening balance</td>
                      <td></td>
                      <td></td>
                      <td class="px-4 py-2 text-right font-medium tabular-nums">
                        {{ c.opening_minor | money }}
                      </td>
                    </tr>
                    @for (r of c.rows; track r.source_type) {
                      <tr [attr.data-source]="r.source_type">
                        <td class="px-4 py-2 text-fg">
                          {{ label[r.source_type] }}
                          <span class="text-xs text-fg-muted">· {{ r.entries }}</span>
                        </td>
                        <td class="px-4 py-2 text-right tabular-nums">
                          {{ r.inflow_minor ? (r.inflow_minor | money) : '' }}
                        </td>
                        <td class="px-4 py-2 text-right tabular-nums">
                          {{ r.outflow_minor ? (r.outflow_minor | money) : '' }}
                        </td>
                        <td
                          class="px-4 py-2 text-right tabular-nums"
                          [class]="r.net_minor < 0 ? 'text-danger' : 'text-fg'"
                        >
                          {{ r.net_minor | money }}
                        </td>
                      </tr>
                    } @empty {
                      <tr>
                        <td colspan="4" class="px-4 py-3 text-fg-muted">
                          No money moved in this period.
                        </td>
                      </tr>
                    }
                  </tbody>
                  <tfoot class="border-t-2 border-border font-semibold text-fg">
                    <tr>
                      <td class="px-4 py-2">Closing balance</td>
                      <td class="px-4 py-2 text-right tabular-nums">
                        {{ c.inflow_minor | money }}
                      </td>
                      <td class="px-4 py-2 text-right tabular-nums">
                        {{ c.outflow_minor | money }}
                      </td>
                      <td class="px-4 py-2 text-right tabular-nums" data-testid="cf-closing">
                        {{ c.closing_minor | money }}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </ui-card>
          }
        }
        @case ('db') {
          @if (db(); as d) {
            @if (!d.entries.length) {
              <ui-card>
                <ui-empty-state
                  icon="book-open"
                  title="Nothing posted in this period"
                  description="Posted entries appear here day by day."
                />
              </ui-card>
            } @else {
              <ui-card flush>
                <div class="overflow-x-auto">
                  <table class="w-full text-sm" aria-label="Day book">
                    <thead class="border-b border-border text-xs text-fg-muted">
                      <tr>
                        <th scope="col" class="px-4 py-2 text-left font-medium">Entry</th>
                        <th scope="col" class="px-4 py-2 text-left font-medium">Account</th>
                        <th scope="col" class="px-4 py-2 text-right font-medium">Debit</th>
                        <th scope="col" class="px-4 py-2 text-right font-medium">Credit</th>
                      </tr>
                    </thead>
                    @for (e of d.entries; track e.id) {
                      <tbody class="border-b border-border" [attr.data-entry]="e.number">
                        <tr class="bg-surface-2">
                          <td colspan="4" class="px-4 py-2">
                            <span class="font-medium text-fg">{{ e.date | date: 'd MMM y' }}</span>
                            <span class="text-fg-muted">
                              · {{ e.number ?? 'Unnumbered' }} · {{ label[e.source_type] }} ·
                              {{ e.branch_name }}</span
                            >
                            @if (e.memo) {
                              <span class="text-fg-muted"> — {{ e.memo }}</span>
                            }
                          </td>
                        </tr>
                        @for (l of e.lines; track $index) {
                          <tr>
                            <td></td>
                            <td class="px-4 py-1.5 text-fg">
                              {{ l.account_code }} · {{ l.account_name }}
                              @if (l.memo) {
                                <span class="text-xs text-fg-muted"> — {{ l.memo }}</span>
                              }
                            </td>
                            <td class="px-4 py-1.5 text-right tabular-nums">
                              {{ l.debit_minor ? (l.debit_minor | money) : '' }}
                            </td>
                            <td class="px-4 py-1.5 text-right tabular-nums">
                              {{ l.credit_minor ? (l.credit_minor | money) : '' }}
                            </td>
                          </tr>
                        }
                      </tbody>
                    }
                    <tfoot class="border-t-2 border-border font-semibold text-fg">
                      <tr>
                        <td colspan="2" class="px-4 py-2">
                          Total · {{ d.entries.length }} entries
                        </td>
                        <td class="px-4 py-2 text-right tabular-nums" data-testid="db-dr">
                          {{ d.debit_minor | money }}
                        </td>
                        <td class="px-4 py-2 text-right tabular-nums">
                          {{ d.credit_minor | money }}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </ui-card>
            }
          }
        }
      }
    }
  `,
})
export class ReportsPage {
  private readonly api = inject(AccountsApi);
  protected readonly ctx = inject(TenantContext);
  protected readonly label = SOURCE_LABEL;
  protected readonly tabs: TabItem[] = [
    { id: 'pl', label: 'Profit & loss' },
    { id: 'bs', label: 'Balance sheet' },
    { id: 'cf', label: 'Cash flow' },
    { id: 'db', label: 'Day book' },
  ];
  /** `?tab=pl|bs|cf|db` opens a statement directly (links from the report center). */
  protected readonly tab = signal<Tab>(
    ((t) => (['pl', 'bs', 'cf', 'db'].includes(t) ? (t as Tab) : 'pl'))(
      inject(ActivatedRoute).snapshot.queryParamMap.get('tab') ?? '',
    ),
  );
  protected readonly branch = signal('');
  protected readonly from = signal<string | null>(null);
  protected readonly to = signal<string | null>(null);
  protected readonly pl = signal<ProfitLoss | null>(null);
  protected readonly bs = signal<BalanceSheet | null>(null);
  protected readonly cf = signal<CashFlow | null>(null);
  protected readonly db = signal<DayBook | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  constructor() {
    void this.load();
  }

  protected switch(t: string): void {
    this.tab.set(t as Tab);
    void this.load();
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.loading.set(true);
    this.error.set(null);
    const f = {
      branch_id: this.branch() || undefined,
      from: this.from() ?? undefined,
      to: this.to() ?? undefined,
    };
    try {
      switch (this.tab()) {
        case 'pl': {
          const r = await firstValueFrom(this.api.profitLoss(f));
          if (mine === this.seq) this.pl.set(r);
          break;
        }
        case 'bs': {
          const r = await firstValueFrom(
            this.api.balanceSheet({ branch_id: f.branch_id, as_of: f.to }),
          );
          if (mine === this.seq) this.bs.set(r);
          break;
        }
        case 'cf': {
          const r = await firstValueFrom(this.api.cashFlow(f));
          if (mine === this.seq) this.cf.set(r);
          break;
        }
        case 'db': {
          const r = await firstValueFrom(this.api.dayBook(f));
          if (mine === this.seq) this.db.set(r);
          break;
        }
      }
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    } finally {
      if (mine === this.seq) this.loading.set(false);
    }
  }
}
