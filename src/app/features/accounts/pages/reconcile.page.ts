import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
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
  UiSkeleton,
} from '../../../shared/ui';
import { AccountsNav, SETUP } from '../components/accounts-nav';
import { ReconcileDrawer, type ReconcileDrawerData } from '../components/reconcile.drawer';
import { AccountsApi } from '../data-access/accounts.api';
import type { Reconciliation, ReconciliationDetail } from '../data-access/reports.models';

/** `/accounts/reconcile` — bank reconciliations, newest statement first. */
@Component({
  selector: 'app-reconcile-page',
  imports: [
    AccountsNav,
    DatePipe,
    HasPermissionDirective,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Bank reconciliation"
      description="Match posted entries against the bank statement so the books and the bank agree."
      [breadcrumbs]="[{ label: 'Accounts', link: '/accounts' }, { label: 'Reconcile' }]"
    >
      <button
        *hasPermission="setupPerm"
        uiButton
        icon="plus"
        [loading]="opening()"
        (click)="start()"
      >
        Reconcile
      </button>
    </ui-page-header>
    <app-accounts-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load reconciliations"
          [description]="err"
        >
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
          icon="landmark"
          title="No reconciliations yet"
          description="Start one when a bank statement arrives."
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <ul class="divide-y divide-border">
          @for (r of items(); track r.id) {
            <li>
              <a
                class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-surface-2"
                [routerLink]="['/accounts/reconcile', r.id]"
                [attr.data-testid]="'recon-' + r.account_code + '-' + r.statement_date"
              >
                <div class="min-w-0">
                  <p class="font-medium text-fg">{{ r.account_code }} · {{ r.account_name }}</p>
                  <p class="text-xs text-fg-muted">
                    Statement {{ r.statement_date | date: 'd MMM y' }} · {{ r.cleared_count }}
                    cleared
                  </p>
                </div>
                <div class="flex items-center gap-3">
                  <span class="text-fg tabular-nums">{{ r.statement_balance_minor | money }}</span>
                  <ui-badge [tone]="r.status === 'open' ? 'warning' : 'success'">
                    {{ r.status === 'open' ? 'In progress' : 'Reconciled' }}
                  </ui-badge>
                </div>
              </a>
            </li>
          }
        </ul>
      </ui-card>
    }
  `,
})
export class ReconcilePage {
  private readonly api = inject(AccountsApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly setupPerm = SETUP;
  protected readonly items = signal<Reconciliation[]>([]);
  protected readonly loading = signal(true);
  protected readonly opening = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.items.set(await firstValueFrom(this.api.reconciliations()));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    } finally {
      this.loading.set(false);
    }
  }

  protected async start(): Promise<void> {
    this.opening.set(true);
    let chart;
    try {
      chart = await firstValueFrom(this.api.chart());
    } catch (e) {
      this.toast.error('Couldn’t load accounts', toProblem(e).detail);
      return;
    } finally {
      this.opening.set(false);
    }
    this.drawer
      .open<ReconciliationDetail, ReconcileDrawerData, ReconcileDrawer>(ReconcileDrawer, {
        accounts: chart
          .filter((a) => a.money_kind && a.is_active)
          .map((a) => ({ id: a.id, name: `${a.code} · ${a.name}` })),
        save: (input) => firstValueFrom(this.api.startReconciliation(input)),
      })
      .closed.subscribe((r) => {
        if (r) void this.router.navigate(['/accounts/reconcile', r.id]);
      });
  }
}
