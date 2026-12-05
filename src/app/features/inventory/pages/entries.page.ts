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
import { EntryDrawer, type EntryFormData } from '../components/entry.drawer';
import { InventoryNav } from '../components/inventory-nav';
import { InventoryApi } from '../data-access/inventory.api';
import {
  ENTRY_TYPES,
  ivError,
  qty,
  typeLabel,
  typeTone,
  type Entry,
  type EntryType,
  type Store,
} from '../data-access/inventory.models';
import { STOCK } from '../data-access/inventory.perms';

/** `/inventory/entries` — every receipt, issue, transfer, return and adjustment. */
@Component({
  selector: 'app-entries-page',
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
      <ng-container *hasPermission="stockPerm">
        <label class="sr-only" for="en-new">New entry type</label>
        <select uiSelect id="en-new" class="w-36" [(ngModel)]="newType">
          @for (t of types; track t[0]) {
            <option [value]="t[0]">{{ t[1] }}</option>
          }
        </select>
        <button uiButton icon="plus" (click)="create()">New entry</button>
      </ng-container>
    </ui-page-header>
    <app-inventory-nav />

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <input
        uiInput
        class="min-w-48 flex-1"
        type="search"
        aria-label="Search entries"
        placeholder="Entry number, person or reference"
        [ngModel]="q()"
        (ngModelChange)="typed($event)"
      />
      <label class="sr-only" for="en-type">Type</label>
      <select
        uiSelect
        id="en-type"
        class="w-36"
        [ngModel]="type()"
        (ngModelChange)="type.set($event)"
      >
        <option value="">All types</option>
        @for (t of types; track t[0]) {
          <option [value]="t[0]">{{ t[1] }}</option>
        }
      </select>
      <label class="sr-only" for="en-store">Store</label>
      <select
        uiSelect
        id="en-store"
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
        <ui-empty-state icon="circle-alert" title="Couldn't load entries" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (entries() === null) {
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    } @else if (!entries()!.length) {
      <ui-card>
        <ui-empty-state
          icon="archive"
          title="No stock entries"
          description="Receipts, issues and transfers show up here."
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <ul class="divide-y divide-border">
          @for (e of entries(); track e.id) {
            <li [attr.data-testid]="'entry-' + e.entry_no">
              <button
                type="button"
                class="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-left text-sm hover:bg-surface-muted"
                [attr.aria-expanded]="open() === e.id"
                (click)="toggle(e)"
              >
                <span class="w-24 font-medium text-fg">{{ e.entry_no }}</span>
                <ui-badge [tone]="tone(e.type)">{{ label(e.type) }}</ui-badge>
                <span class="min-w-40 flex-1 text-fg-muted">
                  {{ e.store_name }}
                  @if (e.to_store_name) {
                    → {{ e.to_store_name }}
                  }
                  @if (e.issued_to) {
                    · {{ e.issued_to }}
                  }
                  @if (e.reference) {
                    · {{ e.reference }}
                  }
                </span>
                <span class="text-fg-muted">{{ e.entry_date | date: 'd MMM y' }}</span>
                <span class="w-16 text-right text-fg-muted">
                  {{ e.line_count }} {{ e.line_count === 1 ? 'line' : 'lines' }}
                </span>
                <span class="w-28 text-right tabular-nums">{{ e.value_minor | money }}</span>
              </button>
              @if (open() === e.id) {
                <div class="border-t border-border bg-surface-muted px-4 py-3">
                  @if (detail(); as d) {
                    <table class="w-full text-sm" data-testid="entry-lines">
                      <thead class="text-left text-xs text-fg-muted">
                        <tr>
                          <th class="py-1 font-medium">Item</th>
                          <th class="py-1 text-right font-medium">Qty</th>
                          <th class="py-1 text-right font-medium">Unit cost</th>
                          <th class="py-1 text-right font-medium">Value</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (l of d.lines ?? []; track l.item_id) {
                          <tr>
                            <td class="py-1">{{ l.item_name }}</td>
                            <td class="py-1 text-right tabular-nums">
                              {{ fmt(l.qty) }} {{ l.unit_symbol }}
                            </td>
                            <td class="py-1 text-right tabular-nums">
                              {{ l.unit_cost_minor | money }}
                            </td>
                            <td class="py-1 text-right tabular-nums">
                              {{ l.value_minor | money }}
                            </td>
                          </tr>
                        }
                      </tbody>
                    </table>
                    <p class="mt-2 text-xs text-fg-muted">
                      By {{ d.created_by_name || '—' }}
                      @if (d.notes) {
                        · {{ d.notes }}
                      }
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
export class EntriesPage implements OnDestroy {
  private readonly api = inject(InventoryApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  protected readonly stockPerm = STOCK;
  protected readonly types = ENTRY_TYPES;
  protected readonly label = typeLabel;
  protected readonly tone = typeTone;
  protected readonly fmt = qty;
  protected newType: EntryType = 'issue';
  protected readonly q = signal('');
  protected readonly type = signal('');
  protected readonly storeId = signal('');
  protected readonly stores = signal<Store[]>([]);
  protected readonly entries = signal<Entry[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly open = signal<string | null>(null);
  protected readonly detail = signal<Entry | null>(null);
  private timer?: ReturnType<typeof setTimeout>;
  private seq = 0;

  constructor() {
    firstValueFrom(this.api.stores()).then(
      (s) => this.stores.set(s),
      () => undefined,
    );
    effect(() => {
      this.q();
      this.type();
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
    this.entries.set(null);
    try {
      const list = await firstValueFrom(
        this.api.entries({
          q: this.q() || undefined,
          type: this.type() || undefined,
          store_id: this.storeId() || undefined,
        }),
      );
      if (mine === this.seq) this.entries.set(list);
    } catch (e) {
      if (mine === this.seq) this.error.set(ivError(e));
    }
  }

  protected async toggle(e: Entry): Promise<void> {
    if (this.open() === e.id) {
      this.open.set(null);
      return;
    }
    this.open.set(e.id);
    this.detail.set(null);
    try {
      const d = await firstValueFrom(this.api.entry(e.id));
      if (this.open() === e.id) this.detail.set(d);
    } catch (err) {
      this.toast.error('Couldn’t load the entry', ivError(err));
      this.open.set(null);
    }
  }

  protected async create(): Promise<void> {
    try {
      const items = await firstValueFrom(this.api.items({}));
      this.drawer
        .open<Entry, EntryFormData>(EntryDrawer, {
          type: this.newType,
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
