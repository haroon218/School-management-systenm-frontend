import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  DrawerService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiIcon,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
} from '../../../shared/ui';
import { AccountsNav, SETUP } from '../components/accounts-nav';
import { MoneyDrawer, type MoneyDrawerData } from '../components/money.drawer';
import { AccountsApi } from '../data-access/accounts.api';
import type { MoneyAccount } from '../data-access/expenses.models';

/** `/accounts/money` — bank and cash accounts with what each holds. */
@Component({
  selector: 'app-money-page',
  imports: [
    AccountsNav,
    FormsModule,
    HasPermissionDirective,
    MoneyPipe,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Bank & cash"
      description="Where the school's money is held. Balances come from posted entries."
      [breadcrumbs]="[{ label: 'Accounts', link: '/accounts' }, { label: 'Bank & cash' }]"
    >
      <button *hasPermission="setupPerm" uiButton icon="plus" (click)="edit()">Add account</button>
    </ui-page-header>
    <app-accounts-nav />

    <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
      <select
        uiSelect
        class="sm:w-48!"
        aria-label="Branch"
        [ngModel]="branch()"
        (ngModelChange)="branch.set($event); load()"
      >
        <option value="">All branches</option>
        @for (b of ctx.branches(); track b.id) {
          <option [value]="b.id">{{ b.name }}</option>
        }
      </select>
      @if (!loading() && !error() && items().length) {
        <p class="text-sm text-fg-muted" data-testid="money-total">
          Cash {{ totals().cash | money }} · Bank {{ totals().bank | money }}
        </p>
      }
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load accounts" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (loading()) {
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        @for (i of [1, 2, 3]; track i) {
          <ui-skeleton class="h-32" />
        }
      </div>
    } @else if (!items().length) {
      <ui-card>
        <ui-empty-state
          icon="wallet"
          title="No bank or cash accounts"
          description="Add the school's bank accounts and tills."
        />
      </ui-card>
    } @else {
      <ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        @for (a of items(); track a.id) {
          <li>
            <ui-card class="h-full" [attr.data-testid]="'money-' + a.code">
              <div class="flex items-start justify-between gap-3">
                <div class="flex min-w-0 items-center gap-3">
                  <span
                    class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-600"
                  >
                    <ui-icon [name]="a.kind === 'bank' ? 'landmark' : 'wallet'" [size]="18" />
                  </span>
                  <div class="min-w-0">
                    <p class="truncate font-medium text-fg">{{ a.name }}</p>
                    <p class="truncate text-xs text-fg-muted">
                      {{ a.code }}{{ a.bank_name ? ' · ' + a.bank_name : ''
                      }}{{ a.account_number ? ' · ' + a.account_number : '' }}
                    </p>
                  </div>
                </div>
                @if (!a.is_active) {
                  <ui-badge tone="neutral">Inactive</ui-badge>
                } @else if (a.built_in) {
                  <ui-badge tone="info">Built-in</ui-badge>
                }
              </div>
              <p
                class="mt-4 text-2xl font-semibold tracking-tight tabular-nums"
                [class]="a.balance_minor < 0 ? 'text-danger' : 'text-fg'"
              >
                {{ a.balance_minor | money }}
              </p>
              <div class="mt-3 flex justify-end">
                <button
                  *hasPermission="setupPerm"
                  uiButton
                  variant="ghost"
                  size="sm"
                  icon="pencil"
                  [attr.aria-label]="'Edit ' + a.name"
                  (click)="edit(a)"
                >
                  Edit
                </button>
              </div>
            </ui-card>
          </li>
        }
      </ul>
    }
  `,
})
export class MoneyPage {
  private readonly api = inject(AccountsApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  protected readonly ctx = inject(TenantContext);
  protected readonly setupPerm = SETUP;
  protected readonly branch = signal('');
  protected readonly items = signal<MoneyAccount[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly totals = computed(() => {
    let cash = 0;
    let bank = 0;
    for (const a of this.items()) {
      if (a.kind === 'cash') cash += a.balance_minor;
      else bank += a.balance_minor;
    }
    return { cash, bank };
  });
  private seq = 0;

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.loading.set(true);
    this.error.set(null);
    try {
      const rows = await firstValueFrom(
        this.api.moneyAccounts({ branch_id: this.branch() || undefined }),
      );
      if (mine === this.seq) this.items.set(rows);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    } finally {
      if (mine === this.seq) this.loading.set(false);
    }
  }

  protected edit(account?: MoneyAccount): void {
    this.drawer
      .open<MoneyAccount, MoneyDrawerData, MoneyDrawer>(MoneyDrawer, {
        account,
        save: (input) => firstValueFrom(this.api.saveMoneyAccount(account?.id ?? null, input)),
      })
      .closed.subscribe((a) => {
        if (!a) return;
        this.toast.success(account ? 'Account updated' : 'Account added');
        void this.load();
      });
  }
}
