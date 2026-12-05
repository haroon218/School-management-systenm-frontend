import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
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
} from '../../../shared/ui';
import { AccountsNav, DRAFT, SUBMIT } from '../components/accounts-nav';
import {
  JournalDrawer,
  type JournalDrawerData,
  type JournalDrawerResult,
} from '../components/journal.drawer';
import { VoucherDrawer, type VoucherDrawerData } from '../components/voucher.drawer';
import { AccountsApi } from '../data-access/accounts.api';
import {
  JOURNAL_STATUS,
  SOURCE_LABEL,
  type Journal,
  type JournalStatus,
  type JournalSummary,
  type SourceType,
} from '../data-access/accounts.models';

interface Filters {
  q: string;
  status: JournalStatus | '';
  source: SourceType | '';
  branch: string;
  from: string | null;
  to: string | null;
}
const EMPTY: Filters = { q: '', status: '', source: '', branch: '', from: null, to: null };

/** `/accounts/journals` — every journal entry, newest first; manual vouchers are drafted and approved here. */
@Component({
  selector: 'app-journals-page',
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
      title="Journals"
      description="Every entry in the books. Vouchers are posted once someone with approval rights signs them off."
      [breadcrumbs]="[{ label: 'Accounts', link: '/accounts' }, { label: 'Journals' }]"
    >
      <button *hasPermission="draftPerm" uiButton icon="plus" (click)="newVoucher()">
        New voucher
      </button>
    </ui-page-header>
    <app-accounts-nav />

    <ui-filter-bar
      class="mb-4"
      placeholder="Voucher no. or narration"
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
        @for (s of statuses; track s) {
          <option [value]="s">{{ statusMeta[s].label }}</option>
        }
      </select>
      <select
        uiSelect
        class="sm:w-40!"
        aria-label="Source"
        [ngModel]="filters().source"
        (ngModelChange)="set({ source: $event })"
      >
        <option value="">Any source</option>
        @for (s of sources; track s) {
          <option [value]="s">{{ sourceLabel[s] }}</option>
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
        <label class="sr-only" for="j-from">From</label>
        <ui-date-picker
          id="j-from"
          placeholder="From"
          [ngModel]="filters().from"
          (ngModelChange)="set({ from: $event })"
        />
      </div>
      <div class="sm:w-36">
        <label class="sr-only" for="j-to">To</label>
        <ui-date-picker
          id="j-to"
          placeholder="To"
          [ngModel]="filters().to"
          (ngModelChange)="set({ to: $event })"
        />
      </div>
    </ui-filter-bar>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load journals" [description]="err">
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
          <ng-template uiCell="date" let-row>
            <span class="whitespace-nowrap tabular-nums">{{ row.date | date: 'd MMM y' }}</span>
          </ng-template>
          <ng-template uiCell="number" let-row>
            <span class="font-medium whitespace-nowrap text-fg">{{ row.number ?? '—' }}</span>
          </ng-template>
          <ng-template uiCell="memo" let-row>
            <span class="block text-fg">{{ row.memo || sourceLabel[row.source_type] }}</span>
            <span class="text-xs text-fg-muted"
              >{{ sourceLabel[row.source_type] }} · {{ row.branch_name }}</span
            >
          </ng-template>
          <ng-template uiCell="total_minor" let-row>
            <span class="tabular-nums">{{ row.total_minor | money }}</span>
          </ng-template>
          <ng-template uiCell="status" let-row>
            <ui-badge [tone]="statusMeta[row.status].tone">{{
              statusMeta[row.status].label
            }}</ui-badge>
          </ng-template>
          <ui-empty-state
            empty
            icon="book-open"
            [title]="activeCount() || filters().q ? 'No journals match' : 'No journals yet'"
            description="Vouchers you draft, and postings from fees and payroll, appear here."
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
export class JournalsPage {
  private readonly api = inject(AccountsApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  protected readonly ctx = inject(TenantContext);
  protected readonly draftPerm = DRAFT;
  protected readonly statusMeta: Record<string, (typeof JOURNAL_STATUS)[JournalStatus]> =
    JOURNAL_STATUS;
  protected readonly sourceLabel: Record<string, string> = SOURCE_LABEL;
  protected readonly statuses = Object.keys(JOURNAL_STATUS) as JournalStatus[];
  protected readonly sources = Object.keys(SOURCE_LABEL) as SourceType[];
  protected readonly filters = signal<Filters>({
    ...EMPTY,
    status: (inject(ActivatedRoute).snapshot.queryParamMap.get('status') as JournalStatus) ?? '',
  });
  protected readonly items = signal<JournalSummary[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly hasMore = signal(false);
  private cursor: string | undefined;
  private nextCursor: string | undefined;
  private readonly stack = signal<(string | undefined)[]>([]);
  protected readonly page = computed(() => this.stack().length + 1);
  protected readonly activeCount = computed(() => {
    const f = this.filters();
    return [f.status, f.source, f.branch, f.from, f.to].filter(Boolean).length;
  });
  private seq = 0;

  protected readonly columns: TableColumn<JournalSummary>[] = [
    { key: 'date', header: 'Date', class: 'w-32' },
    { key: 'number', header: 'Voucher', class: 'hidden sm:table-cell w-32' },
    { key: 'memo', header: 'Narration' },
    { key: 'total_minor', header: 'Amount', align: 'right' },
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
        this.api.journals({
          q: f.q.trim() || undefined,
          status: f.status || undefined,
          source_type: f.source || undefined,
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
      .open<JournalDrawerResult, JournalDrawerData, JournalDrawer>(
        JournalDrawer,
        {
          load: () => this.api.journal(id),
          act: (action, reason) => this.api.act(id, action, reason),
          reverse: () => this.api.reverse(id),
          remove: () => this.api.deleteVoucher(id),
        },
        '34rem',
      )
      .closed.subscribe(async (res) => {
        if (res === 'edit') {
          const j = await firstValueFrom(this.api.journal(id)).catch(() => null);
          if (j) void this.newVoucher(j);
        } else if (res && typeof res === 'object') {
          void this.load();
          this.open(res.open);
        } else if (res === 'changed') void this.load();
      });
  }

  protected async newVoucher(journal?: Journal): Promise<void> {
    let accounts;
    try {
      accounts = (await firstValueFrom(this.api.chart()))
        .filter(
          (a) => !a.is_group && (a.is_active || journal?.lines.some((l) => l.account_id === a.id)),
        )
        .map((a) => ({ value: a.id, label: `${a.code} · ${a.name}` }));
    } catch (e) {
      this.toast.error('Couldn’t load the chart of accounts', toProblem(e).detail);
      return;
    }
    this.drawer
      .open<Journal, VoucherDrawerData, VoucherDrawer>(
        VoucherDrawer,
        {
          accounts,
          branches: this.ctx.branches().map((b) => ({ id: b.id, name: b.name })),
          branchId: this.ctx.branchId(),
          journal,
          canSubmit: this.auth.canAny(SUBMIT),
          save: (input) => firstValueFrom(this.api.saveVoucher(journal?.id ?? null, input)),
        },
        '36rem',
      )
      .closed.subscribe((j) => {
        if (!j) return;
        this.toast.success(
          j.status === 'pending' ? 'Voucher sent for approval' : 'Voucher saved as draft',
        );
        void this.load();
      });
  }
}
