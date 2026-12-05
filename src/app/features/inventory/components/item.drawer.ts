import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import {
  UiCheckbox,
  UiFormField,
  UiInput,
  UiSelect,
} from '../../../shared/ui/form-field/form-field';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import {
  ivError,
  parseQty,
  type Category,
  type Item,
  type ItemInput,
  type Unit,
} from '../data-access/inventory.models';
import { IvError } from './error-alert';

export interface ItemFormData {
  item?: Item;
  categories: Category[];
  units: Unit[];
  save: (input: ItemInput) => Promise<Item>;
}

/** Add or edit an item. */
@Component({
  selector: 'app-item-drawer',
  imports: [
    FormsModule,
    IvError,
    UiButton,
    UiCheckbox,
    UiDrawerShell,
    UiFormField,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell [title]="it ? 'Edit ' + it.name : 'New item'">
      <app-iv-error [message]="error()" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field label="Name" for="it-name" required>
          <input uiInput id="it-name" name="name" maxlength="120" [(ngModel)]="name" />
        </ui-form-field>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Unit" for="it-unit" required>
            <select
              uiSelect
              id="it-unit"
              name="unit"
              [ngModel]="unitId()"
              (ngModelChange)="unitId.set($event)"
            >
              <option [ngValue]="null" disabled>Choose</option>
              @for (u of data.units; track u.id) {
                <option [ngValue]="u.id">{{ u.name }} ({{ u.symbol }})</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Category" for="it-cat">
            <select uiSelect id="it-cat" name="cat" [(ngModel)]="categoryId">
              <option [ngValue]="null">None</option>
              @for (c of data.categories; track c.id) {
                <option [ngValue]="c.id">{{ c.name }}</option>
              }
            </select>
          </ui-form-field>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="SKU" for="it-sku" hint="Your own code, if any.">
            <input uiInput id="it-sku" name="sku" maxlength="40" [(ngModel)]="sku" />
          </ui-form-field>
          <ui-form-field label="Reorder at" for="it-reorder" hint="Flag as low at this quantity.">
            <input
              uiInput
              id="it-reorder"
              name="reorder"
              inputmode="decimal"
              [placeholder]="unit()?.symbol ?? ''"
              [(ngModel)]="reorder"
            />
          </ui-form-field>
        </div>
        <ui-form-field label="Description" for="it-desc">
          <input uiInput id="it-desc" name="desc" maxlength="500" [(ngModel)]="description" />
        </ui-form-field>
        <label class="flex items-center gap-2 text-sm">
          <input type="checkbox" uiCheckbox name="saleable" [(ngModel)]="saleable" />
          Sold in the school store
        </label>
        @if (saleable) {
          <ui-form-field label="Sale price" for="it-price" required>
            <input uiInput id="it-price" name="price" inputmode="decimal" [(ngModel)]="price" />
          </ui-form-field>
        }
        @if (it) {
          <label class="flex items-center gap-2 text-sm">
            <input type="checkbox" uiCheckbox name="active" [(ngModel)]="active" />
            In use (untick to archive)
          </label>
        }
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">
          {{ it ? 'Save' : 'Add item' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class ItemDrawer {
  protected readonly data = inject<ItemFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Item>>(DialogRef);
  protected readonly it = this.data.item;
  protected name = this.it?.name ?? '';
  protected readonly unitId = signal<string | null>(this.it?.unit_id ?? null);
  protected readonly unit = computed(() => this.data.units.find((u) => u.id === this.unitId()));
  protected categoryId: string | null = this.it?.category_id ?? null;
  protected sku = this.it?.sku ?? '';
  protected reorder = this.it?.reorder_level != null ? String(this.it.reorder_level) : '';
  protected description = this.it?.description ?? '';
  protected saleable = this.it?.is_saleable ?? false;
  protected price = this.it?.sale_price_minor != null ? fromMinor(this.it.sale_price_minor) : '';
  protected active = this.it?.active ?? true;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    this.error.set(null);
    if (!this.name.trim()) return this.error.set('Give the item a name.');
    const unit = this.unit();
    if (!unit) return this.error.set('Choose the unit it is counted in.');
    let reorder: number | null = null;
    if (String(this.reorder).trim()) {
      reorder = parseQty(this.reorder);
      if (!(reorder >= 0)) return this.error.set('Enter the reorder level as a number.');
      if (!unit.decimals && !Number.isInteger(reorder))
        return this.error.set(`${unit.name} is counted in whole numbers.`);
    }
    let price: number | null = null;
    if (this.saleable) {
      price = toMinor(String(this.price));
      if (price === null) return this.error.set('Enter the sale price, like 450.');
    }
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          name: this.name.trim(),
          unit_id: unit.id,
          category_id: this.categoryId,
          sku: this.sku.trim() || null,
          description: this.description.trim() || null,
          reorder_level: reorder,
          is_saleable: this.saleable,
          sale_price_minor: price,
          active: this.active,
        }),
      );
    } catch (e) {
      this.error.set(ivError(e, 'Couldn’t save the item.'));
    } finally {
      this.saving.set(false);
    }
  }
}
