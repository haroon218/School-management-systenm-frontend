import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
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
import { EmptyState, ErrorState, LoadingState } from '../components/states';
import { Avatar } from '../components/ui';
import { MoneyPipe } from '../core/money';
import { problemText } from '../core/problem';
import { FamilyApi } from '../data/family.api';
import type { StorePurchase } from '../data/family.models';

/** What the family bought at the school store (books, uniform …), for every child. */
@Component({
  selector: 'm-purchases-page',
  imports: [
    Avatar,
    DatePipe,
    EmptyState,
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
        <ion-title>School store</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      @if (error(); as err) {
        <m-error title="Couldn't load purchases" [message]="err" (retry)="load()" />
      } @else if (list(); as l) {
        @if (!l.length) {
          <m-empty
            icon="bag-handle-outline"
            title="No purchases yet"
            message="Books, uniform and supplies bought at the school store show up here."
          />
        } @else {
          <section class="m-card total m-rise">
            <span class="m-chip tone-pink"
              ><ion-icon name="bag-handle-outline" aria-hidden="true"
            /></span>
            <span class="m-main">
              <span class="m-kicker">Spent this year</span>
              <strong class="m-figure" data-testid="store-total">{{ total() | money }}</strong>
            </span>
            <span class="count muted"
              >{{ l.length }} {{ l.length === 1 ? 'purchase' : 'purchases' }}</span
            >
          </section>
          <div class="m-section"><h3>Purchases</h3></div>
          <div class="m-stack">
            @for (p of l; track p.id; let i = $index) {
              <div
                class="m-card m-row m-rise"
                [style.--i]="i + 1"
                [attr.data-testid]="'sale-' + p.sale_no"
              >
                <m-avatar [name]="p.student_name" [size]="40" />
                <span class="m-main">
                  <strong>{{ p.student_name }}</strong>
                  <span class="m-sub">{{ p.sale_no }} · {{ p.sale_date | date: 'd MMM y' }}</span>
                  <span class="m-meta">
                    {{
                      p.payment === 'fee_ledger'
                        ? 'Added to ' + (p.invoice_no || 'the fee account')
                        : 'Paid in cash'
                    }}
                  </span>
                </span>
                <strong class="amt tabular">{{ p.total_minor | money }}</strong>
              </div>
            }
          </div>
          <div class="m-pad"></div>
        }
      } @else {
        <m-loading />
      }
    </ion-content>
  `,
  styles: `
    .total {
      margin: 4px 16px 0;
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .count {
      font-size: 13px;
      font-weight: 600;
    }
    .amt {
      font-weight: 750;
    }
  `,
})
export class PurchasesPage implements OnInit {
  private readonly api = inject(FamilyApi);
  protected readonly list = signal<StorePurchase[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly total = computed(() => {
    const year = String(new Date().getFullYear());
    return (this.list() ?? [])
      .filter((p) => p.sale_date.startsWith(year))
      .reduce((t, p) => t + p.total_minor, 0);
  });

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.list.set(null);
    try {
      const l = await firstValueFrom(this.api.purchases());
      this.list.set([...l].sort((a, b) => b.sale_date.localeCompare(a.sale_date)));
    } catch (e) {
      this.error.set(problemText(e));
    }
  }
}
