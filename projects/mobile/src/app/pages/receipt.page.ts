import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import {
  IonBackButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { ErrorState, LoadingState } from '../components/states';
import { MoneyPipe } from '../core/money';
import { problemText } from '../core/problem';
import { FamilyApi } from '../data/family.api';
import type { Payment } from '../data/family.models';
import { PAY_MODE } from '../data/labels';

/** A fee receipt and the invoices it paid. */
@Component({
  selector: 'm-receipt-page',
  imports: [
    DatePipe,
    ErrorState,
    IonBackButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonTitle,
    IonToolbar,
    LoadingState,
    MoneyPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button defaultHref="/tabs/fees" text="" />
        </ion-buttons>
        <ion-title>Receipt</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      @if (error(); as err) {
        <m-error title="Couldn't open the receipt" [message]="err" (retry)="load()" />
      } @else if (payment(); as p) {
        @let reversed = p.status === 'reversed';
        <section class="m-card ticket m-rise">
          <span class="badge" [class]="reversed ? 'tone-medium' : 'tone-success'">
            <ion-icon name="checkmark-circle" aria-hidden="true" />
          </span>
          <p class="m-kicker">{{ reversed ? 'Payment reversed' : 'Payment received' }}</p>
          <p class="m-figure amount" [class.struck]="reversed" data-testid="receipt-amount">
            {{ p.amount_minor | money }}
          </p>
          <span class="m-sub">{{ p.receipt_no }} · {{ p.student_name }}</span>
          <div class="cut" aria-hidden="true"></div>
          <div class="m-line">
            <span class="muted">Paid on</span><span>{{ p.paid_at | date: 'd MMM y' }}</span>
          </div>
          <div class="m-line">
            <span class="muted">Method</span><span>{{ mode(p.mode) }}</span>
          </div>
          @if (p.reference) {
            <div class="m-line">
              <span class="muted">Reference</span><span>{{ p.reference }}</span>
            </div>
          }
          @if (p.payer_name) {
            <div class="m-line">
              <span class="muted">Paid by</span><span>{{ p.payer_name }}</span>
            </div>
          }
        </section>

        <div class="m-section"><h3>Paid towards</h3></div>
        <div class="m-card m-lines m-rise" style="--i: 1">
          @for (a of p.allocations; track a.invoice_id) {
            <div class="m-line" [attr.data-testid]="'paid-' + a.invoice_number">
              <span
                >{{ a.period_label }}<small>{{ a.invoice_number }}</small></span
              >
              <span>{{ a.amount_minor | money }}</span>
            </div>
          }
          @if (p.credit_minor > 0) {
            <div class="m-line" data-testid="paid-advance">
              <span>Kept as advance</span><span>{{ p.credit_minor | money }}</span>
            </div>
          }
        </div>
        <div class="m-pad"></div>
      } @else {
        <m-loading />
      }
    </ion-content>
  `,
  styles: `
    .ticket {
      margin: 28px 16px 0;
      padding: 40px 20px 8px;
      text-align: center;
      position: relative;
    }
    .badge {
      position: absolute;
      top: -26px;
      left: 50%;
      margin-left: -26px;
      width: 52px;
      height: 52px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      font-size: 30px;
      background: var(--chip-bg);
      color: var(--chip-fg);
      box-shadow: 0 0 0 6px var(--bg);
    }
    .amount {
      font-size: 36px;
      margin: 6px 0 4px;
    }
    .struck {
      text-decoration: line-through;
      opacity: 0.6;
    }
    .cut {
      margin: 20px -20px 4px;
      border-top: 2px dashed var(--border);
    }
    .m-line {
      text-align: left;
    }
  `,
})
export class ReceiptPage implements OnInit {
  readonly id = input.required<string>();
  private readonly api = inject(FamilyApi);
  protected readonly payment = signal<Payment | null>(null);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.load();
  }

  protected mode(m: string): string {
    return PAY_MODE[m] ?? m;
  }

  async load(): Promise<void> {
    this.error.set(null);
    try {
      this.payment.set(await firstValueFrom(this.api.payment(this.id())));
    } catch (e) {
      this.error.set(problemText(e));
    }
  }
}
