import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { InventoryNav } from '../components/inventory-nav';
import { SaleDrawer, type SaleFormData } from '../components/sale.drawer';
import { InventoryApi } from '../data-access/inventory.api';
import {
  PAYMENTS,
  ivError,
  paymentLabel,
  qty,
  type Sale,
  type Store,
} from '../data-access/inventory.models';
import { SELL } from '../data-access/inventory.perms';

/** `/inventory/sales` — the school store: uniforms, books and stationery sold to students. */
@Component({
  selector: 'app-sales-page',
  imports: [
    DatePipe,
    FormsModule,
    HasPermissionDirective,
    InventoryNav,
    MoneyPipe,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header title="Inventory" description="What the school keeps in its stores.">
      <button uiButton icon="plus" *hasPermission="sellPerm" (click)="create()">New sale</button>
    </ui-page-header>
    <app-inventory-nav />

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <input
        uiInput
        class="min-w-48 flex-1"
        type="search"
        aria-label="Search sales"
        placeholder="Sale number or buyer"
        [ngModel]="q()"
        (ngModelChange)="typed($event)"
      />
      <label class="sr-only" for="sl-payment">Payment</label>
      <select
        uiSelect
        id="sl-payment"
        class="w-48"
        [ngModel]="payment()"
        (ngModelChange)="payment.set($event)"
      >
        <option value="">Cash and fee account</option>
        @for (p of payments; track p[0]) {
          <option [value]="p[0]">{{ p[1] }}</option>
        }
      </select>
      <label class="sr-only" for="sl-store-f">Store</label>
      <select
        uiSelect
        id="sl-store-f"
        class="w-40"
        [ngModel]="storeId()"
        (ngModelChange)="storeId.set($event)"
      >
        <option value="">All stores</option>
        @for (s of stores(); track s.id) {
          <option [value]="s.id">{{ s.name }}</option>
        }
      </select>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load sales" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (sales() === null) {
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    } @else if (!sales()!.length) {
      <ui-card>
        <ui-empty-state
          icon="receipt"
          title="No sales"
          description="Mark items “sold in the school store” with a price, then sell them here."
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <ul class="divide-y divide-border">
          @for (s of sales(); track s.id) {
            <li [attr.data-testid]="'sale-' + s.sale_no">
              <button
                type="button"
                class="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-left text-sm hover:bg-surface-muted"
                [attr.aria-expanded]="open() === s.id"
                (click)="toggle(s)"
              >
                <span class="w-24 font-medium text-fg">{{ s.sale_no }}</span>
                <span class="min-w-40 flex-1">
                  {{ s.buyer_name }}
                  @if (s.admission_no) {
                    <span class="text-fg-muted">· {{ s.admission_no }}</span>
                  }
                </span>
                <ui-badge [tone]="s.payment === 'cash' ? 'success' : 'info'">
                  {{ label(s.payment) }}
                </ui-badge>
                <span class="text-fg-muted">{{ s.sale_date | date: 'd MMM y' }}</span>
                <span class="w-28 text-right tabular-nums">{{ s.total_minor | money }}</span>
              </button>
              @if (open() === s.id) {
                <div class="border-t border-border bg-surface-muted px-4 py-3">
                  @if (detail(); as d) {
                    <table class="w-full text-sm" data-testid="sale-lines">
                      <tbody>
                        @for (l of d.lines ?? []; track l.item_id) {
                          <tr>
                            <td class="py-1">{{ l.item_name }}</td>
                            <td class="py-1 text-right tabular-nums">
                              {{ fmt(l.qty) }} × {{ l.unit_price_minor | money }}
                            </td>
                            <td class="w-28 py-1 text-right tabular-nums">
                              {{ l.amount_minor | money }}
                            </td>
                          </tr>
                        }
                      </tbody>
                    </table>
                    <p class="mt-2 text-xs text-fg-muted">
                      From {{ d.store_name }} · stock entry {{ d.entry_no }}
                      @if (d.invoice_no) {
                        · fee invoice {{ d.invoice_no }}
                      }
                      · by {{ d.created_by_name || '—' }}
                    </p>
                  } @else {
                    <ui-skeleton class="h-12" />
                  }
                </div>
              }
            </li>
          }
        </ul>
      </ui-card>
    }
  `,
})
export class SalesPage implements OnDestroy {
  private readonly api = inject(InventoryApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  protected readonly sellPerm = SELL;
  protected readonly payments = PAYMENTS;
  protected readonly label = paymentLabel;
  protected readonly fmt = qty;
  protected readonly q = signal('');
  protected readonly payment = signal('');
  protected readonly storeId = signal('');
  protected readonly stores = signal<Store[]>([]);
  protected readonly sales = signal<Sale[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly open = signal<string | null>(null);
  protected readonly detail = signal<Sale | null>(null);
  private timer?: ReturnType<typeof setTimeout>;
  private seq = 0;

  constructor() {
    firstValueFrom(this.api.stores()).then(
      (s) => this.stores.set(s),
      () => undefined,
    );
    effect(() => {
      this.q();
      this.payment();
      this.storeId();
      untracked(() => void this.load());
    });
  }

  ngOnDestroy(): void {
    clearTimeout(this.timer);
  }

  protected typed(v: string): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.q.set(v.trim()), 300);
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.sales.set(null);
    try {
      const list = await firstValueFrom(
        this.api.sales({
          q: this.q() || undefined,
          payment: this.payment() || undefined,
          store_id: this.storeId() || undefined,
        }),
      );
      if (mine === this.seq) this.sales.set(list);
    } catch (e) {
      if (mine === this.seq) this.error.set(ivError(e));
    }
  }

  protected async toggle(s: Sale): Promise<void> {
    if (this.open() === s.id) {
      this.open.set(null);
      return;
    }
    this.open.set(s.id);
    this.detail.set(null);
    try {
      const d = await firstValueFrom(this.api.sale(s.id));
      if (this.open() === s.id) this.detail.set(d);
    } catch (e) {
      this.toast.error('Couldn’t load the sale', ivError(e));
      this.open.set(null);
    }
  }

  protected async create(): Promise<void> {
    try {
      const items = (await firstValueFrom(this.api.items({}))).filter((i) => i.is_saleable);
      if (!items.length) {
        this.toast.error('Nothing to sell yet', 'Mark items as sold in the school store first.');
        return;
      }
      this.drawer
        .open<Sale, SaleFormData>(SaleDrawer, {
          stores: this.stores().filter((s) => s.active),
          items,
          storeId: this.storeId() || undefined,
          save: (input) => firstValueFrom(this.api.createSale(input)),
        })
        .closed.subscribe((s) => {
          if (!s) return;
          this.toast.success(
            `${s.sale_no} saved`,
            s.invoice_no ? `Fee invoice ${s.invoice_no}` : 'Paid in cash',
          );
          void this.load();
        });
    } catch (e) {
      this.toast.error('Couldn’t load items', ivError(e));
    }
  }
}
