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
import type { Invoice } from '../data/family.models';
import { INVOICE_STATUS, invoiceState, todayISO } from '../data/labels';

/** One invoice: what it charges and what's left to pay. */
@Component({
  selector: 'm-invoice-page',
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
        <ion-title>Invoice</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      @if (error(); as err) {
        <m-error title="Couldn't open the invoice" [message]="err" (retry)="load()" />
      } @else if (invoice(); as i) {
        @let st = state(i);
        <div class="ion-padding">
          <h1 class="title">{{ i.period_label }}</h1>
          <ion-note>{{ i.number }} · {{ i.student_name }}</ion-note>
          <p>
            <ion-badge [color]="status[st].tone" data-testid="invoice-status">{{
              status[st].label
            }}</ion-badge>
            <span class="due">Due {{ i.due_date | date: 'd MMM y' }}</span>
          </p>
        </div>
        <ion-list>
          <ion-list-header><ion-label>Charges</ion-label></ion-list-header>
          @for (l of i.lines; track l.id) {
            <ion-item>
              <ion-label>
                <h2>{{ l.description }}</h2>
                @if (l.discount_minor) {
                  <p>{{ l.gross_minor | money }} less {{ l.discount_minor | money }} discount</p>
                }
              </ion-label>
              <ion-note slot="end">{{ l.net_minor | money }}</ion-note>
            </ion-item>
          }
          @for (fn of i.fines; track fn.id) {
            <ion-item>
              <ion-label>{{ fn.kind === 'waiver' ? 'Late fee waived' : 'Late fee' }}</ion-label>
              <ion-note slot="end">{{ fn.amount_minor | money }}</ion-note>
            </ion-item>
          }
        </ion-list>
        <ion-list>
          <ion-item>
            <ion-label>Total</ion-label>
            <ion-note slot="end">{{ i.net_minor | money }}</ion-note>
          </ion-item>
          <ion-item>
            <ion-label>Paid</ion-label>
            <ion-note slot="end">{{ i.paid_minor | money }}</ion-note>
          </ion-item>
          <ion-item>
            <ion-label><strong>Left to pay</strong></ion-label>
            <strong slot="end" data-testid="invoice-balance">{{ i.balance_minor | money }}</strong>
          </ion-item>
        </ion-list>
      } @else {
        <m-loading />
      }
    </ion-content>
  `,
  styles: `
    .title {
      font-size: 22px;
      font-weight: 700;
      margin: 0 0 4px;
    }
    .due {
      margin-left: 8px;
      color: var(--ion-color-medium);
    }
  `,
})
export class InvoicePage implements OnInit {
  readonly id = input.required<string>();
  private readonly api = inject(FamilyApi);
  protected readonly invoice = signal<Invoice | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly status = INVOICE_STATUS;
  private readonly today = todayISO();

  ngOnInit(): void {
    void this.load();
  }

  protected state(i: Invoice) {
    return invoiceState(i, this.today);
  }

  async load(): Promise<void> {
    this.error.set(null);
    try {
      this.invoice.set(await firstValueFrom(this.api.invoice(this.id())));
    } catch (e) {
      this.error.set(problemText(e));
    }
  }
}
