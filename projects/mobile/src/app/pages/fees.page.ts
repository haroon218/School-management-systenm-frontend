import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonContent,
  IonHeader,
  IonIcon,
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
    IonContent,
    IonHeader,
    IonIcon,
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
    <ion-header class="ion-no-border" [translucent]="true">
      <ion-toolbar>
        <ion-title>Fees</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content [fullscreen]="true">
      <ion-header collapse="condense" class="ion-no-border">
        <ion-toolbar>
          <ion-title size="large">Fees</ion-title>
        </ion-toolbar>
      </ion-header>
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)">
        <ion-refresher-content />
      </ion-refresher>
      <m-child-switcher />
      @if (error(); as err) {
        <m-error title="Couldn't load fees" [message]="err" (retry)="load()" />
      } @else if (fees(); as f) {
        <section class="m-hero m-card balance m-rise" data-testid="fee-summary">
          @if (f.balance_minor > 0) {
            <p class="m-kicker">To pay</p>
            <p class="m-figure big" data-testid="fee-balance">{{ f.balance_minor | money }}</p>
            <div class="facts">
              @if (f.overdue_minor > 0) {
                <span class="fact hot" data-testid="fee-overdue">
                  {{ f.overdue_minor | money }} is overdue
                </span>
              }
              @if (f.next_due) {
                <span class="fact">Next due {{ f.next_due | date: 'd MMM y' }}</span>
              }
            </div>
          } @else {
            <p class="m-kicker">All paid</p>
            <p class="m-figure big" data-testid="fee-balance">Nothing to pay</p>
          }
          @if (paidShare(f); as share) {
            <div class="progress">
              <div class="track"><span [style.width.%]="share.pct"></span></div>
              <div class="legend">
                <span>{{ share.paid | money }} paid</span>
                <span>{{ share.pct }}% of {{ share.total | money }}</span>
              </div>
            </div>
          }
          @if (f.available_credit_minor > 0) {
            <p class="credit" data-testid="fee-credit">
              {{ f.available_credit_minor | money }} paid in advance{{
                f.balance_minor > 0 ? ' already taken off' : ''
              }}
            </p>
          }
        </section>

        <div class="m-section">
          <h3>Invoices</h3>
          <span class="muted count">{{ f.invoices.length }}</span>
        </div>
        <div class="stack">
          @for (i of f.invoices; track i.id; let n = $index) {
            @let st = state(i);
            <a
              class="m-card row m-rise"
              [style.--i]="n + 1"
              [routerLink]="['/tabs/fees/invoices', i.id]"
              [attr.data-testid]="'invoice-' + i.number"
            >
              <span class="m-chip" [class]="'tone-' + status[st].tone">
                <ion-icon name="document-text-outline" aria-hidden="true" />
              </span>
              <span class="main">
                <strong>{{ i.period_label }}</strong>
                <span class="muted">{{ i.number }} · due {{ i.due_date | date: 'd MMM' }}</span>
              </span>
              <span class="end">
                <strong class="tabular">{{
                  (i.balance_minor > 0 ? i.balance_minor : i.net_minor) | money
                }}</strong>
                <span class="m-pill" [class]="'tone-' + status[st].tone">{{
                  status[st].label
                }}</span>
              </span>
            </a>
          } @empty {
            <p class="none muted">No invoices yet.</p>
          }
        </div>

        <div class="m-section">
          <h3>Receipts</h3>
          <span class="muted count">{{ f.payments.length }}</span>
        </div>
        <div class="stack">
          @for (p of f.payments; track p.id) {
            <a
              class="m-card row"
              [routerLink]="['/tabs/fees/receipts', p.id]"
              [attr.data-testid]="'receipt-' + p.receipt_no"
            >
              <span
                class="m-chip"
                [class]="p.status === 'reversed' ? 'tone-medium' : 'tone-success'"
              >
                <ion-icon name="checkmark-circle" aria-hidden="true" />
              </span>
              <span class="main">
                <strong class="tabular">{{ p.amount_minor | money }}</strong>
                <span class="muted">{{ mode(p.mode) }} · {{ p.paid_at | date: 'd MMM y' }}</span>
              </span>
              @if (p.status === 'reversed') {
                <span class="m-pill tone-medium">Reversed</span>
              } @else {
                <ion-icon class="go" name="chevron-forward" aria-hidden="true" />
              }
            </a>
          } @empty {
            <p class="none muted">No payments yet.</p>
          }
        </div>
        <div class="m-section"><h3>More</h3></div>
        <div class="m-stack">
          <a class="m-card m-row" routerLink="/tabs/fees/purchases" data-testid="store-link">
            <span class="m-chip tone-pink"
              ><ion-icon name="bag-handle-outline" aria-hidden="true"
            /></span>
            <span class="m-main">
              <strong>School store</strong>
              <span class="m-sub">Books, uniform and supplies you bought</span>
            </span>
            <ion-icon class="m-go" name="chevron-forward" aria-hidden="true" />
          </a>
        </div>
        <div class="pad"></div>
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
  styleUrl: './fees.page.css',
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

  /** How much of the year's invoices (not cancelled) has been paid. */
  protected paidShare(f: MyFees): { paid: number; total: number; pct: number } | null {
    const live = f.invoices.filter((i) => i.status !== 'void' && i.status !== 'draft');
    const total = live.reduce((t, i) => t + i.net_minor, 0);
    if (total <= 0) return null;
    const paid = live.reduce((t, i) => t + (i.net_minor - Math.max(0, i.balance_minor)), 0);
    return { paid, total, pct: Math.round((paid / total) * 100) };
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
