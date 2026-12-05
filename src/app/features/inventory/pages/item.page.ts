import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DialogService } from '../../../shared/ui/dialog/dialog';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { EntryDrawer, type EntryFormData } from '../components/entry.drawer';
import { ItemDrawer, type ItemFormData } from '../components/item.drawer';
import { InventoryApi } from '../data-access/inventory.api';
import {
  ivError,
  qty,
  typeLabel,
  typeTone,
  type Balance,
  type Entry,
  type EntryType,
  type Item,
  type Movement,
  type Store,
} from '../data-access/inventory.models';
import { MANAGE, STOCK } from '../data-access/inventory.perms';

/** `/inventory/items/:id` — an item's stock in each store and its stock card. */
@Component({
  selector: 'app-item-page',
  imports: [
    DatePipe,
    FormsModule,
    HasPermissionDirective,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (error(); as err) {
      <ui-page-header title="Item" />
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the item" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (item(); as it) {
      <ui-page-header
        [title]="it.name"
        [description]="
          [it.category_name, it.sku, 'Counted in ' + it.unit_name].filter(present).join(' · ')
        "
      >
        <a uiButton variant="ghost" icon="arrow-left" routerLink="/inventory">Items</a>
        <ng-container *hasPermission="stockPerm">
          <button uiButton variant="outline" (click)="entry('issue')">Issue</button>
          <button uiButton variant="outline" (click)="entry('receive')">Receive</button>
        </ng-container>
        <ng-container *hasPermission="managePerm">
          <button uiButton variant="outline" icon="pencil" (click)="edit(it)">Edit</button>
          @if (!ledger()?.length) {
            <button uiButton variant="ghost" (click)="remove(it)">Delete</button>
          }
        </ng-container>
      </ui-page-header>

      <div class="mb-4 grid gap-4 sm:grid-cols-3">
        <ui-card data-testid="item-qty">
          <div class="text-xs text-fg-muted">In stock</div>
          <div class="text-2xl font-semibold text-fg tabular-nums">
            {{ fmt(it.qty) }} {{ it.unit_symbol }}
          </div>
          @if (it.low) {
            <ui-badge tone="warning"
              >At or below reorder level ({{ fmt(it.reorder_level!) }})</ui-badge
            >
          } @else if (it.reorder_level !== null) {
            <div class="text-xs text-fg-muted">Reorder at {{ fmt(it.reorder_level) }}</div>
          }
        </ui-card>
        <ui-card>
          <div class="text-xs text-fg-muted">Value</div>
          <div class="text-2xl font-semibold text-fg tabular-nums">
            {{ it.value_minor | money }}
          </div>
          <div class="text-xs text-fg-muted">At moving average cost</div>
        </ui-card>
        <ui-card>
          <div class="text-xs text-fg-muted">Sold in the school store</div>
          <div class="text-2xl font-semibold text-fg">
            {{ it.is_saleable ? (it.sale_price_minor | money) : 'No' }}
          </div>
        </ui-card>
      </div>

      <ui-card flush class="mb-4 block">
        <h2 class="border-b border-border px-4 py-3 font-semibold text-fg">By store</h2>
        @if (balances() === null) {
          <div class="p-4"><ui-skeleton class="h-12" /></div>
        } @else if (!balances()!.length) {
          <p class="px-4 py-3 text-sm text-fg-muted">No store holds any.</p>
        } @else {
          <ul class="divide-y divide-border">
            @for (b of balances(); track b.store_id) {
              <li
                class="flex items-center gap-4 px-4 py-2.5 text-sm"
                [attr.data-testid]="'balance-' + b.store_name"
              >
                <span class="flex-1 font-medium text-fg">{{ b.store_name }}</span>
                <span class="tabular-nums">{{ fmt(b.qty) }} {{ b.unit_symbol }}</span>
                <span class="w-28 text-right text-fg-muted tabular-nums">
                  avg {{ b.avg_cost_minor | money }}
                </span>
                <span class="w-28 text-right tabular-nums">{{ b.value_minor | money }}</span>
              </li>
            }
          </ul>
        }
      </ui-card>

      <ui-card flush>
        <div class="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
          <h2 class="flex-1 font-semibold text-fg">Stock card</h2>
          <label class="sr-only" for="it-store">Store</label>
          <select
            uiSelect
            id="it-store"
            class="w-44"
            [ngModel]="storeId()"
            (ngModelChange)="storeId.set($event); loadLedger()"
          >
            <option value="">All stores</option>
            @for (s of stores(); track s.id) {
              <option [value]="s.id">{{ s.name }}</option>
            }
          </select>
        </div>
        @if (ledger() === null) {
          <div class="p-4"><ui-skeleton class="h-24" /></div>
        } @else if (!ledger()!.length) {
          <ui-empty-state
            icon="archive"
            title="No movements yet"
            description="Receive stock to start the card."
          />
        } @else {
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead class="border-b border-border text-left text-xs text-fg-muted">
                <tr>
                  <th class="px-4 py-2 font-medium">Date</th>
                  <th class="px-4 py-2 font-medium">Entry</th>
                  <th class="px-4 py-2 font-medium">Store · to / from</th>
                  <th class="px-4 py-2 text-right font-medium">In / out</th>
                  <th class="px-4 py-2 text-right font-medium">Unit cost</th>
                  <th class="px-4 py-2 text-right font-medium">Balance</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-border">
                @for (m of ledger(); track m.id) {
                  <tr>
                    <td class="px-4 py-2 whitespace-nowrap">{{ m.date | date: 'd MMM y' }}</td>
                    <td class="px-4 py-2 whitespace-nowrap">
                      {{ m.entry_no }}
                      <ui-badge [tone]="tone(m.type)" class="ml-1">{{ label(m.type) }}</ui-badge>
                    </td>
                    <td class="px-4 py-2 text-fg-muted">
                      {{ m.store_name }}
                      @if (m.issued_to || m.reference) {
                        · {{ m.issued_to || m.reference }}
                      }
                    </td>
                    <td
                      class="px-4 py-2 text-right tabular-nums"
                      [class.text-success]="m.qty > 0"
                      [class.text-danger]="m.qty < 0"
                    >
                      {{ m.qty > 0 ? '+' : '' }}{{ fmt(m.qty) }}
                    </td>
                    <td class="px-4 py-2 text-right tabular-nums">
                      {{ m.unit_cost_minor | money }}
                    </td>
                    <td class="px-4 py-2 text-right font-medium tabular-nums">
                      {{ fmt(m.balance_qty) }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </ui-card>
    } @else {
      <ui-page-header title="Item" />
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    }
  `,
})
export class ItemPage implements OnInit {
  readonly id = input.required<string>();
  private readonly api = inject(InventoryApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly managePerm = MANAGE;
  protected readonly stockPerm = STOCK;
  protected readonly fmt = qty;
  protected readonly label = typeLabel;
  protected readonly tone = typeTone;
  protected readonly present = Boolean;
  protected readonly item = signal<Item | null>(null);
  protected readonly balances = signal<Balance[] | null>(null);
  protected readonly ledger = signal<Movement[] | null>(null);
  protected readonly stores = signal<Store[]>([]);
  protected readonly storeId = signal('');
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.load();
    firstValueFrom(this.api.stores()).then(
      (s) => this.stores.set(s),
      () => undefined,
    );
  }

  async load(): Promise<void> {
    this.error.set(null);
    try {
      const [it, bal] = await Promise.all([
        firstValueFrom(this.api.item(this.id())),
        firstValueFrom(this.api.stock(undefined, this.id())),
      ]);
      this.item.set(it);
      this.balances.set(bal);
      void this.loadLedger();
    } catch (e) {
      this.error.set(ivError(e));
    }
  }

  async loadLedger(): Promise<void> {
    this.ledger.set(null);
    try {
      this.ledger.set(
        await firstValueFrom(this.api.ledger(this.id(), this.storeId() || undefined)),
      );
    } catch (e) {
      this.toast.error('Couldn’t load the stock card', ivError(e));
      this.ledger.set([]);
    }
  }

  protected async edit(it: Item): Promise<void> {
    try {
      const [categories, units] = await Promise.all([
        firstValueFrom(this.api.categories()),
        firstValueFrom(this.api.units()),
      ]);
      this.drawer
        .open<Item, ItemFormData>(ItemDrawer, {
          item: it,
          categories,
          units,
          save: (input) => firstValueFrom(this.api.saveItem(it.id, input)),
        })
        .closed.subscribe((saved) => {
          if (!saved) return;
          this.toast.success('Item saved');
          this.item.set(saved);
        });
    } catch (e) {
      this.toast.error('Couldn’t load the setup', ivError(e));
    }
  }

  protected async entry(type: EntryType): Promise<void> {
    const it = this.item();
    if (!it) return;
    this.drawer
      .open<Entry, EntryFormData>(EntryDrawer, {
        type,
        stores: this.stores().filter((s) => s.active),
        items: [it],
        itemId: it.id,
        storeId: this.storeId() || undefined,
        save: (input) => firstValueFrom(this.api.createEntry(input)),
      })
      .closed.subscribe((e) => {
        if (!e) return;
        this.toast.success(`${e.entry_no} saved`);
        void this.load();
      });
  }

  protected async remove(it: Item): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `Delete ${it.name}?`,
      message: 'It has no stock history, so it can be removed completely.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.removeItem(it.id));
      this.toast.success('Item deleted');
      void this.router.navigate(['/inventory']);
    } catch (e) {
      this.toast.error('Couldn’t delete it', ivError(e));
    }
  }
}
