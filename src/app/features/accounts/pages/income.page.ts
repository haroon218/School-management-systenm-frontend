import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  DialogService,
  DrawerService,
  type TableColumn,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiDatePicker,
  UiEmptyState,
  UiFilterBar,
  UiPageHeader,
  UiPagination,
  UiSelect,
} from '../../../shared/ui';
import { AccountsNav, EXPENSE, EXPENSE_APPROVE } from '../components/accounts-nav';
import { IncomeDrawer, type IncomeDrawerData } from '../components/income.drawer';
import { AccountsApi } from '../data-access/accounts.api';
import { EXPENSE_ERRORS, type Income } from '../data-access/expenses.models';

interface Filters {
  q: string;
  branch: string;
  from: string | null;
  to: string | null;
}
const EMPTY: Filters = { q: '', branch: '', from: null, to: null };

/** `/accounts/income` — money received outside fees, posted as it's recorded. */
@Component({
  selector: 'app-income-page',
  imports: [
    AccountsNav,
    DatePipe,
    FormsModule,
    HasPermissionDirective,
    MoneyPipe,
    UiBadge,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiDatePicker,
    UiEmptyState,
    UiFilterBar,
    UiPageHeader,
    UiPagination,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Other income"
      description="Money received outside fees, such as hall hire, donations and scrap sales."
      [breadcrumbs]="[{ label: 'Accounts', link: '/accounts' }, { label: 'Other income' }]"
    >
      <button
        *hasPermission="managePerm"
        uiButton
        icon="plus"
        [loading]="opening()"
        (click)="record()"
      >
        Record income
      </button>
    </ui-page-header>
    <app-accounts-nav />

    <ui-filter-bar
      class="mb-4"
      placeholder="Receipt no., payer or note"
      [search]="filters().q"
      (searchChange)="set({ q: $event })"
      [activeCount]="activeCount()"
      (clear)="reset()"
    >
      <select
        uiSelect
        class="sm:w-40!"
        aria-label="Branch"
        [ngModel]="filters().branch"
        (ngModelChange)="set({ branch: $event })"
      >
        <option value="">All branches</option>
        @for (b of ctx.branches(); track b.id) {
          <option [value]="b.id">{{ b.name }}</option>
        }
      </select>
      <div class="sm:w-36">
        <label class="sr-only" for="i-from-f">From</label>
        <ui-date-picker
          id="i-from-f"
          placeholder="From"
          [ngModel]="filters().from"
          (ngModelChange)="set({ from: $event })"
        />
      </div>
      <div class="sm:w-36">
        <label class="sr-only" for="i-to-f">To</label>
        <ui-date-picker
          id="i-to-f"
          placeholder="To"
          [ngModel]="filters().to"
          (ngModelChange)="set({ to: $event })"
        />
      </div>
    </ui-filter-bar>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load income" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <ui-data-table [columns]="columns" [rows]="items()" [loading]="loading()">
          <ng-template uiCell="received_on" let-row>
            <span class="whitespace-nowrap tabular-nums">{{
              row.received_on | date: 'd MMM y'
            }}</span>
          </ng-template>
          <ng-template uiCell="number" let-row>
            <span class="font-medium whitespace-nowrap text-fg">{{ row.number }}</span>
          </ng-template>
          <ng-template uiCell="received_from" let-row>
            <span class="block text-fg">{{ row.received_from ?? row.memo ?? '—' }}</span>
            <span class="text-xs text-fg-muted"
              >{{ row.income_account_name }} → {{ row.money_account_name }} ·
              {{ row.branch_name }}</span
            >
          </ng-template>
          <ng-template uiCell="amount_minor" let-row>
            <span class="tabular-nums" [class.line-through]="row.status === 'void'">{{
              row.amount_minor | money
            }}</span>
          </ng-template>
          <ng-template uiCell="status" let-row>
            @if (row.status === 'void') {
              <ui-badge tone="neutral">Void</ui-badge>
            } @else {
              <span class="inline-flex items-center gap-2">
                <ui-badge tone="success">Posted</ui-badge>
                <button
                  *hasPermission="approvePerm"
                  uiButton
                  variant="ghost"
                  size="sm"
                  class="text-danger"
                  [attr.aria-label]="'Void ' + row.number"
                  [loading]="busy() === row.id"
                  (click)="voidIncome(row)"
                >
                  Void
                </button>
              </span>
            }
          </ng-template>
          <ui-empty-state
            empty
            icon="wallet"
            [title]="activeCount() || filters().q ? 'No receipts match' : 'No other income yet'"
            description="Record money the school receives outside fees."
          />
        </ui-data-table>
      </ui-card>
      @if (page() > 1 || hasMore()) {
        <div class="mt-3 flex justify-end">
          <ui-pagination
            [hasPrev]="page() > 1"
            [hasNext]="hasMore()"
            [summary]="'Page ' + page()"
            (prev)="prev()"
            (next)="next()"
          />
        </div>
      }
    }
  `,
})
export class IncomePage {
  private readonly api = inject(AccountsApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly ctx = inject(TenantContext);
  protected readonly managePerm = EXPENSE;
  protected readonly approvePerm = EXPENSE_APPROVE;
  protected readonly filters = signal<Filters>(EMPTY);
  protected readonly items = signal<Income[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly hasMore = signal(false);
  protected readonly busy = signal<string | null>(null);
  protected readonly opening = signal(false);
  private cursor: string | undefined;
  private nextCursor: string | undefined;
  private readonly stack = signal<(string | undefined)[]>([]);
  protected readonly page = computed(() => this.stack().length + 1);
  protected readonly activeCount = computed(() => {
    const f = this.filters();
    return [f.branch, f.from, f.to].filter(Boolean).length;
  });
  private seq = 0;

  protected readonly columns: TableColumn<Income>[] = [
    { key: 'received_on', header: 'Date', class: 'w-32' },
    { key: 'number', header: 'Receipt', class: 'hidden sm:table-cell w-32' },
    { key: 'received_from', header: 'From' },
    { key: 'amount_minor', header: 'Amount', align: 'right' },
    { key: 'status', header: 'Status', class: 'hidden md:table-cell' },
  ];

  constructor() {
    void this.load();
  }

  protected set(p: Partial<Filters>): void {
    this.filters.update((f) => ({ ...f, ...p }));
    this.cursor = undefined;
    this.stack.set([]);
    void this.load();
  }

  protected reset(): void {
    this.filters.set(EMPTY);
    this.cursor = undefined;
    this.stack.set([]);
    void this.load();
  }

  protected next(): void {
    this.stack.update((s) => [...s, this.cursor]);
    this.cursor = this.nextCursor;
    void this.load();
  }

  protected prev(): void {
    const s = this.stack();
    this.cursor = s.at(-1);
    this.stack.set(s.slice(0, -1));
    void this.load();
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    const f = this.filters();
    this.loading.set(true);
    this.error.set(null);
    try {
      const res = await firstValueFrom(
        this.api.incomes({
          q: f.q.trim() || undefined,
          branch_id: f.branch || undefined,
          from: f.from ?? undefined,
          to: f.to ?? undefined,
          limit: 25,
          cursor: this.cursor,
        }),
      );
      if (mine !== this.seq) return;
      this.items.set(res.data);
      this.hasMore.set(res.meta.has_more);
      this.nextCursor = res.meta.next_cursor;
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    } finally {
      if (mine === this.seq) this.loading.set(false);
    }
  }

  protected async record(): Promise<void> {
    this.opening.set(true);
    let chart;
    let money;
    try {
      [chart, money] = await Promise.all([
        firstValueFrom(this.api.chart()),
        firstValueFrom(this.api.moneyAccounts()),
      ]);
    } catch (e) {
      this.toast.error('Couldn’t load accounts', toProblem(e).detail);
      return;
    } finally {
      this.opening.set(false);
    }
    const income = chart
      .filter((a) => a.type === 'income' && !a.is_group && a.is_active)
      .sort((a, b) =>
        a.system_key === 'other_income' ? -1 : b.system_key === 'other_income' ? 1 : 0,
      )
      .map((a) => ({ id: a.id, label: `${a.code} · ${a.name}` }));
    this.drawer
      .open<Income, IncomeDrawerData, IncomeDrawer>(
        IncomeDrawer,
        {
          incomeAccounts: income,
          moneyAccounts: money.filter((m) => m.is_active).map((m) => ({ id: m.id, label: m.name })),
          branches: this.ctx.branches().map((b) => ({ id: b.id, name: b.name })),
          branchId: this.ctx.branchId(),
          save: (input) => firstValueFrom(this.api.createIncome(input)),
        },
        '32rem',
      )
      .closed.subscribe((r) => {
        if (!r) return;
        this.toast.success(`${r.number} posted`);
        void this.load();
      });
  }

  protected async voidIncome(r: Income): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Void ${r.number}?`,
      message: 'Its posting is reversed today. The receipt stays on record as void.',
      confirmText: 'Void receipt',
      tone: 'danger',
    });
    if (!ok) return;
    this.busy.set(r.id);
    try {
      await firstValueFrom(this.api.voidIncome(r.id));
      this.toast.success(`${r.number} voided`);
      void this.load();
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t void the receipt', EXPENSE_ERRORS[p.code] ?? p.detail);
    } finally {
      this.busy.set(null);
    }
  }
}
