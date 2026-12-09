import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, type Observable } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { ApprovalProgress } from '../../../shared/approvals/approval-progress';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { DialogService } from '../../../shared/ui/dialog/dialog';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import {
  EXPENSE_ERRORS,
  billState,
  type Bill,
  type BillAction,
  type BillPaymentInput,
  type MoneyAccount,
} from '../data-access/expenses.models';
import { EXPENSE, EXPENSE_APPROVE, EXPENSE_DRAFT } from './../data-access/accounts.perms';
import { problemMessage } from '../../../core/http/problem';

export interface BillDrawerData {
  load: () => Observable<Bill>;
  act: (action: BillAction, reason?: string) => Observable<Bill>;
  pay: (input: BillPaymentInput) => Observable<Bill>;
  voidPayment: (paymentId: string) => Observable<Bill>;
  remove: () => Observable<void>;
  /** Active bank and cash accounts to pay from. */
  moneyAccounts: () => Observable<MoneyAccount[]>;
}

/** 'edit' asks the page to open the bill form; 'changed' to reload. */
export type BillDrawerResult = 'edit' | 'changed' | undefined;

/** A bill with its lines, approval trail and payments, and the actions its status allows. */
@Component({
  selector: 'app-bill-drawer',
  imports: [
    ApprovalProgress,
    DatePipe,
    FormsModule,
    HasPermissionDirective,
    MoneyPipe,
    UiBadge,
    UiButton,
    UiDatePicker,
    UiDrawerShell,
    UiEmptyState,
    UiFormField,
    UiInput,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="b() ? 'Bill ' + b()!.number : 'Bill'"
      [description]="b() ? (b()!.vendor_name ?? 'No vendor') + ' · ' + b()!.branch_name : undefined"
    >
      @if (error(); as err) {
        <ui-empty-state icon="circle-alert" title="Couldn't load the bill" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      } @else if (!b()) {
        <div class="flex flex-col gap-3">
          <ui-skeleton class="h-16" /><ui-skeleton class="h-40" />
        </div>
      } @else {
        @let e = b()!;
        <div class="mb-4 flex flex-wrap items-center gap-2">
          <ui-badge [tone]="state(e).tone" data-testid="bill-status">{{ state(e).label }}</ui-badge>
          <span class="text-sm text-fg-muted"
            >{{ e.bill_date | date: 'd MMM y'
            }}{{ e.due_date ? ' · due ' + (e.due_date | date: 'd MMM y') : '' }}</span
          >
        </div>
        @if (e.memo || e.reference) {
          <p class="mb-4 text-sm text-fg">
            {{ e.memo }}{{ e.memo && e.reference ? ' · ' : ''
            }}{{ e.reference ? 'Ref ' + e.reference : '' }}
          </p>
        }
        <app-approval-progress
          type="bill"
          [subjectId]="e.id"
          [version]="e.status"
          class="mb-4 block"
        />
        @if (e.status === 'rejected' && e.reject_reason) {
          <p class="mb-4 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
            Rejected by {{ e.decided_by_name }}: {{ e.reject_reason }}
          </p>
        }
        <div class="overflow-x-auto rounded-md border border-border">
          <table class="w-full text-sm">
            <thead class="bg-surface-2 text-xs text-fg-muted">
              <tr>
                <th scope="col" class="px-3 py-2 text-left font-medium">Account</th>
                <th scope="col" class="px-3 py-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (l of e.lines; track l.line_no) {
                <tr>
                  <td class="px-3 py-2">
                    <span class="block text-fg">{{ l.account_code }} · {{ l.account_name }}</span>
                    @if (l.description) {
                      <span class="block text-xs text-fg-muted">{{ l.description }}</span>
                    }
                  </td>
                  <td class="px-3 py-2 text-right tabular-nums">{{ l.amount_minor | money }}</td>
                </tr>
              }
            </tbody>
            <tfoot class="border-t border-border font-medium text-fg">
              <tr>
                <td class="px-3 py-2">Total</td>
                <td class="px-3 py-2 text-right tabular-nums">{{ e.total_minor | money }}</td>
              </tr>
              @if (e.status === 'approved') {
                <tr>
                  <td class="px-3 py-2 font-normal text-fg-muted">Paid</td>
                  <td class="px-3 py-2 text-right font-normal tabular-nums">
                    {{ e.paid_minor | money }}
                  </td>
                </tr>
                <tr>
                  <td class="px-3 py-2">Still due</td>
                  <td class="px-3 py-2 text-right tabular-nums" data-testid="bill-due">
                    {{ e.due_minor | money }}
                  </td>
                </tr>
              }
            </tfoot>
          </table>
        </div>

        @if (e.payments.length) {
          <h3 class="mt-5 mb-2 text-sm font-medium text-fg">Payments</h3>
          <ul class="divide-y divide-border rounded-md border border-border text-sm">
            @for (p of e.payments; track p.id) {
              <li class="flex items-center justify-between gap-3 px-3 py-2">
                <div class="min-w-0">
                  <span class="block text-fg" [class.line-through]="p.status === 'void'"
                    >{{ p.amount_minor | money }} from {{ p.money_account_name }}</span
                  >
                  <span class="block text-xs text-fg-muted"
                    >{{ p.paid_on | date: 'd MMM y' }}{{ p.reference ? ' · ' + p.reference : ''
                    }}{{ p.journal_number ? ' · ' + p.journal_number : ''
                    }}{{ p.status === 'void' ? ' · void' : '' }}</span
                  >
                </div>
                @if (p.status === 'posted') {
                  <button
                    *hasPermission="approvePerm"
                    uiButton
                    variant="ghost"
                    size="sm"
                    type="button"
                    class="text-danger"
                    [loading]="busy() === 'void-' + p.id"
                    [attr.aria-label]="'Void payment of ' + fromMinor(p.amount_minor)"
                    (click)="voidPayment(p.id)"
                  >
                    Void
                  </button>
                }
              </li>
            }
          </ul>
        }

        @if (paying()) {
          <form
            class="mt-5 flex flex-col gap-3 rounded-md border border-border p-3"
            novalidate
            (submit)="$event.preventDefault(); pay()"
          >
            <h3 class="text-sm font-medium text-fg">Record a payment</h3>
            <ui-form-field label="Pay from" for="p-from" required>
              <select uiSelect id="p-from" name="from" [(ngModel)]="payFrom">
                @for (m of money(); track m.id) {
                  <option [value]="m.id">{{ m.name }} ({{ m.balance_minor | money }})</option>
                }
              </select>
            </ui-form-field>
            <div class="grid gap-3 sm:grid-cols-2">
              <ui-form-field label="Amount" for="p-amount" required>
                <input
                  uiInput
                  id="p-amount"
                  name="amount"
                  inputmode="decimal"
                  [(ngModel)]="payAmount"
                />
              </ui-form-field>
              <ui-form-field label="Paid on" for="p-date" required>
                <ui-date-picker id="p-date" name="date" [(ngModel)]="payOn" />
              </ui-form-field>
            </div>
            <ui-form-field label="Cheque or transfer ref." for="p-ref">
              <input uiInput id="p-ref" name="ref" maxlength="60" [(ngModel)]="payRef" />
            </ui-form-field>
          </form>
        }

        <dl class="mt-4 grid gap-2 text-sm">
          <div class="flex justify-between gap-3">
            <dt class="text-fg-muted">Recorded by</dt>
            <dd class="text-fg">
              {{ e.created_by_name || 'System' }}, {{ e.created_at | date: 'd MMM y, h:mm a' }}
            </dd>
          </div>
          @if (e.status === 'approved' || e.status === 'void') {
            <div class="flex justify-between gap-3">
              <dt class="text-fg-muted">Approved</dt>
              <dd class="text-fg">
                {{ e.decided_at | date: 'd MMM y' }} by {{ e.decided_by_name }}
                {{ e.journal_number ? '· ' + e.journal_number : '' }}
              </dd>
            </div>
          }
        </dl>
        @if (rejecting()) {
          <div class="mt-4">
            <ui-form-field label="Why is it rejected?" for="b-reason" required>
              <textarea uiInput id="b-reason" maxlength="500" [(ngModel)]="reason"></textarea>
            </ui-form-field>
          </div>
        }
      }
      <div drawer-footer>
        <button
          uiButton
          variant="ghost"
          type="button"
          class="mr-auto"
          (click)="ref.close(changed ? 'changed' : undefined)"
        >
          Close
        </button>
        @if (b(); as e) {
          @if (paying()) {
            <button uiButton variant="ghost" type="button" (click)="paying.set(false)">Back</button>
            <button uiButton type="button" [loading]="busy() === 'pay'" (click)="pay()">
              Save payment
            </button>
          } @else if (rejecting()) {
            <button uiButton variant="ghost" type="button" (click)="rejecting.set(false)">
              Back
            </button>
            <button
              uiButton
              variant="danger"
              type="button"
              [loading]="busy() === 'reject'"
              (click)="reject()"
            >
              Reject bill
            </button>
          } @else {
            @if (e.status === 'draft' || e.status === 'rejected') {
              <button
                *hasPermission="draftPerm"
                uiButton
                variant="ghost"
                type="button"
                class="text-danger"
                [loading]="busy() === 'delete'"
                (click)="remove()"
              >
                Delete
              </button>
            }
            @if (e.status === 'draft' || e.status === 'pending' || e.status === 'rejected') {
              <button
                *hasPermission="draftPerm"
                uiButton
                variant="outline"
                type="button"
                icon="pencil"
                (click)="ref.close('edit')"
              >
                Edit
              </button>
            }
            @if (e.status === 'draft') {
              <button
                *hasPermission="draftPerm"
                uiButton
                type="button"
                icon="send"
                [loading]="busy() === 'submit'"
                (click)="act('submit')"
              >
                Submit
              </button>
            }
            @if (e.status === 'pending') {
              <button
                *hasPermission="approvePerm"
                uiButton
                variant="outline"
                type="button"
                (click)="rejecting.set(true)"
              >
                Reject
              </button>
              <button
                *hasPermission="approvePerm"
                uiButton
                type="button"
                icon="check"
                [loading]="busy() === 'approve'"
                (click)="act('approve')"
              >
                Approve and post
              </button>
            }
            @if (e.status === 'approved' && e.paid_minor === 0) {
              <button
                *hasPermission="approvePerm"
                uiButton
                variant="ghost"
                type="button"
                class="text-danger"
                [loading]="busy() === 'void'"
                (click)="voidBill()"
              >
                Void bill
              </button>
            }
            @if (e.status === 'approved' && e.due_minor > 0) {
              <button
                *hasPermission="payPerm"
                uiButton
                type="button"
                icon="wallet"
                [loading]="busy() === 'open-pay'"
                (click)="startPay()"
              >
                Record payment
              </button>
            }
          }
        }
      </div>
    </ui-drawer-shell>
  `,
})
export class BillDrawer {
  protected readonly data = inject<BillDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<BillDrawerResult>>(DialogRef);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly state = billState;
  protected readonly fromMinor = fromMinor;
  protected readonly draftPerm = EXPENSE_DRAFT;
  protected readonly approvePerm = EXPENSE_APPROVE;
  protected readonly payPerm = EXPENSE;
  protected readonly b = signal<Bill | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal<string | null>(null);
  protected readonly rejecting = signal(false);
  protected readonly paying = signal(false);
  protected readonly money = signal<MoneyAccount[]>([]);
  protected reason = '';
  protected payFrom = '';
  protected payAmount = '';
  protected payOn: string | null = todayIso();
  protected payRef = '';
  protected changed = false;

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.error.set(null);
    try {
      this.b.set(await firstValueFrom(this.data.load()));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  private async run(kind: string, fn: () => Promise<void>, done: string, what = 'update the bill') {
    this.busy.set(kind);
    try {
      await fn();
      this.changed = true;
      this.toast.success(done);
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t ' + what, problemMessage(p, { codes: EXPENSE_ERRORS }));
    } finally {
      this.busy.set(null);
    }
  }

  protected act(action: 'submit' | 'approve'): Promise<void> {
    return this.run(
      action,
      async () => this.b.set(await firstValueFrom(this.data.act(action))),
      action === 'submit' ? 'Sent for approval' : 'Bill approved and posted',
    );
  }

  protected async reject(): Promise<void> {
    if (!this.reason.trim()) {
      this.toast.error('Say why it’s rejected');
      return;
    }
    await this.run(
      'reject',
      async () => {
        this.b.set(await firstValueFrom(this.data.act('reject', this.reason.trim())));
        this.rejecting.set(false);
      },
      'Bill rejected',
    );
  }

  protected async voidBill(): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: 'Void this bill?',
      message: 'Its posting is reversed today. The bill stays on record as void.',
      confirmText: 'Void bill',
      tone: 'danger',
    });
    if (!ok) return;
    await this.run(
      'void',
      async () => this.b.set(await firstValueFrom(this.data.act('void'))),
      'Bill voided',
    );
  }

  protected async startPay(): Promise<void> {
    this.busy.set('open-pay');
    try {
      const rows = (await firstValueFrom(this.data.moneyAccounts())).filter((m) => m.is_active);
      this.money.set(rows);
      this.payFrom = rows.find((m) => m.kind === 'bank')?.id ?? rows[0]?.id ?? '';
      this.payAmount = fromMinor(this.b()!.due_minor);
      this.payOn = todayIso();
      this.payRef = '';
      this.paying.set(true);
    } catch (e) {
      this.toast.error('Couldn’t load bank and cash accounts', toProblem(e).detail);
    } finally {
      this.busy.set(null);
    }
  }

  protected async pay(): Promise<void> {
    const amount = toMinor(this.payAmount);
    if (!amount) return void this.toast.error('Enter an amount above zero');
    if (amount > this.b()!.due_minor) return void this.toast.error('That’s more than is still due');
    if (!this.payFrom || !this.payOn) return void this.toast.error('Choose an account and a date');
    await this.run(
      'pay',
      async () => {
        this.b.set(
          await firstValueFrom(
            this.data.pay({
              money_account_id: this.payFrom,
              paid_on: this.payOn!,
              amount_minor: amount,
              reference: this.payRef.trim() || undefined,
            }),
          ),
        );
        this.paying.set(false);
      },
      'Payment recorded',
      'record the payment',
    );
  }

  protected async voidPayment(id: string): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: 'Void this payment?',
      message: 'Its posting is reversed today and the amount is due on the bill again.',
      confirmText: 'Void payment',
      tone: 'danger',
    });
    if (!ok) return;
    await this.run(
      'void-' + id,
      async () => this.b.set(await firstValueFrom(this.data.voidPayment(id))),
      'Payment voided',
      'void the payment',
    );
  }

  protected async remove(): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: 'Delete this bill?',
      message: 'The unapproved bill is removed.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    this.busy.set('delete');
    try {
      await firstValueFrom(this.data.remove());
      this.toast.success('Bill deleted');
      this.ref.close('changed');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t delete the bill', EXPENSE_ERRORS[p.code] ?? p.detail);
    } finally {
      this.busy.set(null);
    }
  }
}
