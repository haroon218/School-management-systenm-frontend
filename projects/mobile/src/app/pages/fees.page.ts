import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonBadge,
  IonCard,
  IonCardContent,
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonNote,
  IonRefresher,
  IonRefresherContent,
  IonTitle,
  IonToolbar,
  type RefresherCustomEvent,
} from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { ChildSwitcher } from '../components/child-switcher';
import { EmptyState, ErrorState, LoadingState } from '../components/states';
import { Children } from '../core/children';
import { MoneyPipe } from '../core/money';
import { problemText } from '../core/problem';
import { FamilyApi } from '../data/family.api';
import type { MyFees } from '../data/family.models';
import { INVOICE_STATUS, PAY_MODE, invoiceState, todayISO } from '../data/labels';

/** A child's fee account: what's owed, the invoices and the receipts. */
@Component({
  selector: 'm-fees-page',
  imports: [
    ChildSwitcher,
    DatePipe,
    EmptyState,
    ErrorState,
    IonBadge,
    IonCard,
    IonCardContent,
    IonContent,
    IonHeader,
    IonItem,
    IonLabel,
    IonList,
    IonListHeader,
    IonNote,
    IonRefresher,
    IonRefresherContent,
    IonTitle,
    IonToolbar,
    LoadingState,
    MoneyPipe,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>Fees</ion-title>
      </ion-toolbar>
      <ion-toolbar>
        <m-child-switcher />
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)">
        <ion-refresher-content />
      </ion-refresher>
      @if (error(); as err) {
        <m-error title="Couldn't load fees" [message]="err" (retry)="load()" />
      } @else if (fees(); as f) {
        <ion-card data-testid="fee-summary">
          <ion-card-content>
            @if (f.balance_minor > 0) {
              <p class="caption">To pay</p>
              <p class="amount" data-testid="fee-balance">{{ f.balance_minor | money }}</p>
              @if (f.overdue_minor > 0) {
                <p class="overdue" data-testid="fee-overdue">
                  {{ f.overdue_minor | money }} is overdue
                </p>
              }
              @if (f.next_due) {
                <p class="caption">Next due {{ f.next_due | date: 'd MMM y' }}</p>
              }
            } @else {
              <p class="caption">All paid</p>
              <p class="amount" data-testid="fee-balance">Nothing to pay</p>
            }
            @if (f.available_credit_minor > 0) {
              <p class="caption" data-testid="fee-credit">
                {{ f.available_credit_minor | money }} paid in advance{{
                  f.balance_minor > 0 ? ' already taken off' : ''
                }}
              </p>
            }
          </ion-card-content>
        </ion-card>

        <ion-list>
          <ion-list-header><ion-label>Invoices</ion-label></ion-list-header>
          @for (i of f.invoices; track i.id) {
            @let st = state(i);
            <ion-item
              button
              detail
              [routerLink]="['/tabs/fees/invoices', i.id]"
              [attr.data-testid]="'invoice-' + i.number"
            >
              <ion-label>
                <h2>{{ i.period_label }}</h2>
                <p>{{ i.number }} · due {{ i.due_date | date: 'd MMM' }}</p>
              </ion-label>
              <div slot="end" class="end">
                <span>{{ (i.balance_minor > 0 ? i.balance_minor : i.net_minor) | money }}</span>
                <ion-badge [color]="status[st].tone">{{ status[st].label }}</ion-badge>
              </div>
            </ion-item>
          } @empty {
            <ion-item lines="none"><ion-note>No invoices yet.</ion-note></ion-item>
          }
        </ion-list>

        <ion-list>
          <ion-list-header><ion-label>Receipts</ion-label></ion-list-header>
          @for (p of f.payments; track p.id) {
            <ion-item
              button
              detail
              [routerLink]="['/tabs/fees/receipts', p.id]"
              [attr.data-testid]="'receipt-' + p.receipt_no"
            >
              <ion-label>
                <h2>{{ p.amount_minor | money }}</h2>
                <p>{{ p.receipt_no }} · {{ mode(p.mode) }} · {{ p.paid_at | date: 'd MMM y' }}</p>
              </ion-label>
              @if (p.status === 'reversed') {
                <ion-badge slot="end" color="medium">Reversed</ion-badge>
              }
            </ion-item>
          } @empty {
            <ion-item lines="none"><ion-note>No payments yet.</ion-note></ion-item>
          }
        </ion-list>
      } @else if (children.list()?.length === 0) {
        <m-empty
          icon="person-circle-outline"
          title="No children linked"
          message="Ask the school office to link your account to your child."
        />
      } @else {
        <m-loading />
      }
    </ion-content>
  `,
  styles: `
    .caption {
      color: var(--ion-color-medium);
      margin: 0;
    }
    .amount {
      font-size: 28px;
      font-weight: 700;
      color: var(--ion-text-color);
      margin: 4px 0;
    }
    .overdue {
      color: var(--ion-color-danger);
      font-weight: 600;
      margin: 0 0 4px;
    }
    .end {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 4px;
    }
  `,
})
export class FeesPage {
  protected readonly children = inject(Children);
  private readonly api = inject(FamilyApi);
  protected readonly fees = signal<MyFees | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly status = INVOICE_STATUS;
  private readonly today = todayISO();

  constructor() {
    void this.children.load();
    effect(() => {
      if (this.children.current()) void this.load();
    });
  }

  protected state(i: MyFees['invoices'][number]) {
    return invoiceState(i, this.today);
  }

  protected mode(m: string): string {
    return PAY_MODE[m] ?? m;
  }

  async load(): Promise<void> {
    const child = this.children.current();
    if (!child) return;
    this.error.set(null);
    this.fees.set(null);
    try {
      const f = await firstValueFrom(this.api.fees(child.student_id));
      if (this.children.current()?.student_id === child.student_id) this.fees.set(f);
    } catch (e) {
      this.error.set(problemText(e));
    }
  }

  protected async refresh(e: RefresherCustomEvent): Promise<void> {
    await this.load();
    await e.target.complete();
  }
}
