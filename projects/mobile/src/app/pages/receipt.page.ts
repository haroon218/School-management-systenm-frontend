import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import {
  IonBackButton,
  IonBadge,
  IonButtons,
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonNote,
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
    IonBadge,
    IonButtons,
    IonContent,
    IonHeader,
    IonItem,
    IonLabel,
    IonList,
    IonListHeader,
    IonNote,
    IonTitle,
    IonToolbar,
    LoadingState,
    MoneyPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button defaultHref="/tabs/fees" />
        </ion-buttons>
        <ion-title>Receipt</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      @if (error(); as err) {
        <m-error title="Couldn't open the receipt" [message]="err" (retry)="load()" />
      } @else if (payment(); as p) {
        <div class="ion-padding">
          <p class="amount" data-testid="receipt-amount">{{ p.amount_minor | money }}</p>
          <ion-note>{{ p.receipt_no }} · {{ p.student_name }}</ion-note>
          @if (p.status === 'reversed') {
            <p><ion-badge color="medium">Reversed</ion-badge></p>
          }
        </div>
        <ion-list>
          <ion-item>
            <ion-label>Paid on</ion-label>
            <ion-note slot="end">{{ p.paid_at | date: 'd MMM y' }}</ion-note>
          </ion-item>
          <ion-item>
            <ion-label>Method</ion-label>
            <ion-note slot="end">{{ mode(p.mode) }}</ion-note>
          </ion-item>
          @if (p.reference) {
            <ion-item>
              <ion-label>Reference</ion-label>
              <ion-note slot="end">{{ p.reference }}</ion-note>
            </ion-item>
          }
          @if (p.payer_name) {
            <ion-item>
              <ion-label>Paid by</ion-label>
              <ion-note slot="end">{{ p.payer_name }}</ion-note>
            </ion-item>
          }
        </ion-list>
        <ion-list>
          <ion-list-header><ion-label>Paid towards</ion-label></ion-list-header>
          @for (a of p.allocations; track a.invoice_id) {
            <ion-item [attr.data-testid]="'paid-' + a.invoice_number">
              <ion-label>
                <h2>{{ a.period_label }}</h2>
                <p>{{ a.invoice_number }}</p>
              </ion-label>
              <ion-note slot="end">{{ a.amount_minor | money }}</ion-note>
            </ion-item>
          }
          @if (p.credit_minor > 0) {
            <ion-item data-testid="paid-advance">
              <ion-label>Kept as advance</ion-label>
              <ion-note slot="end">{{ p.credit_minor | money }}</ion-note>
            </ion-item>
          }
        </ion-list>
      } @else {
        <m-loading />
      }
    </ion-content>
  `,
  styles: `
    .amount {
      font-size: 28px;
      font-weight: 700;
      margin: 0 0 4px;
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
