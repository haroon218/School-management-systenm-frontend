import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  type ComboOption,
  UiButton,
  UiCard,
  UiCombobox,
  UiDatePicker,
  UiEmptyState,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
} from '../../../shared/ui';
import { AccountsNav } from '../components/accounts-nav';
import { AccountsApi } from '../data-access/accounts.api';
import { SOURCE_LABEL, sideOf, type Ledger } from '../data-access/accounts.models';

/** `/accounts/ledger?account=` — an account's postings with a running balance. */
@Component({
  selector: 'app-ledger-page',
  imports: [
    AccountsNav,
    DatePipe,
    FormsModule,
    MoneyPipe,
    UiButton,
    UiCard,
    UiCombobox,
    UiDatePicker,
    UiEmptyState,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="General ledger"
      description="Opening balance, every posting and the running balance for an account and the accounts under it."
      [breadcrumbs]="[{ label: 'Accounts', link: '/accounts' }, { label: 'Ledger' }]"
    />
    <app-accounts-nav />

    <div class="mb-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_9rem_9rem]">
      <div>
        <label class="sr-only" for="lg-account">Account</label>
        <ui-combobox
          id="lg-account"
          placeholder="Choose an account"
          [clearable]="false"
          [options]="options()"
          [ngModel]="accountId()"
          (ngModelChange)="pick($event)"
        />
      </div>
      <select
        uiSelect
        aria-label="Branch"
        [ngModel]="branch()"
        (ngModelChange)="branch.set($event); load()"
      >
        <option value="">All branches</option>
        @for (b of ctx.branches(); track b.id) {
          <option [value]="b.id">{{ b.name }}</option>
        }
      </select>
      <div>
        <label class="sr-only" for="lg-from">From</label>
        <ui-date-picker
          id="lg-from"
          placeholder="From"
          [ngModel]="from()"
          (ngModelChange)="from.set($event); load()"
        />
      </div>
      <div>
        <label class="sr-only" for="lg-to">To</label>
        <ui-date-picker
          id="lg-to"
          placeholder="To"
          [ngModel]="to()"
          (ngModelChange)="to.set($event); load()"
        />
      </div>
    </div>

    @if (!accountId()) {
      <ui-card>
        <ui-empty-state
          icon="book-open"
          title="Choose an account"
          description="Pick an account to see its ledger. Choosing a group includes every account under it."
        />
      </ui-card>
    } @else if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the ledger" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!ledger()) {
      <ui-card
        ><div class="flex flex-col gap-2">
          <ui-skeleton class="h-8" /><ui-skeleton class="h-40" /></div
      ></ui-card>
    } @else {
      @let l = ledger()!;
      <ui-card flush>
        <div
          class="flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-4 py-3"
        >
          <h2 class="font-semibold text-fg">{{ l.account.code }} · {{ l.account.name }}</h2>
          <span class="text-sm text-fg-muted"
            >{{ l.from | date: 'd MMM y' }} – {{ l.to | date: 'd MMM y' }}</span
          >
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-sm" aria-label="Ledger">
            <thead class="border-b border-border text-xs text-fg-muted">
              <tr>
                <th scope="col" class="px-4 py-2 text-left font-medium">Date</th>
                <th scope="col" class="px-4 py-2 text-left font-medium">Voucher</th>
                <th scope="col" class="px-4 py-2 text-left font-medium">Narration</th>
                <th scope="col" class="px-4 py-2 text-right font-medium">Debit</th>
                <th scope="col" class="px-4 py-2 text-right font-medium">Credit</th>
                <th scope="col" class="px-4 py-2 text-right font-medium">Balance</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              <tr class="bg-surface-2/60">
                <td class="px-4 py-2" colspan="5">Opening balance</td>
                <td class="px-4 py-2 text-right font-medium tabular-nums" data-testid="opening">
                  {{ bal(l.opening_minor) }}
                </td>
              </tr>
              @for (r of l.lines; track $index) {
                <tr>
                  <td class="px-4 py-2 whitespace-nowrap tabular-nums">
                    {{ r.date | date: 'd MMM y' }}
                  </td>
                  <td class="px-4 py-2 whitespace-nowrap">{{ r.number }}</td>
                  <td class="px-4 py-2">
                    <span class="block text-fg">{{ r.memo || sourceLabel[r.source_type] }}</span>
                    <span class="text-xs text-fg-muted"
                      >{{ r.account_code }} · {{ r.branch_name }}</span
                    >
                  </td>
                  <td class="px-4 py-2 text-right tabular-nums">
                    {{ r.debit_minor ? (r.debit_minor | money) : '' }}
                  </td>
                  <td class="px-4 py-2 text-right tabular-nums">
                    {{ r.credit_minor ? (r.credit_minor | money) : '' }}
                  </td>
                  <td class="px-4 py-2 text-right whitespace-nowrap tabular-nums">
                    {{ bal(r.balance_minor) }}
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="6" class="px-4 py-6 text-center text-fg-muted">
                    No postings in this period.
                  </td>
                </tr>
              }
            </tbody>
            <tfoot class="border-t border-border font-medium text-fg">
              <tr>
                <td class="px-4 py-2" colspan="3">Closing balance</td>
                <td class="px-4 py-2 text-right tabular-nums">{{ l.debit_minor | money }}</td>
                <td class="px-4 py-2 text-right tabular-nums">{{ l.credit_minor | money }}</td>
                <td
                  class="px-4 py-2 text-right whitespace-nowrap tabular-nums"
                  data-testid="closing"
                >
                  {{ bal(l.closing_minor) }}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
        @if (l.truncated) {
          <p class="border-t border-border px-4 py-2 text-xs text-fg-muted">
            Showing the first 5,000 postings; narrow the dates to see the rest.
          </p>
        }
      </ui-card>
    }
  `,
})
export class LedgerPage {
  private readonly api = inject(AccountsApi);
  private readonly router = inject(Router);
  private readonly money = new MoneyPipe();
  protected readonly ctx = inject(TenantContext);
  protected readonly sourceLabel = SOURCE_LABEL;
  protected readonly options = signal<ComboOption[]>([]);
  protected readonly accountId = signal(
    inject(ActivatedRoute).snapshot.queryParamMap.get('account') ?? '',
  );
  protected readonly branch = signal('');
  protected readonly from = signal<string | null>(null);
  protected readonly to = signal<string | null>(null);
  protected readonly ledger = signal<Ledger | null>(null);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  constructor() {
    void firstValueFrom(this.api.chart())
      .then((c) =>
        this.options.set(
          c.map((a) => ({ value: a.id, label: `${'  '.repeat(a.depth)}${a.code} · ${a.name}` })),
        ),
      )
      .catch(() => undefined);
    void this.load();
  }

  protected bal(v: number): string {
    const l = this.ledger();
    if (!l) return '';
    const side = sideOf(v, l.account.type);
    return v ? `${this.money.transform(Math.abs(v))} ${side}` : '0';
  }

  protected pick(id: string | null): void {
    this.accountId.set(id ?? '');
    void this.router.navigate([], { queryParams: { account: id || null }, replaceUrl: true });
    void this.load();
  }

  async load(): Promise<void> {
    const id = this.accountId();
    if (!id) return;
    const mine = ++this.seq;
    this.error.set(null);
    this.ledger.set(null);
    try {
      const l = await firstValueFrom(
        this.api.ledger(id, {
          branch_id: this.branch() || undefined,
          from: this.from() ?? undefined,
          to: this.to() ?? undefined,
        }),
      );
      if (mine === this.seq) this.ledger.set(l);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }
}
