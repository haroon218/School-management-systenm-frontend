import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCombobox, type ComboOption } from '../../../shared/ui/combobox/combobox';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import {
  ivError,
  parseQty,
  type Item,
  type POInput,
  type PurchaseOrder,
  type Store,
  type Vendor,
} from '../data-access/inventory.models';
import { IvError } from './error-alert';

export interface POFormData {
  order?: PurchaseOrder;
  vendors: Vendor[];
  stores: Store[];
  items: Item[];
  save: (input: POInput) => Promise<PurchaseOrder>;
}

interface LineForm {
  key: number;
  itemId: string | null;
  qty: string;
  cost: string;
}

/** Raise or edit a purchase order. */
@Component({
  selector: 'app-po-drawer',
  imports: [
    FormsModule,
    IvError,
    MoneyPipe,
    UiButton,
    UiCombobox,
    UiDatePicker,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="order ? 'Edit ' + order.po_no : 'New purchase order'"
      description="Goods received against the order go into its store and raise a bill for the vendor."
    >
      <app-iv-error [message]="error()" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save(false)">
        <ui-form-field label="Vendor" for="po-vendor" required>
          <select uiSelect id="po-vendor" name="vendor" [(ngModel)]="vendorId">
            <option [ngValue]="null" disabled>Choose a vendor</option>
            @for (v of data.vendors; track v.id) {
              <option [ngValue]="v.id">{{ v.name }}</option>
            }
          </select>
        </ui-form-field>
        <ui-form-field label="Deliver to" for="po-store" required>
          <select uiSelect id="po-store" name="store" [(ngModel)]="storeId">
            <option [ngValue]="null" disabled>Choose a store</option>
            @for (s of data.stores; track s.id) {
              <option [ngValue]="s.id">{{ s.name }}</option>
            }
          </select>
        </ui-form-field>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Order date" for="po-date" required>
            <ui-date-picker id="po-date" name="date" [(ngModel)]="date" />
          </ui-form-field>
          <ui-form-field label="Expected by" for="po-expected">
            <ui-date-picker id="po-expected" name="expected" [(ngModel)]="expected" />
          </ui-form-field>
        </div>

        <fieldset class="flex flex-col gap-2">
          <legend class="mb-1 text-sm font-medium text-fg">Items</legend>
          @for (l of lines(); track l.key; let i = $index) {
            <div class="grid grid-cols-[1fr_5.5rem_7rem_auto] items-end gap-2">
              <div>
                <label class="sr-only" [for]="'po-item-' + i">Item {{ i + 1 }}</label>
                <ui-combobox
                  [id]="'po-item-' + i"
                  [name]="'item' + i"
                  placeholder="Choose an item"
                  [options]="itemOptions()"
                  [(ngModel)]="l.itemId"
                  (ngModelChange)="touch()"
                />
              </div>
              <div>
                <label class="sr-only" [for]="'po-qty-' + i">Quantity {{ i + 1 }}</label>
                <input
                  uiInput
                  [id]="'po-qty-' + i"
                  [name]="'qty' + i"
                  inputmode="decimal"
                  placeholder="Qty"
                  [(ngModel)]="l.qty"
                  (ngModelChange)="touch()"
                />
              </div>
              <div>
                <label class="sr-only" [for]="'po-cost-' + i">Unit cost {{ i + 1 }}</label>
                <input
                  uiInput
                  [id]="'po-cost-' + i"
                  [name]="'cost' + i"
                  inputmode="decimal"
                  placeholder="Unit cost"
                  [(ngModel)]="l.cost"
                  (ngModelChange)="touch()"
                />
              </div>
              <button
                uiButton
                variant="ghost"
                size="sm"
                type="button"
                [attr.aria-label]="'Remove line ' + (i + 1)"
                [disabled]="lines().length === 1"
                (click)="removeLine(l.key)"
              >
                <ui-icon name="x" [size]="16" />
              </button>
            </div>
          }
          <div class="flex items-center gap-3">
            <button uiButton variant="outline" size="sm" type="button" (click)="addLine()">
              Add item
            </button>
            <span class="ml-auto text-sm text-fg-muted" data-testid="po-total">
              Total {{ total() | money }}
            </span>
          </div>
        </fieldset>

        <ui-form-field label="Notes" for="po-notes">
          <textarea
            uiInput
            id="po-notes"
            name="notes"
            rows="2"
            maxlength="500"
            [(ngModel)]="notes"
          ></textarea>
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        @if (!order || order.status === 'draft') {
          <button
            uiButton
            variant="outline"
            type="button"
            [loading]="saving()"
            (click)="save(false)"
          >
            Save draft
          </button>
          <button uiButton type="button" [loading]="saving()" (click)="save(true)">
            Place order
          </button>
        } @else {
          <button uiButton type="button" [loading]="saving()" (click)="save(false)">Save</button>
        }
      </div>
    </ui-drawer-shell>
  `,
})
export class PODrawer {
  protected readonly data = inject<POFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<PurchaseOrder>>(DialogRef);
  protected readonly order = this.data.order;
  protected vendorId: string | null =
    this.order?.vendor_id ?? (this.data.vendors.length === 1 ? this.data.vendors[0].id : null);
  protected storeId: string | null =
    this.order?.store_id ?? (this.data.stores.length === 1 ? this.data.stores[0].id : null);
  protected date: string | null = this.order?.order_date ?? todayIso();
  protected expected: string | null = this.order?.expected_date ?? null;
  protected notes = this.order?.notes ?? '';
  private key = 0;
  protected readonly lines = signal<LineForm[]>(
    this.order?.lines?.map((l) => ({
      key: ++this.key,
      itemId: l.item_id,
      qty: String(l.qty),
      cost: String(fromMinor(l.unit_cost_minor)),
    })) ?? [{ key: ++this.key, itemId: null, qty: '', cost: '' }],
  );
  private readonly version = signal(0);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly itemOptions = computed<ComboOption[]>(() =>
    this.data.items
      .filter((i) => i.active)
      .map((i) => ({
        value: i.id,
        label: i.name,
        hint: [i.sku, i.unit_symbol].filter(Boolean).join(' · '),
      })),
  );
  protected readonly total = computed(() => {
    this.version();
    return this.lines().reduce((n, l) => {
      const q = parseQty(l.qty);
      const c = toMinor(String(l.cost));
      return Number.isFinite(q) && c !== null ? n + Math.round(q * c) : n;
    }, 0);
  });

  protected touch(): void {
    this.version.update((v) => v + 1);
  }

  protected addLine(): void {
    this.lines.update((l) => [...l, { key: ++this.key, itemId: null, qty: '', cost: '' }]);
  }

  protected removeLine(key: number): void {
    this.lines.update((l) => l.filter((x) => x.key !== key));
  }

  protected async save(place: boolean): Promise<void> {
    this.error.set(null);
    if (!this.vendorId) return this.error.set('Choose the vendor.');
    if (!this.storeId) return this.error.set('Choose the store to deliver to.');
    if (!this.date) return this.error.set('Choose the order date.');
    if (this.expected && this.expected < this.date)
      return this.error.set('The expected date can’t be before the order date.');
    const lines = [];
    const seen = new Set<string>();
    for (const [i, l] of this.lines().entries()) {
      const n = i + 1;
      if (!l.itemId) return this.error.set(`Choose the item on line ${n}.`);
      if (seen.has(l.itemId)) return this.error.set('Each item can appear only once.');
      seen.add(l.itemId);
      const q = parseQty(l.qty);
      if (!Number.isFinite(q) || q <= 0) return this.error.set(`Enter a quantity on line ${n}.`);
      const item = this.data.items.find((x) => x.id === l.itemId)!;
      if (!item.decimals && !Number.isInteger(q))
        return this.error.set(`${item.name} is counted in whole ${item.unit_symbol}.`);
      const c = toMinor(String(l.cost));
      if (c === null) return this.error.set(`Enter the unit cost on line ${n}, like 150.`);
      lines.push({ item_id: l.itemId, qty: q, unit_cost_minor: c });
    }
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          vendor_id: this.vendorId,
          store_id: this.storeId,
          order_date: this.date,
          expected_date: this.expected || undefined,
          notes: this.notes.trim() || undefined,
          place,
          lines,
        }),
      );
    } catch (e) {
      this.error.set(ivError(e, 'Couldn’t save the order.'));
    } finally {
      this.saving.set(false);
    }
  }
}
