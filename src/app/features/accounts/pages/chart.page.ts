import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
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
  UiPageHeader,
  UiSelect,
  UiSkeleton,
  UiStatCard,
} from '../../../shared/ui';
import { AccountDrawer, type AccountDrawerData } from '../components/account.drawer';
import { AccountsNav, SETUP } from '../components/accounts-nav';
import { AccountsApi } from '../data-access/accounts.api';
import { ACCOUNT_TYPE_LABEL, type Account } from '../data-access/accounts.models';

/** `/accounts` — the chart of accounts as a tree with balances. */
@Component({
  selector: 'app-chart-page',
  imports: [
    AccountsNav,
    FormsModule,
    HasPermissionDirective,
    MoneyPipe,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
    UiStatCard,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Chart of accounts"
      description="Every account the school posts to, grouped, with its balance to date."
      [breadcrumbs]="[{ label: 'Accounts' }]"
    >
      <button *hasPermission="setup" uiButton icon="plus" (click)="edit()">New account</button>
    </ui-page-header>
    <app-accounts-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the chart" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <div class="mb-4 grid gap-4 sm:grid-cols-3">
        <ui-stat-card
          label="Assets"
          icon="wallet"
          [value]="chart() ? (top('asset') | money) : '—'"
        />
        <ui-stat-card
          label="Liabilities"
          icon="receipt"
          [value]="chart() ? (top('liability') | money) : '—'"
        />
        <ui-stat-card
          label="Surplus (income − expenses)"
          icon="trending-up"
          [value]="chart() ? (surplus() | money) : '—'"
        />
      </div>
      <div class="mb-4 flex flex-wrap items-center gap-2">
        <select
          uiSelect
          aria-label="Branch"
          class="max-w-56"
          [ngModel]="branch()"
          (ngModelChange)="branch.set($event); load()"
        >
          <option value="">All branches</option>
          @for (b of ctx.branches(); track b.id) {
            <option [value]="b.id">{{ b.name }}</option>
          }
        </select>
        <label class="ml-auto flex items-center gap-2 text-sm text-fg-muted">
          <input
            type="checkbox"
            class="accent-primary-600"
            [ngModel]="showInactive()"
            (ngModelChange)="showInactive.set($event)"
          />
          Show inactive
        </label>
      </div>
      <ui-card flush>
        @if (!chart()) {
          <div class="flex flex-col gap-2 p-4">
            @for (i of [1, 2, 3, 4, 5, 6]; track i) {
              <ui-skeleton class="h-8" />
            }
          </div>
        } @else if (!shown().length) {
          <ui-empty-state
            icon="landmark"
            title="No accounts"
            description="Add the first account to the chart."
          />
        } @else {
          <div class="overflow-x-auto">
            <table class="w-full text-sm" aria-label="Chart of accounts">
              <thead class="border-b border-border text-xs text-fg-muted">
                <tr>
                  <th scope="col" class="px-4 py-2.5 text-left font-medium">Account</th>
                  <th scope="col" class="hidden px-4 py-2.5 text-left font-medium sm:table-cell">
                    Type
                  </th>
                  <th scope="col" class="px-4 py-2.5 text-right font-medium">Balance</th>
                  <th scope="col" class="w-24 px-2 py-2.5"><span class="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody class="divide-y divide-border">
                @for (a of shown(); track a.id) {
                  <tr class="hover:bg-surface-2" [attr.data-code]="a.code">
                    <td class="px-4 py-2" [style.padding-left.rem]="1 + a.depth * 1.25">
                      @if (a.is_group) {
                        <span class="font-semibold text-fg">{{ a.code }} · {{ a.name }}</span>
                      } @else {
                        <button
                          type="button"
                          class="text-left text-fg hover:text-primary-600 hover:underline"
                          (click)="ledger(a)"
                        >
                          <span class="text-fg-muted tabular-nums">{{ a.code }}</span> ·
                          {{ a.name }}
                        </button>
                      }
                      @if (!a.is_active) {
                        <ui-badge class="ml-2" tone="neutral">Inactive</ui-badge>
                      }
                    </td>
                    <td class="hidden px-4 py-2 text-fg-muted sm:table-cell">
                      {{ typeLabel[a.type] }}
                    </td>
                    <td
                      class="px-4 py-2 text-right tabular-nums"
                      [class.font-semibold]="a.is_group"
                    >
                      {{ a.balance_minor ? (a.balance_minor | money) : '—' }}
                    </td>
                    <td class="px-2 py-1 text-right whitespace-nowrap">
                      @if (a.is_group) {
                        <button
                          *hasPermission="setup"
                          uiButton
                          variant="ghost"
                          size="icon"
                          icon="plus"
                          [attr.aria-label]="'Add account under ' + a.name"
                          (click)="edit(undefined, a.id)"
                        ></button>
                      }
                      <button
                        *hasPermission="setup"
                        uiButton
                        variant="ghost"
                        size="icon"
                        icon="pencil"
                        [attr.aria-label]="'Edit ' + a.name"
                        (click)="edit(a)"
                      ></button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </ui-card>
    }
  `,
})
export class ChartPage {
  private readonly api = inject(AccountsApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  protected readonly ctx = inject(TenantContext);
  protected readonly setup = SETUP;
  protected readonly typeLabel = ACCOUNT_TYPE_LABEL;
  protected readonly chart = signal<Account[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly branch = signal('');
  protected readonly showInactive = signal(false);
  protected readonly shown = computed(() =>
    (this.chart() ?? []).filter((a) => this.showInactive() || a.is_active),
  );
  protected readonly surplus = computed(() => this.top('income') - this.top('expense'));

  constructor() {
    void this.load();
  }

  protected top(type: Account['type']): number {
    return (this.chart() ?? [])
      .filter((a) => a.depth === 0 && a.type === type)
      .reduce((t, a) => t + a.balance_minor, 0);
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.chart.set(null);
    try {
      this.chart.set(
        await firstValueFrom(this.api.chart({ branch_id: this.branch() || undefined })),
      );
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected ledger(a: Account): void {
    void this.router.navigate(['/accounts/ledger'], { queryParams: { account: a.id } });
  }

  protected edit(account?: Account, parentId?: string): void {
    if (!this.auth.canAny(SETUP)) return;
    this.drawer
      .open<boolean, AccountDrawerData, AccountDrawer>(AccountDrawer, {
        chart: this.chart() ?? [],
        account,
        parentId,
        save: (input) => firstValueFrom(this.api.saveAccount(account?.id ?? null, input)),
        remove: () => firstValueFrom(this.api.deleteAccount(account!.id)),
      })
      .closed.subscribe((ok) => {
        if (!ok) return;
        this.toast.success(account ? 'Account saved' : 'Account added');
        void this.load();
      });
  }
}
