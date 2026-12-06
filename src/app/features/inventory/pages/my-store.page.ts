import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { InventoryApi } from '../data-access/inventory.api';
import { ivError, paymentLabel, type MyPurchase } from '../data-access/inventory.models';

/** `/inventory/my` — what a family's children bought at the school store. */
@Component({
  selector: 'app-my-store-page',
  imports: [DatePipe, MoneyPipe, UiBadge, UiButton, UiCard, UiEmptyState, UiPageHeader, UiSkeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="School store"
      description="Uniforms, books and supplies bought for your children."
    />
    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load purchases" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (items() === null) {
      <ui-card><ui-skeleton class="h-32" /></ui-card>
    } @else if (!items()!.length) {
      <ui-card>
        <ui-empty-state
          icon="receipt"
          title="No purchases"
          description="Things bought at the school store show up here."
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <ul class="divide-y divide-border">
          @for (p of items(); track p.id) {
            <li
              class="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm"
              [attr.data-testid]="'purchase-' + p.sale_no"
            >
              <span class="w-24 font-medium text-fg">{{ p.sale_no }}</span>
              <span class="flex-1">{{ p.student_name }}</span>
              <span class="text-fg-muted">{{ p.sale_date | date: 'd MMM y' }}</span>
              <ui-badge [tone]="p.payment === 'cash' ? 'success' : 'info'">
                {{ label(p.payment) }}
                @if (p.invoice_no) {
                  · {{ p.invoice_no }}
                }
              </ui-badge>
              <span class="w-28 text-right tabular-nums">{{ p.total_minor | money }}</span>
            </li>
          }
        </ul>
      </ui-card>
    }
  `,
})
export class MyStorePage implements OnInit {
  private readonly api = inject(InventoryApi);
  protected readonly label = paymentLabel;
  protected readonly items = signal<MyPurchase[] | null>(null);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.items.set(null);
    try {
      this.items.set(await firstValueFrom(this.api.myPurchases()));
    } catch (e) {
      this.error.set(ivError(e));
    }
  }
}
