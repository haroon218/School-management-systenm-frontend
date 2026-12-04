import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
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
import { periodText } from '../data-access/invoices.models';
import { PaymentsApi } from '../data-access/payments.api';
import {
  PAYMENT_ERRORS,
  PAYMENT_STATUS,
  type Payment,
  modeLabel,
} from '../data-access/payments.models';

export interface PaymentDrawerData {
  id: string;
}

/** One payment: what it paid, who received it; print the receipt or reverse it. */
@Component({
  selector: 'app-payment-drawer',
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
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="pay()?.receipt_no ?? 'Payment'"
      [description]="pay() ? pay()!.student_name + ' · ' + pay()!.admission_no : ''"
    >
      @if (loadError(); as le) {
        <ui-empty-state icon="circle-alert" title="Couldn't load the payment" [description]="le">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      } @else if (!pay()) {
        <ui-skeleton class="h-64" />
      } @else {
        @let p = pay()!;
        @if (error(); as err) {
          <div
            role="alert"
            class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
          >
            <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
          </div>
        }
        <div class="mb-5 flex flex-wrap items-baseline gap-3">
          <p
            class="text-2xl font-semibold text-fg tabular-nums"
            [class.line-through]="p.status === 'reversed'"
          >
            {{ p.amount_minor | money }}
          </p>
          <ui-badge [tone]="status[p.status].tone" dot>{{ status[p.status].label }}</ui-badge>
        </div>

        @if (p.status === 'reversed') {
          <div class="mb-5 rounded-md bg-surface-2 px-3 py-2.5 text-sm text-fg-muted" role="status">
            Reversed {{ p.reversed_at | date: 'MMM d, y, h:mm a'
            }}{{ p.reversed_reason ? ': ' + p.reversed_reason : '' }}
          </div>
        }

        <dl class="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2 text-sm">
          <dt class="text-fg-muted">Received</dt>
          <dd>{{ p.paid_at | date: 'MMM d, y, h:mm a' }}</dd>
          <dt class="text-fg-muted">Mode</dt>
          <dd>{{ mode(p.mode) }}</dd>
          @if (p.reference) {
            <dt class="text-fg-muted">Reference</dt>
            <dd class="break-words">{{ p.reference }}</dd>
          }
          @if (p.payer_name) {
            <dt class="text-fg-muted">From</dt>
            <dd>{{ p.payer_name }}</dd>
          }
          @if (p.notes) {
            <dt class="text-fg-muted">Note</dt>
            <dd class="break-words">{{ p.notes }}</dd>
          }
        </dl>

        <h3 class="mt-6 mb-2 text-sm font-semibold text-fg">Applied to</h3>
        <ul class="divide-y divide-border rounded-lg border border-border text-sm">
          @for (a of p.allocations; track a.invoice_id) {
            <li class="flex justify-between gap-3 px-3 py-2">
              <span>
                <span class="text-fg">{{ text(a.period_label) }}</span>
                <span class="text-fg-muted"> · {{ a.invoice_number }}</span>
              </span>
              <span class="tabular-nums">{{ a.amount_minor | money }}</span>
            </li>
          }
          @if (p.credit_minor) {
            <li class="flex justify-between gap-3 px-3 py-2">
              <span class="text-fg">Advance for the next invoices</span>
              <span class="tabular-nums">{{ p.credit_minor | money }}</span>
            </li>
          }
          @if (!p.allocations.length && !p.credit_minor) {
            <li class="px-3 py-2 text-fg-muted">Nothing.</li>
          }
        </ul>

        @if (reversing()) {
          <form
            class="mt-5 rounded-lg border border-danger/40 p-4"
            (submit)="$event.preventDefault(); reverse()"
          >
            <ui-form-field
              label="Why reverse this payment?"
              for="pay-rev"
              required
              hint="Bounced cheque, wrong student… The invoices become unpaid again; the receipt stays, marked reversed."
              [error]="formError()"
            >
              <textarea uiInput id="pay-rev" name="reason" rows="2" [(ngModel)]="reason"></textarea>
            </ui-form-field>
            <div class="mt-3 flex justify-end gap-2">
              <button uiButton variant="ghost" type="button" (click)="reversing.set(false)">
                Cancel
              </button>
              <button uiButton variant="danger" type="submit" [loading]="saving()">
                Reverse payment
              </button>
            </div>
          </form>
        }
      }

      <div drawer-footer class="flex w-full flex-wrap items-center gap-2">
        @if (pay(); as p) {
          @if (canReverse && p.status === 'completed' && !reversing()) {
            <button
              uiButton
              variant="ghost"
              class="text-danger"
              icon="rotate-ccw"
              (click)="startReverse()"
            >
              Reverse
            </button>
          }
          <span class="flex-1"></span>
          <a
            uiButton
            variant="outline"
            icon="printer"
            [routerLink]="['/fees/payments', p.id, 'receipt']"
            (click)="ref.close(changed ? p : undefined)"
          >
            Receipt
          </a>
        }
        <button
          uiButton
          type="button"
          (click)="ref.close(changed ? (pay() ?? undefined) : undefined)"
        >
          Close
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class PaymentDrawer {
  protected readonly data = inject<PaymentDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Payment>>(DialogRef);
  private readonly api = inject(PaymentsApi);
  protected readonly canReverse = inject(AuthService).can('fees.payment.reverse');
  protected readonly status = PAYMENT_STATUS;
  protected readonly text = periodText;
  protected readonly mode = modeLabel;

  protected readonly pay = signal<Payment | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly reversing = signal(false);
  protected readonly saving = signal(false);
  protected changed = false;
  protected reason = '';

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.loadError.set(null);
    try {
      this.pay.set(await firstValueFrom(this.api.payment(this.data.id)));
    } catch (e) {
      this.loadError.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected startReverse(): void {
    this.reason = '';
    this.formError.set(null);
    this.error.set(null);
    this.reversing.set(true);
  }

  protected async reverse(): Promise<void> {
    if (this.reason.trim().length < 3) {
      this.formError.set('Say why in a few words — it is kept with the receipt.');
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    try {
      this.pay.set(await firstValueFrom(this.api.reverse(this.data.id, this.reason.trim())));
      this.changed = true;
      this.reversing.set(false);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(PAYMENT_ERRORS[p.code] ?? p.detail ?? 'Could not reverse the payment.');
    } finally {
      this.saving.set(false);
    }
  }
}
