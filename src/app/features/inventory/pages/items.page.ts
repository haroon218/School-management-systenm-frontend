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
import { UiCheckbox, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { EntryDrawer, type EntryFormData } from '../components/entry.drawer';
import { InventoryNav } from '../components/inventory-nav';
import { ItemDrawer, type ItemFormData } from '../components/item.drawer';
import { InventoryApi } from '../data-access/inventory.api';
import {
  ivError,
  qty,
  type Category,
  type Entry,
  type Item,
  type Store,
} from '../data-access/inventory.models';
import { MANAGE, STOCK } from '../data-access/inventory.perms';

/** `/inventory` — items with what's in stock and what's running low. */
@Component({
  selector: 'app-items-page',
  imports: [
    FormsModule,
    HasPermissionDirective,
    InventoryNav,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiCheckbox,
    UiEmptyState,
    UiIcon,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header title="Inventory" description="What the school keeps in its stores.">
      <button uiButton variant="outline" *hasPermission="stockPerm" (click)="receive()">
        Receive stock
      </button>
      <button uiButton icon="plus" *hasPermission="managePerm" (click)="create()">New item</button>
    </ui-page-header>
    <app-inventory-nav />

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <div class="relative min-w-56 flex-1">
        <ui-icon
          name="search"
          [size]="16"
          class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-muted"
        />
        <input
          uiInput
          class="pl-9!"
          type="search"
          aria-label="Search items"
          placeholder="Name or SKU"
          [ngModel]="q()"
          (ngModelChange)="typed($event)"
        />
      </div>
      <label class="sr-only" for="iv-cat">Category</label>
      <select
        uiSelect
        id="iv-cat"
        class="w-40"
        [ngModel]="categoryId()"
        (ngModelChange)="categoryId.set($event)"
      >
        <option value="">All categories</option>
        @for (c of categories(); track c.id) {
          <option [value]="c.id">{{ c.name }}</option>
        }
      </select>
      <label class="sr-only" for="iv-store">Store</label>
      <select
        uiSelect
        id="iv-store"
        class="w-40"
        [ngModel]="storeId()"
        (ngModelChange)="storeId.set($event)"
      >
        <option value="">All stores</option>
        @for (s of stores(); track s.id) {
          <option [value]="s.id">{{ s.name }}</option>
        }
      </select>
      <label class="flex items-center gap-2 text-sm text-fg-muted">
        <input type="checkbox" uiCheckbox [ngModel]="low()" (ngModelChange)="low.set($event)" />
        Running low
      </label>
      <label class="flex items-center gap-2 text-sm text-fg-muted">
        <input
          type="checkbox"
          uiCheckbox
          [ngModel]="archived()"
          (ngModelChange)="archived.set($event)"
        />
        Archived
      </label>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load items" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (items() === null) {
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    } @else if (!items()!.length) {
      <ui-card>
        <ui-empty-state
          icon="archive"
          title="No items"
          [description]="
            q() || categoryId() || low()
              ? 'Nothing matches your filters.'
              : 'Add the things your stores keep, then receive their opening stock.'
          "
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="border-b border-border text-left text-xs text-fg-muted">
              <tr>
                <th class="px-4 py-2 font-medium">Item</th>
                <th class="px-4 py-2 font-medium">Category</th>
                <th class="px-4 py-2 text-right font-medium">In stock</th>
                <th class="px-4 py-2 text-right font-medium">Value</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (i of items(); track i.id) {
                <tr [attr.data-testid]="'item-' + i.name">
                  <td class="px-4 py-2.5">
                    <a
                      class="font-medium text-fg hover:underline"
                      [routerLink]="['/inventory/items', i.id]"
                      >{{ i.name }}</a
                    >
                    @if (i.sku) {
                      <div class="text-xs text-fg-muted">{{ i.sku }}</div>
                    }
                  </td>
                  <td class="px-4 py-2.5 text-fg-muted">{{ i.category_name || '—' }}</td>
                  <td class="px-4 py-2.5 text-right whitespace-nowrap tabular-nums">
                    {{ fmt(i.qty) }} {{ i.unit_symbol }}
                    @if (i.low) {
                      <ui-badge tone="warning" class="ml-1">Low</ui-badge>
                    }
                    @if (!i.active) {
                      <ui-badge class="ml-1">Archived</ui-badge>
                    }
                  </td>
                  <td class="px-4 py-2.5 text-right tabular-nums">{{ i.value_minor | money }}</td>
                </tr>
              }
            </tbody>
            <tfoot class="border-t border-border text-sm">
              <tr>
                <td class="px-4 py-2 font-medium" colspan="3">Total value</td>
                <td class="px-4 py-2 text-right font-medium tabular-nums">{{ total() | money }}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </ui-card>
    }
  `,
})
export class ItemsPage implements OnDestroy {
  private readonly api = inject(InventoryApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly managePerm = MANAGE;
  protected readonly stockPerm = STOCK;
  protected readonly fmt = qty;
  protected readonly q = signal('');
  protected readonly categoryId = signal('');
  protected readonly storeId = signal('');
  protected readonly low = signal(false);
  protected readonly archived = signal(false);
  protected readonly categories = signal<Category[]>([]);
  protected readonly stores = signal<Store[]>([]);
  protected readonly items = signal<Item[] | null>(null);
  protected readonly error = signal<string | null>(null);
  private timer?: ReturnType<typeof setTimeout>;
  private seq = 0;

  constructor() {
    firstValueFrom(this.api.categories()).then(
      (c) => this.categories.set(c),
      () => undefined,
    );
    firstValueFrom(this.api.stores()).then(
      (s) => this.stores.set(s),
      () => undefined,
    );
    effect(() => {
      this.q();
      this.categoryId();
      this.storeId();
      this.low();
      this.archived();
      untracked(() => void this.load());
    });
  }

  ngOnDestroy(): void {
    clearTimeout(this.timer);
  }

  protected total(): number {
    return (this.items() ?? []).reduce((n, i) => n + i.value_minor, 0);
  }

  protected typed(v: string): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.q.set(v.trim()), 300);
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.items.set(null);
    try {
      const list = await firstValueFrom(
        this.api.items({
          q: this.q() || undefined,
          category_id: this.categoryId() || undefined,
          store_id: this.storeId() || undefined,
          low: this.low(),
          archived: this.archived(),
        }),
      );
      if (mine === this.seq) this.items.set(list);
    } catch (e) {
      if (mine === this.seq) this.error.set(ivError(e));
    }
  }

  protected async create(): Promise<void> {
    try {
      const units = await firstValueFrom(this.api.units());
      this.drawer
        .open<Item, ItemFormData>(ItemDrawer, {
          categories: this.categories(),
          units,
          save: (input) => firstValueFrom(this.api.saveItem(null, input)),
        })
        .closed.subscribe((it) => {
          if (!it) return;
          this.toast.success('Item added', it.name);
          void this.router.navigate(['/inventory/items', it.id]);
        });
    } catch (e) {
      this.toast.error('Couldn’t load units', ivError(e));
    }
  }

  protected async receive(): Promise<void> {
    try {
      const items = await firstValueFrom(this.api.items({}));
      this.drawer
        .open<Entry, EntryFormData>(EntryDrawer, {
          type: 'receive',
          stores: this.stores().filter((s) => s.active),
          items,
          storeId: this.storeId() || undefined,
          save: (input) => firstValueFrom(this.api.createEntry(input)),
        })
        .closed.subscribe((e) => {
          if (!e) return;
          this.toast.success(`${e.entry_no} saved`);
          void this.load();
        });
    } catch (e) {
      this.toast.error('Couldn’t load items', ivError(e));
    }
  }
}
