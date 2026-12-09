import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, type Observable } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { DialogService } from '../../../shared/ui/dialog/dialog';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { formatDate, todayIso } from '../../../shared/ui/date-picker/date-utils';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import {
  CLAIM_CATEGORY_LABEL,
  CLAIM_ERRORS,
  CLAIM_STATE,
  claimProgress,
  type Claim,
  type ClaimDecision,
  type ClaimPayment,
  type ClaimPayVia,
  type ReceiptLink,
} from '../data-access/payroll.models';
import { CLAIM_APPROVE, CLAIM_MANAGE } from '../data-access/payroll.perms';

export interface ClaimDrawerData {
  load: () => Observable<Claim>;
  receipt: (fileId: string) => Observable<ReceiptLink>;
  /** Managers: approve or reject a waiting claim. */
  decide?: (input: ClaimDecision) => Observable<Claim>;
  /** Managers: pay an approved claim from Accounts. */
  pay?: (input: ClaimPayment) => Observable<Claim>;
  /** Self-service: withdraw a claim no one has decided. */
  withdraw?: () => Observable<Claim>;
}

type Mode = 'view' | 'approve' | 'reject' | 'pay';

/** One expense claim: what was spent, its receipts, where it stands and, for managers, the decision or payout. */
@Component({
  selector: 'app-claim-drawer',
  imports: [
    FormsModule,
    HasPermissionDirective,
    MoneyPipe,
    UiBadge,
    UiButton,
    UiDatePicker,
    UiDrawerShell,
    UiEmptyState,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="claim()?.title ?? 'Expense claim'"
      [description]="claim() ? claim()!.employee_name + ' · ' + claim()!.employee_code : undefined"
    >
      @if (loadError(); as err) {
        <ui-empty-state icon="circle-alert" title="Couldn't load the claim" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      } @else if (!claim()) {
        <div class="flex flex-col gap-3">
          <ui-skeleton class="h-24" /><ui-skeleton class="h-32" />
        </div>
      } @else {
        @let c = claim()!;
        @if (error(); as err) {
          <div
            role="alert"
            class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
          >
            <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
          </div>
        }
        <div class="mb-4 flex flex-wrap items-center gap-2">
          <ui-badge [tone]="state[c.state].tone" data-testid="claim-state">{{
            state[c.state].label
          }}</ui-badge>
          <span class="text-sm text-fg-muted" data-testid="claim-progress">{{ progress() }}</span>
        </div>
        <dl class="mb-5 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt class="text-xs text-fg-muted">Claimed</dt>
            <dd class="font-semibold text-fg tabular-nums">{{ c.amount_minor | money }}</dd>
          </div>
          @if (c.approved_minor !== null) {
            <div>
              <dt class="text-xs text-fg-muted">Approved</dt>
              <dd class="font-semibold text-fg tabular-nums" data-testid="claim-approved">
                {{ c.approved_minor | money }}
              </dd>
            </div>
          }
          <div>
            <dt class="text-xs text-fg-muted">Spent on</dt>
            <dd class="text-fg">{{ date(c.expense_date) }}</dd>
          </div>
          <div>
            <dt class="text-xs text-fg-muted">Category</dt>
            <dd class="text-fg">{{ category[c.category] }}</dd>
          </div>
          @if (c.pay_via) {
            <div>
              <dt class="text-xs text-fg-muted">Paid</dt>
              <dd class="text-fg">{{ c.pay_via === 'payroll' ? 'With salary' : 'By Accounts' }}</dd>
            </div>
          }
          @if (c.paid_on) {
            <div>
              <dt class="text-xs text-fg-muted">Paid on</dt>
              <dd class="text-fg">
                {{ date(c.paid_on) }}{{ c.payment_ref ? ' · ' + c.payment_ref : '' }}
              </dd>
            </div>
          }
        </dl>
        @if (c.note) {
          <p class="mb-4 rounded-md bg-surface-2 px-3 py-2 text-sm text-fg">{{ c.note }}</p>
        }
        @if (c.decision_note) {
          <p class="mb-4 text-sm text-fg-muted" data-testid="claim-decision-note">
            <span class="font-medium text-fg">Decision note:</span> {{ c.decision_note }}
          </p>
        }

        <h3 class="mb-2 text-sm font-medium text-fg">Receipts</h3>
        <ul
          class="mb-5 divide-y divide-border rounded-md border border-border text-sm"
          data-testid="claim-receipts"
        >
          @for (r of c.receipts ?? []; track r.file_id) {
            <li class="flex items-center justify-between gap-3 px-3 py-2">
              <span class="flex min-w-0 items-center gap-2 text-fg">
                <ui-icon name="file-text" [size]="16" class="shrink-0 text-fg-muted" />
                <span class="truncate">{{ r.file_name }}</span>
              </span>
              <button
                uiButton
                size="sm"
                variant="ghost"
                type="button"
                [attr.aria-label]="'Open ' + r.file_name"
                (click)="open(r.file_id)"
              >
                Open
              </button>
            </li>
          } @empty {
            <li class="px-3 py-2 text-fg-muted">No receipts attached.</li>
          }
        </ul>

        @switch (mode()) {
          @case ('approve') {
            <div class="flex flex-col gap-4 rounded-md border border-border p-3">
              <ui-form-field
                label="Amount to approve"
                for="claim-amount"
                required
                [hint]="'Up to ' + fromMinor(c.amount_minor)"
                [error]="amountError()"
              >
                <input
                  uiInput
                  id="claim-amount"
                  inputmode="decimal"
                  [ngModel]="amount()"
                  (ngModelChange)="amount.set($event)"
                />
              </ui-form-field>
              <ui-form-field label="Pay it" for="claim-via">
                <select
                  uiSelect
                  id="claim-via"
                  [ngModel]="payVia()"
                  (ngModelChange)="payVia.set($event)"
                >
                  <option value="payroll">With the next salary</option>
                  <option value="accounts">From Accounts now</option>
                </select>
              </ui-form-field>
              <ui-form-field label="Note" for="claim-note">
                <input uiInput id="claim-note" maxlength="500" [(ngModel)]="note" />
              </ui-form-field>
            </div>
          }
          @case ('reject') {
            <ui-form-field
              label="Why is it rejected?"
              for="claim-reason"
              required
              [error]="tried() && !note.trim() ? 'Say why the claim is rejected.' : null"
            >
              <textarea uiInput id="claim-reason" rows="3" maxlength="500" [(ngModel)]="note">
              </textarea>
            </ui-form-field>
          }
          @case ('pay') {
            <div class="flex flex-col gap-4 rounded-md border border-border p-3">
              <p class="text-sm text-fg">
                Pay {{ c.approved_minor ?? c.amount_minor | money }} to {{ c.employee_name }}.
              </p>
              <ui-form-field
                label="Paid on"
                for="claim-paid-on"
                required
                [error]="tried() && !paidOn() ? 'Pick a date.' : null"
              >
                <ui-date-picker
                  id="claim-paid-on"
                  [ngModel]="paidOn()"
                  (ngModelChange)="paidOn.set($event)"
                />
              </ui-form-field>
              <ui-form-field label="Paid from" for="claim-mode">
                <select uiSelect id="claim-mode" [(ngModel)]="payMode">
                  <option value="bank">Bank transfer</option>
                  <option value="cash">Cash</option>
                </select>
              </ui-form-field>
              <ui-form-field label="Reference" for="claim-ref" hint="Voucher or transfer number">
                <input uiInput id="claim-ref" maxlength="120" [(ngModel)]="reference" />
              </ui-form-field>
            </div>
          }
        }
      }
      <div drawer-footer>
        @if (mode() === 'view') {
          <button uiButton variant="ghost" type="button" (click)="ref.close(changed)">Close</button>
          @if (claim(); as c) {
            @if (data.withdraw && c.state === 'submitted') {
              <button
                uiButton
                variant="outline"
                type="button"
                [loading]="busy()"
                (click)="withdraw()"
              >
                Withdraw
              </button>
            }
            @if (data.decide && c.state === 'submitted') {
              <ng-container *hasPermission="approvePerm">
                <button uiButton variant="outline" type="button" (click)="start('reject')">
                  Reject
                </button>
                <button uiButton type="button" (click)="start('approve')">Approve</button>
              </ng-container>
            }
            @if (data.pay && c.state === 'approved') {
              <button *hasPermission="managePerm" uiButton type="button" (click)="start('pay')">
                Pay from Accounts
              </button>
            }
          }
        } @else {
          <button uiButton variant="ghost" type="button" (click)="mode.set('view')">Back</button>
          <button
            uiButton
            type="button"
            [variant]="mode() === 'reject' ? 'danger' : 'primary'"
            [loading]="busy()"
            (click)="confirm()"
          >
            {{
              mode() === 'approve' ? 'Approve' : mode() === 'reject' ? 'Reject' : 'Record payment'
            }}
          </button>
        }
      </div>
    </ui-drawer-shell>
  `,
})
export class ClaimDrawer {
  protected readonly data = inject<ClaimDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly state = CLAIM_STATE;
  protected readonly category = CLAIM_CATEGORY_LABEL;
  protected readonly approvePerm = CLAIM_APPROVE;
  protected readonly managePerm = CLAIM_MANAGE;
  protected readonly fromMinor = fromMinor;
  protected readonly claim = signal<Claim | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly mode = signal<Mode>('view');
  protected readonly busy = signal(false);
  protected readonly tried = signal(false);
  protected readonly amount = signal('');
  protected readonly payVia = signal<ClaimPayVia>('payroll');
  protected readonly paidOn = signal(todayIso());
  protected payMode: 'bank' | 'cash' = 'bank';
  protected reference = '';
  protected note = '';
  protected changed = false;
  protected readonly progress = computed(() => {
    const c = this.claim();
    return c ? claimProgress(c) : '';
  });
  protected readonly amountError = computed(() => {
    const c = this.claim();
    if (!c || !this.tried()) return null;
    const v = toMinor(this.amount());
    if (!v) return 'Enter an amount above zero.';
    return v > c.amount_minor ? 'You can’t approve more than was claimed.' : null;
  });

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.loadError.set(null);
    this.claim.set(null);
    try {
      this.claim.set(await firstValueFrom(this.data.load()));
    } catch (e) {
      this.loadError.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected date(iso: string): string {
    return formatDate(iso.slice(0, 10));
  }

  protected start(m: Mode): void {
    const c = this.claim()!;
    this.error.set(null);
    this.tried.set(false);
    this.note = '';
    this.amount.set(fromMinor(c.approved_minor ?? c.amount_minor));
    this.mode.set(m);
  }

  protected async open(fileId: string): Promise<void> {
    try {
      const link = await firstValueFrom(this.data.receipt(fileId));
      if (link.url) window.open(link.url, '_blank', 'noopener');
      else this.toast.success('Receipt', `${link.file_name} (demo files can’t be opened).`);
    } catch (e) {
      this.toast.error('Couldn’t open the receipt', toProblem(e).detail);
    }
  }

  protected async withdraw(): Promise<void> {
    const ok = await this.dialog.confirm({
      title: 'Withdraw this claim?',
      message: 'It won’t be considered. You can submit a new claim later.',
      confirmText: 'Withdraw',
      tone: 'danger',
    });
    if (ok) await this.run(() => this.data.withdraw!(), 'Claim withdrawn');
  }

  protected async confirm(): Promise<void> {
    this.tried.set(true);
    const m = this.mode();
    if (m === 'approve') {
      if (this.amountError()) return;
      await this.run(
        () =>
          this.data.decide!({
            approve: true,
            approved_minor: toMinor(this.amount())!,
            pay_via: this.payVia(),
            note: this.note.trim() || undefined,
          }),
        'Claim approved',
      );
    } else if (m === 'reject') {
      if (!this.note.trim()) return;
      await this.run(
        () => this.data.decide!({ approve: false, note: this.note.trim() }),
        'Claim rejected',
      );
    } else if (m === 'pay') {
      if (!this.paidOn()) return;
      await this.run(
        () =>
          this.data.pay!({
            paid_on: this.paidOn(),
            mode: this.payMode,
            reference: this.reference.trim() || undefined,
          }),
        'Claim paid',
      );
    }
  }

  private async run(call: () => Observable<Claim>, done: string): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      const c = await firstValueFrom(call());
      this.claim.set(c);
      this.changed = true;
      this.mode.set('view');
      this.toast.success(done);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(CLAIM_ERRORS[p.code] ?? p.detail ?? 'Couldn’t save. Try again.');
    } finally {
      this.busy.set(false);
    }
  }
}
