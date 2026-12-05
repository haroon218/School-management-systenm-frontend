import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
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
  UiCheckbox,
  UiEmptyState,
  UiPageHeader,
  UiSkeleton,
} from '../../../shared/ui';
import { AccountsNav, SETUP } from '../components/accounts-nav';
import { ReconcileDrawer, type ReconcileDrawerData } from '../components/reconcile.drawer';
import { AccountsApi } from '../data-access/accounts.api';
import { SOURCE_LABEL } from '../data-access/accounts.models';
import {
  REPORT_ERRORS,
  type ReconLine,
  type ReconciliationDetail,
} from '../data-access/reports.models';

/** `/accounts/reconcile/:id` — tick the entries that appear on the statement until the difference is zero. */
@Component({
  selector: 'app-reconciliation-page',
  imports: [
    AccountsNav,
    DatePipe,
    HasPermissionDirective,
    MoneyPipe,
    UiBadge,
    UiButton,
    UiCard,
    UiCheckbox,
    UiEmptyState,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      [title]="r() ? r()!.account_code + ' · ' + r()!.account_name : 'Reconciliation'"
      [description]="r() ? 'Statement of ' + (r()!.statement_date | date: 'd MMM y') : ''"
      [breadcrumbs]="[
        { label: 'Accounts', link: '/accounts' },
        { label: 'Reconcile', link: '/accounts/reconcile' },
        { label: r()?.account_name ?? 'Reconciliation' },
      ]"
    >
      @if (r()?.status === 'open') {
        <ng-container *hasPermission="setupPerm">
          <button
            uiButton
            variant="ghost"
            icon="trash"
            [loading]="busy() === 'delete'"
            (click)="discard()"
          >
            Discard
          </button>
          <button uiButton variant="outline" icon="pencil" (click)="editStatement()">
            Edit statement
          </button>
          <button
            uiButton
            icon="check"
            [disabled]="r()!.difference_minor !== 0 || !!busy()"
            [loading]="busy() === 'complete'"
            (click)="complete()"
          >
            Complete
          </button>
        </ng-container>
      }
    </ui-page-header>
    <app-accounts-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load the reconciliation"
          [description]="err"
        >
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!r()) {
      <ui-card
        ><div class="flex flex-col gap-2">
          <ui-skeleton class="h-16" /><ui-skeleton class="h-48" /></div
      ></ui-card>
    } @else {
      @let x = r()!;
      <ui-card class="mb-4">
        <dl class="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt class="text-fg-muted">Opening</dt>
            <dd class="mt-0.5 font-medium text-fg tabular-nums">
              {{ x.opening_balance_minor | money }}
            </dd>
          </div>
          <div>
            <dt class="text-fg-muted">Cleared in</dt>
            <dd class="mt-0.5 font-medium text-fg tabular-nums">
              {{ x.cleared_debit_minor | money }}
            </dd>
          </div>
          <div>
            <dt class="text-fg-muted">Cleared out</dt>
            <dd class="mt-0.5 font-medium text-fg tabular-nums">
              {{ x.cleared_credit_minor | money }}
            </dd>
          </div>
          <div>
            <dt class="text-fg-muted">Cleared balance</dt>
            <dd class="mt-0.5 font-medium text-fg tabular-nums" data-testid="cleared-balance">
              {{ x.cleared_balance_minor | money }}
            </dd>
          </div>
          <div>
            <dt class="text-fg-muted">Statement</dt>
            <dd class="mt-0.5 font-medium text-fg tabular-nums">
              {{ x.statement_balance_minor | money }}
            </dd>
          </div>
          <div>
            <dt class="text-fg-muted">Difference</dt>
            <dd
              class="mt-0.5 font-semibold tabular-nums"
              [class]="x.difference_minor ? 'text-danger' : 'text-success'"
              data-testid="difference"
            >
              {{ x.difference_minor | money }}
            </dd>
          </div>
        </dl>
        @if (x.status === 'completed') {
          <ui-badge class="mt-4" tone="success">
            Reconciled {{ x.completed_at | date: 'd MMM y' }}
          </ui-badge>
        } @else if (!x.difference_minor) {
          <p class="mt-4 text-sm text-success">Balanced. Complete to lock these lines.</p>
        } @else {
          <p class="mt-4 text-sm text-fg-muted">
            Tick each entry that appears on the statement.
            {{ x.uncleared_debit_minor | money }} in and {{ x.uncleared_credit_minor | money }} out
            are still unticked.
          </p>
        }
      </ui-card>

      @if (!x.lines.length) {
        <ui-card>
          <ui-empty-state
            icon="inbox"
            title="Nothing to match"
            description="There are no posted entries on this account up to the statement date."
          />
        </ui-card>
      } @else {
        <ui-card flush>
          <p class="border-b border-border px-4 py-2 text-sm text-fg-muted" data-testid="ticked">
            {{ x.cleared_count }} of {{ x.lines.length }} lines ticked
          </p>
          @if (x.truncated) {
            <p class="border-b border-border px-4 py-2 text-xs text-fg-muted">
              Showing the first lines only. Complete this statement, then start the next.
            </p>
          }
          <div class="overflow-x-auto">
            <table class="w-full text-sm" aria-label="Statement lines">
              <thead class="border-b border-border text-xs text-fg-muted">
                <tr>
                  <th scope="col" class="w-10 px-4 py-2"><span class="sr-only">Cleared</span></th>
                  <th scope="col" class="px-4 py-2 text-left font-medium">Date</th>
                  <th scope="col" class="px-4 py-2 text-left font-medium">Entry</th>
                  <th scope="col" class="px-4 py-2 text-right font-medium">In</th>
                  <th scope="col" class="px-4 py-2 text-right font-medium">Out</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-border">
                @for (l of x.lines; track l.id) {
                  <tr [class.bg-surface-2]="l.cleared" [attr.data-line]="l.number">
                    <td class="px-4 py-2">
                      <input
                        type="checkbox"
                        uiCheckbox
                        [attr.aria-label]="'Cleared: ' + (l.number ?? l.date)"
                        [checked]="l.cleared"
                        [disabled]="!editable() || x.status !== 'open' || !!busy()"
                        (change)="toggle(l)"
                      />
                    </td>
                    <td class="px-4 py-2 whitespace-nowrap text-fg">
                      {{ l.date | date: 'd MMM y' }}
                    </td>
                    <td class="px-4 py-2">
                      <span class="text-fg">{{ l.number ?? 'Unnumbered' }}</span>
                      <span class="text-fg-muted"> · {{ label[l.source_type] }}</span>
                      @if (l.memo) {
                        <span class="block text-xs text-fg-muted">{{ l.memo }}</span>
                      }
                    </td>
                    <td class="px-4 py-2 text-right tabular-nums">
                      {{ l.debit_minor ? (l.debit_minor | money) : '' }}
                    </td>
                    <td class="px-4 py-2 text-right tabular-nums">
                      {{ l.credit_minor ? (l.credit_minor | money) : '' }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </ui-card>
      }
    }
  `,
})
export class ReconciliationPage {
  readonly id = input.required<string>();
  private readonly api = inject(AccountsApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  protected readonly setupPerm = SETUP;
  protected readonly label = SOURCE_LABEL;
  protected readonly editable = () => this.auth.canAny(SETUP);
  protected readonly r = signal<ReconciliationDetail | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.id();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.r.set(null);
    try {
      this.r.set(await firstValueFrom(this.api.reconciliation(this.id())));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async toggle(l: ReconLine): Promise<void> {
    if (this.busy()) return;
    this.busy.set('tick');
    try {
      this.r.set(
        await firstValueFrom(
          this.api.tickReconciliation(
            this.id(),
            l.cleared ? { unclear: [l.id] } : { clear: [l.id] },
          ),
        ),
      );
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t update the line', REPORT_ERRORS[p.code] ?? p.detail);
      void this.load();
    } finally {
      this.busy.set(null);
    }
  }

  protected editStatement(): void {
    const recon = this.r();
    if (!recon) return;
    this.drawer
      .open<ReconciliationDetail, ReconcileDrawerData, ReconcileDrawer>(ReconcileDrawer, {
        accounts: [],
        recon,
        save: (input) => firstValueFrom(this.api.updateReconciliation(recon.id, input)),
      })
      .closed.subscribe((x) => {
        if (!x) return;
        this.r.set(x);
        this.toast.success('Statement updated');
      });
  }

  protected async complete(): Promise<void> {
    this.busy.set('complete');
    try {
      this.r.set(await firstValueFrom(this.api.completeReconciliation(this.id())));
      this.toast.success('Reconciliation completed');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t complete', REPORT_ERRORS[p.code] ?? p.detail);
    } finally {
      this.busy.set(null);
    }
  }

  protected async discard(): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: 'Discard this reconciliation?',
      message: 'The ticks are removed. You can start again from the statement.',
      confirmText: 'Discard',
      tone: 'danger',
    });
    if (!ok) return;
    this.busy.set('delete');
    try {
      await firstValueFrom(this.api.deleteReconciliation(this.id()));
      this.toast.success('Reconciliation discarded');
      void this.router.navigateByUrl('/accounts/reconcile');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t discard', REPORT_ERRORS[p.code] ?? p.detail);
    } finally {
      this.busy.set(null);
    }
  }
}
