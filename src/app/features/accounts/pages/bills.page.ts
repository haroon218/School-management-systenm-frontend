import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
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
  todayIso,
} from '../../../shared/ui';
import { AccountsNav, EXPENSE_DRAFT } from '../components/accounts-nav';
import { BillFormDrawer, type BillFormData } from '../components/bill-form.drawer';
import { BillDrawer, type BillDrawerData, type BillDrawerResult } from '../components/bill.drawer';
import { AccountsApi } from '../data-access/accounts.api';
import {
  BILL_STATUS,
  billState,
  isOverdue,
  type Bill,
  type BillStatus,
  type BillSummary,
  type Vendor,
} from '../data-access/expenses.models';

type StatusFilter = BillStatus | 'unpaid' | '';
interface Filters {
  q: string;
  status: StatusFilter;
  vendor: string;
  branch: string;
  from: string | null;
  to: string | null;
}
const EMPTY: Filters = { q: '', status: '', vendor: '', branch: '', from: null, to: null };

/** `/accounts/bills` — supplier bills from draft through approval to payment. */
@Component({
  selector: 'app-bills-page',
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
      title="Bills"
      description="What the school owes suppliers. Bills post once approved and are paid from bank or cash."
      [breadcrumbs]="[{ label: 'Accounts', link: '/accounts' }, { label: 'Bills' }]"
    >
      <button *hasPermission="draftPerm" uiButton icon="plus" (click)="edit()">New bill</button>
    </ui-page-header>
    <app-accounts-nav />

    <ui-filter-bar
      class="mb-4"
      placeholder="Bill no., vendor or note"
      [search]="filters().q"
      (searchChange)="set({ q: $event })"
      [activeCount]="activeCount()"
      (clear)="reset()"
    >
      <select
        uiSelect
        class="sm:w-44!"
        aria-label="Status"
        [ngModel]="filters().status"
        (ngModelChange)="set({ status: $event })"
      >
        <option value="">Any status</option>
        <option value="unpaid">Unpaid (approved)</option>
        @for (s of statuses; track s) {
          <option [value]="s">{{ statusMeta[s].label }}</option>
        }
      </select>
      <select
        uiSelect
        class="sm:w-44!"
        aria-label="Vendor"
        [ngModel]="filters().vendor"
        (ngModelChange)="set({ vendor: $event })"
      >
        <option value="">All vendors</option>
        @for (v of vendors(); track v.id) {
          <option [value]="v.id">{{ v.name }}</option>
        }
      </select>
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
        <label class="sr-only" for="b-from">From</label>
        <ui-date-picker
          id="b-from"
          placeholder="From"
          [ngModel]="filters().from"
          (ngModelChange)="set({ from: $event })"
        />
      </div>
      <div class="sm:w-36">
        <label class="sr-only" for="b-to">To</label>
        <ui-date-picker
          id="b-to"
          placeholder="To"
          [ngModel]="filters().to"
          (ngModelChange)="set({ to: $event })"
        />
      </div>
    </ui-filter-bar>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load bills" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <ui-data-table
          [columns]="columns"
          [rows]="items()"
          [loading]="loading()"
          clickable
          (rowClick)="open($event.id)"
        >
          <ng-template uiCell="bill_date" let-row>
            <span class="whitespace-nowrap tabular-nums">{{
              row.bill_date | date: 'd MMM y'
            }}</span>
          </ng-template>
          <ng-template uiCell="number" let-row>
            <span class="font-medium whitespace-nowrap text-fg">{{ row.number }}</span>
          </ng-template>
          <ng-template uiCell="vendor_name" let-row>
            <span class="block text-fg">{{ row.vendor_name ?? row.memo ?? '—' }}</span>
            <span class="text-xs text-fg-muted"
              >{{ row.vendor_name && row.memo ? row.memo + ' · ' : '' }}{{ row.branch_name }}</span
            >
          </ng-template>
          <ng-template uiCell="total_minor" let-row>
            <span class="tabular-nums">{{ row.total_minor | money }}</span>
          </ng-template>
          <ng-template uiCell="due_minor" let-row>
            @if (row.due_minor) {
              <span class="tabular-nums" [class.text-danger]="overdue(row)">{{
                row.due_minor | money
              }}</span>
              @if (overdue(row)) {
                <span class="block text-xs text-danger">Overdue</span>
              }
            } @else {
              <span class="text-fg-muted">—</span>
            }
          </ng-template>
          <ng-template uiCell="status" let-row>
            <ui-badge [tone]="state(row).tone">{{ state(row).label }}</ui-badge>
          </ng-template>
          <ui-empty-state
            empty
            icon="receipt"
            [title]="activeCount() || filters().q ? 'No bills match' : 'No bills yet'"
            description="Record a supplier's bill, send it for approval, then pay it."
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
export class BillsPage {
  private readonly api = inject(AccountsApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  protected readonly ctx = inject(TenantContext);
  protected readonly draftPerm = EXPENSE_DRAFT;
  protected readonly statusMeta: Record<string, { label: string; tone: string }> = BILL_STATUS;
  protected readonly statuses = Object.keys(BILL_STATUS) as BillStatus[];
  protected readonly state = billState;
  private readonly today = todayIso();
  protected readonly vendors = signal<Vendor[]>([]);
  private readonly qp = inject(ActivatedRoute).snapshot.queryParamMap;
  protected readonly filters = signal<Filters>({
    ...EMPTY,
    vendor: this.qp.get('vendor') ?? '',
    status: this.qp.get('unpaid') ? 'unpaid' : ((this.qp.get('status') as StatusFilter) ?? ''),
  });
  protected readonly items = signal<BillSummary[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly hasMore = signal(false);
  private cursor: string | undefined;
  private nextCursor: string | undefined;
  private readonly stack = signal<(string | undefined)[]>([]);
  protected readonly page = computed(() => this.stack().length + 1);
  protected readonly activeCount = computed(() => {
    const f = this.filters();
    return [f.status, f.vendor, f.branch, f.from, f.to].filter(Boolean).length;
  });
  private seq = 0;

  protected readonly columns: TableColumn<BillSummary>[] = [
    { key: 'bill_date', header: 'Date', class: 'w-32' },
    { key: 'number', header: 'Bill', class: 'hidden sm:table-cell w-32' },
    { key: 'vendor_name', header: 'Vendor' },
    { key: 'total_minor', header: 'Total', align: 'right' },
    { key: 'due_minor', header: 'Due', align: 'right', class: 'hidden sm:table-cell' },
    { key: 'status', header: 'Status', class: 'hidden md:table-cell' },
  ];

  constructor() {
    void this.load();
    void this.loadVendors();
  }

  protected overdue(b: BillSummary): boolean {
    return isOverdue(b, this.today);
  }

  private async loadVendors(): Promise<void> {
    try {
      this.vendors.set(await firstValueFrom(this.api.vendors()));
    } catch {
      // The vendor filter just stays empty.
    }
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
        this.api.bills({
          q: f.q.trim() || undefined,
          status: f.status && f.status !== 'unpaid' ? f.status : undefined,
          unpaid: f.status === 'unpaid' || undefined,
          vendor_id: f.vendor || undefined,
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

  protected open(id: string): void {
    this.drawer
      .open<BillDrawerResult, BillDrawerData, BillDrawer>(
        BillDrawer,
        {
          load: () => this.api.bill(id),
          act: (action, reason) => this.api.billAct(id, action, reason),
          pay: (input) => this.api.payBill(id, input),
          voidPayment: (pid) => this.api.voidBillPayment(id, pid),
          remove: () => this.api.deleteBill(id),
          moneyAccounts: () => this.api.moneyAccounts(),
        },
        '34rem',
      )
      .closed.subscribe(async (res) => {
        if (res === 'edit') {
          const b = await firstValueFrom(this.api.bill(id)).catch(() => null);
          if (b) void this.edit(b);
        } else if (res === 'changed') void this.load();
      });
  }

  protected async edit(bill?: Bill): Promise<void> {
    let accounts;
    let vendors: Vendor[];
    try {
      [accounts, vendors] = await Promise.all([
        firstValueFrom(this.api.chart()),
        firstValueFrom(this.api.vendors()),
      ]);
    } catch (e) {
      this.toast.error('Couldn’t load accounts and vendors', toProblem(e).detail);
      return;
    }
    const used = new Set(bill?.lines.map((l) => l.account_id));
    const options = accounts
      .filter(
        (a) =>
          !a.is_group &&
          !a.money_kind &&
          (a.type === 'expense' || a.type === 'asset') &&
          (a.is_active || used.has(a.id)),
      )
      .sort((a, b) => (a.type === b.type ? 0 : a.type === 'expense' ? -1 : 1))
      .map((a) => ({ value: a.id, label: `${a.code} · ${a.name}` }));
    this.drawer
      .open<Bill, BillFormData, BillFormDrawer>(
        BillFormDrawer,
        {
          accounts: options,
          vendors: vendors
            .filter((v) => v.is_active || v.id === bill?.vendor_id)
            .map((v) => ({ id: v.id, name: v.name })),
          branches: this.ctx.branches().map((b) => ({ id: b.id, name: b.name })),
          branchId: this.ctx.branchId(),
          bill,
          save: (input) => firstValueFrom(this.api.saveBill(bill?.id ?? null, input)),
        },
        '36rem',
      )
      .closed.subscribe((b) => {
        if (!b) return;
        this.toast.success(
          b.status === 'pending' ? 'Bill sent for approval' : 'Bill saved as draft',
        );
        void this.load();
      });
  }
}
