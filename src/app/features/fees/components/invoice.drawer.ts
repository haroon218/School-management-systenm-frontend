import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  UiBadge,
  UiButton,
  UiDrawerShell,
  UiEmptyState,
  UiFormField,
  UiIcon,
  UiInput,
  UiSkeleton,
} from '../../../shared/ui';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import { InvoicesApi } from '../data-access/invoices.api';
import { PaymentsApi } from '../data-access/payments.api';
import { type Payment, modeLabel } from '../data-access/payments.models';
import {
  INVOICE_ERRORS,
  INVOICE_STATUS,
  type Invoice,
  daysLate,
  isOverdue,
  periodText,
  todayIso,
} from '../data-access/invoices.models';
import { problemMessage } from '../../../core/http/problem';

/** A payment with the part of it that went to this invoice. */
type PaymentShare = Pick<
  Payment,
  'id' | 'receipt_no' | 'paid_at' | 'mode' | 'status' | 'amount_minor'
>;

export interface InvoiceDrawerData {
  id: string;
}

type Action = 'void' | 'waive' | null;

/** One invoice: lines with discounts, fines, totals; print challan, void, waive fine. */
@Component({
  selector: 'app-invoice-drawer',
  imports: [
    DatePipe,
    FormsModule,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiDrawerShell,
    UiEmptyState,
    UiFormField,
    UiIcon,
    UiInput,
    UiSkeleton,
  ],
  providers: [MoneyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="inv()?.number ?? 'Invoice'"
      [description]="
        inv()
          ? inv()!.student_name + ' · ' + inv()!.admission_no + ' · ' + text(inv()!.period_label)
          : ''
      "
    >
      @if (loadError(); as le) {
        <ui-empty-state icon="circle-alert" title="Couldn't load the invoice" [description]="le">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      } @else if (!inv()) {
        <ui-skeleton class="h-64" />
      } @else {
        @let i = inv()!;
        @if (error(); as err) {
          <div
            role="alert"
            class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
          >
            <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
          </div>
        }
        <div class="mb-5 flex flex-wrap items-center gap-2">
          <ui-badge [tone]="status[i.status].tone" dot>{{ status[i.status].label }}</ui-badge>
          @if (overdue()) {
            <ui-badge tone="danger"
              >{{ late() }} {{ late() === 1 ? 'day' : 'days' }} overdue</ui-badge
            >
          }
          <span class="text-sm text-fg-muted">
            Issued {{ i.issue_date | date: 'MMM d, y' }} · due {{ i.due_date | date: 'MMM d, y' }}
          </span>
        </div>

        @if (i.status === 'void') {
          <div class="mb-5 rounded-md bg-surface-2 px-3 py-2.5 text-sm text-fg-muted" role="status">
            Voided {{ i.voided_at | date: 'MMM d, y'
            }}{{ i.voided_reason ? ': ' + i.voided_reason : '' }}
          </div>
        }

        <table class="w-full text-sm">
          <caption class="sr-only">
            Charges
          </caption>
          <thead>
            <tr class="border-b border-border text-left text-xs font-medium text-fg-muted">
              <th scope="col" class="py-2">Charge</th>
              <th scope="col" class="py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            @for (l of i.lines; track $index) {
              <tr class="border-b border-border align-top">
                <td class="py-2 pr-3">
                  <p class="text-fg">{{ l.description }}</p>
                  @for (d of l.discount_breakdown; track $index) {
                    <p class="text-xs text-success">− {{ d.amount_minor | money }} {{ d.name }}</p>
                  }
                </td>
                <td class="py-2 text-right tabular-nums">
                  <p class="text-fg">{{ l.gross_minor | money }}</p>
                  @if (l.discount_minor) {
                    <p class="text-xs text-fg-muted">net {{ l.net_minor | money }}</p>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>

        @if (i.fines.length) {
          <h3 class="mt-5 mb-2 text-sm font-semibold text-fg">Fines</h3>
          <ul class="flex flex-col gap-1 text-sm">
            @for (f of i.fines; track f.id) {
              <li class="flex justify-between gap-2">
                <span class="text-fg-muted">
                  {{ f.kind === 'late_fee' ? 'Late fee' : 'Waived' }} ·
                  {{ f.created_at | date: 'MMM d' }}
                  @if (f.reason) {
                    — {{ f.reason }}
                  }
                </span>
                <span class="tabular-nums" [class.text-success]="f.kind === 'waiver'">
                  {{ f.kind === 'waiver' ? '−' : '' }}{{ f.amount_minor | money }}
                </span>
              </li>
            }
          </ul>
        }

        <dl
          class="mt-5 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 rounded-lg bg-surface-2 p-4 text-sm"
        >
          <dt class="text-fg-muted">Charges</dt>
          <dd class="text-right tabular-nums">{{ i.gross_minor | money }}</dd>
          @if (i.discount_minor) {
            <dt class="text-fg-muted">Discounts</dt>
            <dd class="text-right tabular-nums text-success">− {{ i.discount_minor | money }}</dd>
          }
          @if (i.fine_minor) {
            <dt class="text-fg-muted">Fines</dt>
            <dd class="text-right tabular-nums">{{ i.fine_minor | money }}</dd>
          }
          <dt class="font-medium text-fg">Total</dt>
          <dd class="text-right font-medium tabular-nums">{{ i.net_minor | money }}</dd>
          <dt class="text-fg-muted">Paid</dt>
          <dd class="text-right tabular-nums">{{ i.paid_minor | money }}</dd>
          <dt class="border-t border-border pt-1.5 font-semibold text-fg">Balance</dt>
          <dd
            class="border-t border-border pt-1.5 text-right font-semibold tabular-nums"
            [class.text-danger]="overdue()"
          >
            {{ i.balance_minor | money }}
          </dd>
        </dl>

        <section class="mt-5" aria-labelledby="inv-pay-h">
          <h3 id="inv-pay-h" class="mb-2 text-sm font-semibold text-fg">Payments</h3>
          @if (payments() === null) {
            <ui-skeleton class="h-10" />
          } @else if (!payments()!.length) {
            <p class="text-sm text-fg-muted">No payments yet.</p>
          } @else {
            <ul class="divide-y divide-border rounded-lg border border-border text-sm">
              @for (p of payments()!; track p.id) {
                <li class="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-2">
                  <a
                    class="font-medium text-primary-600 hover:underline"
                    [routerLink]="['/fees/payments', p.id, 'receipt']"
                    (click)="ref.close(changed ? i : undefined)"
                    >{{ p.receipt_no }}</a
                  >
                  <span class="text-fg-muted"
                    >{{ p.paid_at | date: 'MMM d, y' }} · {{ modeText(p.mode) }}</span
                  >
                  @if (p.status === 'reversed') {
                    <ui-badge tone="neutral">Reversed</ui-badge>
                  }
                  <span
                    class="ml-auto tabular-nums"
                    [class.line-through]="p.status === 'reversed'"
                    [class.text-fg-subtle]="p.status === 'reversed'"
                    >{{ p.amount_minor | money }}</span
                  >
                </li>
              }
            </ul>
          }
        </section>

        @if (action() === 'void') {
          <form
            class="mt-5 rounded-lg border border-danger/40 p-4"
            (submit)="$event.preventDefault(); doVoid()"
          >
            <ui-form-field
              label="Why void this invoice?"
              for="inv-void"
              required
              hint="The period can then be billed again."
              [error]="formError()"
            >
              <textarea
                uiInput
                id="inv-void"
                name="reason"
                rows="2"
                [(ngModel)]="reason"
              ></textarea>
            </ui-form-field>
            <div class="mt-3 flex justify-end gap-2">
              <button uiButton variant="ghost" type="button" (click)="action.set(null)">
                Cancel
              </button>
              <button uiButton variant="danger" type="submit" [loading]="saving()">
                Void invoice
              </button>
            </div>
          </form>
        }
        @if (action() === 'waive') {
          <form
            class="mt-5 rounded-lg border border-border p-4"
            (submit)="$event.preventDefault(); doWaive()"
          >
            <div class="grid gap-3 sm:grid-cols-[9rem_1fr]">
              <ui-form-field
                label="Amount"
                for="inv-waive-amt"
                required
                [hint]="'Up to ' + money(waivable())"
              >
                <input
                  uiInput
                  id="inv-waive-amt"
                  name="amount"
                  inputmode="decimal"
                  [(ngModel)]="amount"
                />
              </ui-form-field>
              <ui-form-field label="Reason" for="inv-waive-reason" required>
                <input uiInput id="inv-waive-reason" name="reason" [(ngModel)]="reason" />
              </ui-form-field>
            </div>
            @if (formError(); as fe) {
              <p class="mt-2 text-sm text-danger">{{ fe }}</p>
            }
            <div class="mt-3 flex justify-end gap-2">
              <button uiButton variant="ghost" type="button" (click)="action.set(null)">
                Cancel
              </button>
              <button uiButton type="submit" [loading]="saving()">Waive fine</button>
            </div>
          </form>
        }
      }

      <div drawer-footer class="flex w-full flex-wrap items-center gap-2">
        @if (inv(); as i) {
          @if (canVoid && i.status === 'issued' && !action()) {
            <button uiButton variant="ghost" class="text-danger" (click)="start('void')">
              Void
            </button>
          }
          @if (canVoid && waivable() > 0 && !action()) {
            <button uiButton variant="ghost" (click)="start('waive')">Waive fine</button>
          }
          <span class="flex-1"></span>
          @if (canCollect && i.balance_minor > 0 && i.status !== 'void') {
            <a
              uiButton
              variant="outline"
              icon="wallet"
              routerLink="/fees/collect"
              [queryParams]="{ student: i.student_id }"
              (click)="ref.close(changed ? i : undefined)"
            >
              Collect
            </a>
          }
          @if (i.status !== 'void') {
            <a
              uiButton
              variant="outline"
              icon="file-text"
              [routerLink]="['/fees/invoices', i.id, 'challan']"
              (click)="ref.close(changed ? i : undefined)"
            >
              Print challan
            </a>
          }
        }
        <button
          uiButton
          type="button"
          (click)="ref.close(changed ? (inv() ?? undefined) : undefined)"
        >
          Close
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class InvoiceDrawer {
  protected readonly data = inject<InvoiceDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Invoice>>(DialogRef);
  private readonly api = inject(InvoicesApi);
  private readonly moneyPipe = inject(MoneyPipe);
  protected readonly canVoid = inject(AuthService).can('fees.invoice.void');
  protected readonly canCollect = inject(AuthService).can('fees.payment.create');
  private readonly payApi = inject(PaymentsApi);
  /** This invoice's payments with the amount each put on it; null while loading. */
  protected readonly payments = signal<PaymentShare[] | null>(null);
  protected readonly modeText = modeLabel;
  protected readonly status = INVOICE_STATUS;
  protected readonly text = periodText;

  protected readonly inv = signal<Invoice | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly action = signal<Action>(null);
  protected readonly saving = signal(false);
  protected changed = false;
  protected reason = '';
  protected amount = '';

  protected readonly overdue = computed(() => {
    const i = this.inv();
    return !!i && isOverdue(i, todayIso());
  });
  protected readonly late = computed(() =>
    this.inv() ? daysLate(this.inv()!.due_date, todayIso()) : 0,
  );
  /** Only the unpaid part of the fine can be waived. */
  protected readonly waivable = computed(() => {
    const i = this.inv();
    return i && i.status !== 'void' ? Math.min(i.fine_minor, i.balance_minor) : 0;
  });

  constructor() {
    void this.load();
  }

  protected money(minor: number): string {
    return this.moneyPipe.transform(minor);
  }

  async load(): Promise<void> {
    this.loadError.set(null);
    try {
      this.inv.set(await firstValueFrom(this.api.get(this.data.id)));
      void this.loadPayments();
    } catch (e) {
      this.loadError.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  private async loadPayments(): Promise<void> {
    try {
      const res = await firstValueFrom(this.payApi.list({ invoice_id: this.data.id, limit: 20 }));
      const full = await Promise.all(
        res.data.map((p) => firstValueFrom(this.payApi.payment(p.id))),
      );
      this.payments.set(
        full.map((p) => ({
          ...p,
          amount_minor:
            p.allocations.find((a) => a.invoice_id === this.data.id)?.amount_minor ??
            p.amount_minor,
        })),
      );
    } catch {
      this.payments.set([]);
    }
  }

  protected start(a: Action): void {
    this.reason = '';
    this.amount = a === 'waive' ? fromMinor(this.waivable()) : '';
    this.formError.set(null);
    this.action.set(a);
  }

  protected async doVoid(): Promise<void> {
    if (this.reason.trim().length < 3) {
      this.formError.set('Give a reason (at least 3 characters).');
      return;
    }
    await this.act(() => this.api.void(this.inv()!.id, this.reason.trim()));
  }

  protected async doWaive(): Promise<void> {
    const minor = toMinor(this.amount);
    if (!minor || minor <= 0 || minor > this.waivable()) {
      this.formError.set(`Enter an amount up to ${this.money(this.waivable())}.`);
      return;
    }
    if (this.reason.trim().length < 3) {
      this.formError.set('Give a reason (at least 3 characters).');
      return;
    }
    await this.act(() => this.api.waiveFine(this.inv()!.id, minor, this.reason.trim()));
  }

  private async act(call: () => ReturnType<InvoicesApi['void']>): Promise<void> {
    this.saving.set(true);
    this.formError.set(null);
    try {
      this.inv.set(await firstValueFrom(call()));
      this.changed = true;
      this.action.set(null);
    } catch (e) {
      const p = toProblem(e);
      this.formError.set(problemMessage(p, { codes: INVOICE_ERRORS, fallback: 'Could not save.' }));
    } finally {
      this.saving.set(false);
    }
  }
}
