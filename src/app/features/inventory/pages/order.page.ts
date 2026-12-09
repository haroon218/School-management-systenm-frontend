import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { ApprovalProgress } from '../../../shared/approvals/approval-progress';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DialogService } from '../../../shared/ui/dialog/dialog';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { PODrawer, type POFormData } from '../components/po.drawer';
import { ReceiveDrawer, type ReceiveFormData } from '../components/receive.drawer';
import { InventoryApi } from '../data-access/inventory.api';
import {
  PO_STATUS,
  ivError,
  poEditable,
  poOpen,
  poTone,
  qty,
  type POAction,
  type PurchaseOrder,
} from '../data-access/inventory.models';
import { PURCHASE, STOCK } from '../data-access/inventory.perms';

const BILL_STATUS: Record<string, string> = {
  draft: 'Draft',
  pending: 'Awaiting approval',
  approved: 'Approved',
  rejected: 'Rejected',
  void: 'Void',
};

/** `/inventory/purchase-orders/:id` — an order's lines, what has arrived and the bills raised. */
@Component({
  selector: 'app-order-page',
  imports: [
    ApprovalProgress,
    DatePipe,
    HasPermissionDirective,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (error(); as err) {
      <ui-page-header title="Purchase order" />
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the order" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (order(); as o) {
      <ui-page-header
        [title]="o.po_no + ' · ' + o.vendor_name"
        [description]="
          'Deliver to ' +
          o.store_name +
          ' · ordered ' +
          (o.order_date | date: 'd MMM y') +
          (o.expected_date ? ' · expected ' + (o.expected_date | date: 'd MMM y') : '')
        "
      >
        <a uiButton variant="ghost" icon="arrow-left" routerLink="/inventory/purchase-orders">
          Orders
        </a>
        @if (open(o)) {
          <button uiButton *hasPermission="stockPerm" (click)="receive(o)">Receive goods</button>
        }
        <ng-container *hasPermission="purchasePerm">
          @if (o.status === 'draft') {
            <button uiButton (click)="act(o, 'place')">Place order</button>
          }
          @if (editable(o)) {
            <button uiButton variant="outline" icon="pencil" (click)="edit(o)">Edit</button>
            <button uiButton variant="ghost" (click)="act(o, 'cancel')">Cancel order</button>
          }
          @if (o.status === 'draft') {
            <button uiButton variant="ghost" (click)="remove(o)">Delete</button>
          }
          @if (o.status === 'partial') {
            <button uiButton variant="outline" (click)="act(o, 'close')">Close short</button>
          }
        </ng-container>
      </ui-page-header>

      <app-approval-progress
        type="purchase_order"
        [subjectId]="o.id"
        [version]="o.status"
        class="mb-4 block"
      />

      <div class="mb-4 flex flex-wrap items-center gap-3 text-sm">
        <ui-badge [tone]="tone(o.status)" data-testid="po-status">{{ label(o.status) }}</ui-badge>
        <span class="text-fg-muted">
          Received {{ o.received_minor | money }} of {{ o.total_minor | money }}
        </span>
        @if (o.notes) {
          <span class="text-fg-muted">· {{ o.notes }}</span>
        }
      </div>

      <ui-card flush class="mb-4 block">
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="border-b border-border text-left text-xs text-fg-muted">
              <tr>
                <th class="px-4 py-2 font-medium">Item</th>
                <th class="px-4 py-2 text-right font-medium">Ordered</th>
                <th class="px-4 py-2 text-right font-medium">Received</th>
                <th class="px-4 py-2 text-right font-medium">To come</th>
                <th class="px-4 py-2 text-right font-medium">Unit cost</th>
                <th class="px-4 py-2 text-right font-medium">Value</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (l of o.lines ?? []; track l.item_id) {
                <tr [attr.data-testid]="'po-line-' + l.item_name">
                  <td class="px-4 py-2.5 font-medium text-fg">{{ l.item_name }}</td>
                  <td class="px-4 py-2.5 text-right tabular-nums">
                    {{ fmt(l.qty) }} {{ l.unit_symbol }}
                  </td>
                  <td class="px-4 py-2.5 text-right tabular-nums">{{ fmt(l.received_qty) }}</td>
                  <td class="px-4 py-2.5 text-right tabular-nums">{{ fmt(l.pending_qty) }}</td>
                  <td class="px-4 py-2.5 text-right tabular-nums">
                    {{ l.unit_cost_minor | money }}
                  </td>
                  <td class="px-4 py-2.5 text-right tabular-nums">{{ l.value_minor | money }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </ui-card>

      <ui-card flush>
        <h2 class="border-b border-border px-4 py-3 font-semibold text-fg">Goods received</h2>
        @if (!o.receipts?.length) {
          <p class="px-4 py-3 text-sm text-fg-muted">Nothing has arrived yet.</p>
        } @else {
          <ul class="divide-y divide-border">
            @for (r of o.receipts; track r.entry_id) {
              <li
                class="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm"
                [attr.data-testid]="'receipt-' + r.entry_no"
              >
                <span class="w-24 font-medium text-fg">{{ r.entry_no }}</span>
                <span class="text-fg-muted">{{ r.received_on | date: 'd MMM y' }}</span>
                @if (r.reference) {
                  <span class="text-fg-muted">· {{ r.reference }}</span>
                }
                <span class="flex-1"></span>
                @if (r.bill_number) {
                  <span>
                    Bill {{ r.bill_number }}
                    <ui-badge [tone]="r.bill_status === 'approved' ? 'success' : 'warning'">
                      {{ billStatus(r.bill_status) }}
                    </ui-badge>
                  </span>
                }
                <span class="w-28 text-right tabular-nums">{{ r.value_minor | money }}</span>
              </li>
            }
          </ul>
        }
      </ui-card>
    } @else {
      <ui-page-header title="Purchase order" />
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    }
  `,
})
export class OrderPage implements OnInit {
  readonly id = input.required<string>();
  private readonly api = inject(InventoryApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly purchasePerm = PURCHASE;
  protected readonly stockPerm = STOCK;
  protected readonly fmt = qty;
  protected readonly editable = poEditable;
  protected readonly open = poOpen;
  protected readonly tone = poTone;
  protected readonly label = (s: PurchaseOrder['status']) => PO_STATUS[s];
  protected readonly billStatus = (s: string) => BILL_STATUS[s] ?? s;
  protected readonly order = signal<PurchaseOrder | null>(null);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    try {
      this.order.set(await firstValueFrom(this.api.purchaseOrder(this.id())));
    } catch (e) {
      this.error.set(ivError(e));
    }
  }

  protected receive(o: PurchaseOrder): void {
    this.drawer
      .open<PurchaseOrder, ReceiveFormData>(ReceiveDrawer, {
        order: o,
        save: (input) => firstValueFrom(this.api.receive(o.id, input)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.toast.success('Goods received', 'The bill is waiting for approval in Accounts.');
        this.order.set(saved);
      });
  }

  protected async edit(o: PurchaseOrder): Promise<void> {
    try {
      const [vendors, stores, items] = await Promise.all([
        firstValueFrom(this.api.vendors()),
        firstValueFrom(this.api.stores()),
        firstValueFrom(this.api.items({})),
      ]);
      this.drawer
        .open<PurchaseOrder, POFormData>(PODrawer, {
          order: o,
          vendors,
          stores: stores.filter((s) => s.active),
          items,
          save: (input) => firstValueFrom(this.api.saveOrder(o.id, input)),
        })
        .closed.subscribe((saved) => {
          if (!saved) return;
          this.toast.success('Order saved');
          this.order.set(saved);
        });
    } catch (e) {
      this.toast.error('Couldn’t open the form', ivError(e));
    }
  }

  protected async act(o: PurchaseOrder, action: POAction): Promise<void> {
    if (action !== 'place') {
      const ok = await this.dialog.confirm({
        title: action === 'cancel' ? `Cancel ${o.po_no}?` : `Close ${o.po_no} short?`,
        message:
          action === 'cancel'
            ? 'Nothing has arrived; the order won’t be expected any more.'
            : 'What hasn’t arrived won’t be expected any more.',
        confirmText: action === 'cancel' ? 'Cancel order' : 'Close order',
        tone: 'danger',
      });
      if (!ok) return;
    }
    try {
      this.order.set(await firstValueFrom(this.api.orderAction(o.id, action)));
      this.toast.success(
        { place: 'Order placed', cancel: 'Order cancelled', close: 'Order closed' }[action],
      );
    } catch (e) {
      this.toast.error('Couldn’t do that', ivError(e));
    }
  }

  protected async remove(o: PurchaseOrder): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `Delete ${o.po_no}?`,
      message: 'The draft is removed completely.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.removeOrder(o.id));
      this.toast.success('Draft deleted');
      void this.router.navigate(['/inventory/purchase-orders']);
    } catch (e) {
      this.toast.error('Couldn’t delete it', ivError(e));
    }
  }
}
