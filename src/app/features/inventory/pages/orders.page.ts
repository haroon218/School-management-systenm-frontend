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
import { Router, RouterLink } from '@angular/router';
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
import { PODrawer, type POFormData } from '../components/po.drawer';
import { InventoryApi } from '../data-access/inventory.api';
import {
  PO_STATUS,
  ivError,
  poTone,
  type POStatus,
  type PurchaseOrder,
} from '../data-access/inventory.models';
import { PURCHASE } from '../data-access/inventory.perms';

/** `/inventory/purchase-orders` — orders to vendors and what has arrived. */
@Component({
  selector: 'app-orders-page',
  imports: [
    DatePipe,
    FormsModule,
    HasPermissionDirective,
    InventoryNav,
    MoneyPipe,
    RouterLink,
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
      <button uiButton icon="plus" *hasPermission="purchasePerm" (click)="create()">
        New order
      </button>
    </ui-page-header>
    <app-inventory-nav />

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <input
        uiInput
        class="min-w-48 flex-1"
        type="search"
        aria-label="Search orders"
        placeholder="Order number or vendor"
        [ngModel]="q()"
        (ngModelChange)="typed($event)"
      />
      <label class="sr-only" for="po-status">Status</label>
      <select
        uiSelect
        id="po-status"
        class="w-44"
        [ngModel]="status()"
        (ngModelChange)="status.set($event)"
      >
        <option value="open">Waiting for goods</option>
        <option value="">All orders</option>
        @for (s of statuses; track s[0]) {
          <option [value]="s[0]">{{ s[1] }}</option>
        }
      </select>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load orders" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (orders() === null) {
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    } @else if (!orders()!.length) {
      <ui-card>
        <ui-empty-state
          icon="archive"
          title="No purchase orders"
          [description]="
            status() === 'open'
              ? 'Nothing is on order. Raise an order to a vendor to restock.'
              : 'Nothing matches your filters.'
          "
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="border-b border-border text-left text-xs text-fg-muted">
              <tr>
                <th class="px-4 py-2 font-medium">Order</th>
                <th class="px-4 py-2 font-medium">Vendor</th>
                <th class="px-4 py-2 font-medium">Store</th>
                <th class="px-4 py-2 font-medium">Status</th>
                <th class="px-4 py-2 text-right font-medium">Received / total</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (o of orders(); track o.id) {
                <tr [attr.data-testid]="'po-' + o.po_no">
                  <td class="px-4 py-2.5 whitespace-nowrap">
                    <a
                      class="font-medium text-fg hover:underline"
                      [routerLink]="['/inventory/purchase-orders', o.id]"
                      >{{ o.po_no }}</a
                    >
                    <div class="text-xs text-fg-muted">{{ o.order_date | date: 'd MMM y' }}</div>
                  </td>
                  <td class="px-4 py-2.5">{{ o.vendor_name }}</td>
                  <td class="px-4 py-2.5 text-fg-muted">{{ o.store_name }}</td>
                  <td class="px-4 py-2.5">
                    <ui-badge [tone]="tone(o.status)">{{ label(o.status) }}</ui-badge>
                  </td>
                  <td class="px-4 py-2.5 text-right whitespace-nowrap tabular-nums">
                    {{ o.received_minor | money }} / {{ o.total_minor | money }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </ui-card>
    }
  `,
})
export class OrdersPage implements OnDestroy {
  private readonly api = inject(InventoryApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly purchasePerm = PURCHASE;
  protected readonly statuses = Object.entries(PO_STATUS) as [POStatus, string][];
  protected readonly label = (s: POStatus) => PO_STATUS[s];
  protected readonly tone = poTone;
  protected readonly q = signal('');
  protected readonly status = signal('open');
  protected readonly orders = signal<PurchaseOrder[] | null>(null);
  protected readonly error = signal<string | null>(null);
  private timer?: ReturnType<typeof setTimeout>;
  private seq = 0;

  constructor() {
    effect(() => {
      this.q();
      this.status();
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
    this.orders.set(null);
    try {
      const list = await firstValueFrom(
        this.api.purchaseOrders({ status: this.status() || undefined, q: this.q() || undefined }),
      );
      if (mine === this.seq) this.orders.set(list);
    } catch (e) {
      if (mine === this.seq) this.error.set(ivError(e));
    }
  }

  protected async create(): Promise<void> {
    try {
      const [vendors, stores, items] = await Promise.all([
        firstValueFrom(this.api.vendors()),
        firstValueFrom(this.api.stores()),
        firstValueFrom(this.api.items({})),
      ]);
      if (!vendors.length) {
        this.toast.error('No vendors yet', 'Add vendors under Accounts → Vendors first.');
        return;
      }
      this.drawer
        .open<PurchaseOrder, POFormData>(PODrawer, {
          vendors,
          stores: stores.filter((s) => s.active),
          items,
          save: (input) => firstValueFrom(this.api.saveOrder(null, input)),
        })
        .closed.subscribe((o) => {
          if (!o) return;
          this.toast.success(`${o.po_no} saved`);
          void this.router.navigate(['/inventory/purchase-orders', o.id]);
        });
    } catch (e) {
      this.toast.error('Couldn’t open the form', ivError(e));
    }
  }
}
