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
import type { Invoice } from '../data/family.models';
import { INVOICE_STATUS, invoiceState, todayISO } from '../data/labels';

/** One invoice: what it charges and what's left to pay. */
@Component({
  selector: 'm-invoice-page',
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
        <ion-title>Invoice</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      @if (error(); as err) {
        <m-error title="Couldn't open the invoice" [message]="err" (retry)="load()" />
      } @else if (invoice(); as i) {
        @let st = state(i);
        <section class="m-card head m-rise">
          <span class="m-chip" [class]="'tone-' + status[st].tone">
            <ion-icon name="document-text-outline" aria-hidden="true" />
          </span>
          <div class="m-main">
            <strong class="title">{{ i.period_label }}</strong>
            <span class="m-sub">{{ i.number }} · {{ i.student_name }}</span>
          </div>
          <span class="m-pill" [class]="'tone-' + status[st].tone" data-testid="invoice-status">{{
            status[st].label
          }}</span>
          <div class="due">
            <span>Due date</span><strong>{{ i.due_date | date: 'd MMMM y' }}</strong>
          </div>
        </section>

        <div class="m-section"><h3>Charges</h3></div>
        <div class="m-card m-lines m-rise" style="--i: 1">
          @for (l of i.lines; track l.id) {
            <div class="m-line">
              <span>
                {{ l.description }}
                @if (l.discount_minor) {
                  <small
                    >{{ l.gross_minor | money }} less {{ l.discount_minor | money }} discount</small
                  >
                }
              </span>
              <span>{{ l.net_minor | money }}</span>
            </div>
          }
          @for (fn of i.fines; track fn.id) {
            <div class="m-line">
              <span>{{ fn.kind === 'waiver' ? 'Late fee waived' : 'Late fee' }}</span>
              <span>{{ fn.amount_minor | money }}</span>
            </div>
          }
          <div class="m-line sum">
            <span>Total</span><span>{{ i.net_minor | money }}</span>
          </div>
          <div class="m-line">
            <span>Paid</span><span class="paid">− {{ i.paid_minor | money }}</span>
          </div>
          <div class="m-line total">
            <span>Left to pay</span
            ><span data-testid="invoice-balance">{{ i.balance_minor | money }}</span>
          </div>
        </div>
        @if (i.balance_minor > 0) {
          <p class="how">
            Pay at the school office or by bank transfer, quoting <b class="nw">{{ i.number }}</b>.
          </p>
        }
        <div class="m-pad"></div>
      } @else {
        <m-loading />
      }
    </ion-content>
  `,
  styles: `
    .head {
      margin: 4px 16px 0;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 14px;
    }
    .title {
      font-size: 19px !important;
      font-weight: 800 !important;
      letter-spacing: -0.02em;
    }
    .due {
      flex-basis: 100%;
      display: flex;
      justify-content: space-between;
      padding-top: 14px;
      border-top: 1px solid var(--border);
      font-size: 14px;
      color: var(--fg-muted);
    }
    .due strong {
      color: var(--fg);
    }
    .sum {
      border-top: 1.5px solid var(--border-strong) !important;
    }
    .paid {
      color: oklch(0.55 0.14 155);
    }
    .nw {
      white-space: nowrap;
    }
    .how {
      margin: 14px 24px 0;
      font-size: 13px;
      line-height: 1.5;
      color: var(--fg-muted);
      text-align: center;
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
