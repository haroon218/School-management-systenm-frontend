import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCombobox, type ComboOption } from '../../../shared/ui/combobox/combobox';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { toMinor } from '../../../shared/utils/money';
import { InventoryApi } from '../data-access/inventory.api';
import {
  ENTRY_TYPES,
  ivError,
  parseQty,
  qty,
  type Balance,
  type Entry,
  type EntryInput,
  type EntryType,
  type Item,
  type Store,
} from '../data-access/inventory.models';
import { IvError } from './error-alert';

export interface EntryFormData {
  type: EntryType;
  stores: Store[];
  items: Item[];
  storeId?: string;
  itemId?: string;
  save: (input: EntryInput) => Promise<Entry>;
}

interface LineForm {
  key: number;
  itemId: string | null;
  qty: string;
  cost: string;
}

/** Record a stock entry: receive, issue, transfer, return or adjust. */
@Component({
  selector: 'app-entry-drawer',
  imports: [
    FormsModule,
    IvError,
    MoneyPipe,
    UiButton,
    UiCombobox,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell [title]="title()" [description]="hint()">
      <app-iv-error [message]="error()" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Type" for="en-type" required>
            <select
              uiSelect
              id="en-type"
              name="type"
              [ngModel]="type()"
              (ngModelChange)="type.set($event)"
            >
              @for (t of types; track t[0]) {
                <option [value]="t[0]">{{ t[1] }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Date" for="en-date" required>
            <input uiInput id="en-date" name="date" type="date" [max]="today" [(ngModel)]="date" />
          </ui-form-field>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field
            [label]="type() === 'transfer' ? 'From store' : 'Store'"
            for="en-store"
            required
          >
            <select
              uiSelect
              id="en-store"
              name="store"
              [ngModel]="storeId()"
              (ngModelChange)="pickStore($event)"
            >
              <option [ngValue]="null" disabled>Choose</option>
              @for (s of data.stores; track s.id) {
                <option [ngValue]="s.id">{{ s.name }}</option>
              }
            </select>
          </ui-form-field>
          @if (type() === 'transfer') {
            <ui-form-field label="To store" for="en-to" required>
              <select uiSelect id="en-to" name="to" [(ngModel)]="toStoreId">
                <option [ngValue]="null" disabled>Choose</option>
                @for (s of data.stores; track s.id) {
                  @if (s.id !== storeId()) {
                    <option [ngValue]="s.id">{{ s.name }}</option>
                  }
                }
              </select>
            </ui-form-field>
          }
        </div>
        @if (type() === 'issue' || type() === 'return') {
          <ui-form-field
            [label]="type() === 'issue' ? 'Issued to (staff)' : 'Returned by (staff)'"
            for="en-emp"
          >
            <ui-combobox
              id="en-emp"
              name="emp"
              remote
              placeholder="Name or employee code"
              emptyText="Type at least 2 characters"
              [(ngModel)]="employeeId"
              [options]="found()"
              [loading]="searching()"
              (search)="search($event)"
            />
          </ui-form-field>
          @if (!employeeId) {
            <ui-form-field
              [label]="type() === 'issue' ? 'Or to a class, department or person' : 'Or from'"
              for="en-to-name"
            >
              <input
                uiInput
                id="en-to-name"
                name="toname"
                maxlength="120"
                placeholder="Class 5 A"
                [(ngModel)]="issuedTo"
              />
            </ui-form-field>
          }
        }

        <fieldset class="flex flex-col gap-2">
          <legend class="mb-1 text-sm font-medium text-fg">Items</legend>
          @for (l of lines(); track l.key; let i = $index) {
            <div
              class="grid grid-cols-[1fr_6rem_auto] items-end gap-2"
              [class.grid-cols-[1fr_6rem_7rem_auto]]="showCost()"
            >
              <div>
                <label class="sr-only" [for]="'en-item-' + i">Item {{ i + 1 }}</label>
                <ui-combobox
                  [id]="'en-item-' + i"
                  [name]="'item' + i"
                  placeholder="Choose an item"
                  [options]="itemOptions()"
                  [(ngModel)]="l.itemId"
                />
              </div>
              <div>
                <label class="sr-only" [for]="'en-qty-' + i">Quantity {{ i + 1 }}</label>
                <input
                  uiInput
                  [id]="'en-qty-' + i"
                  [name]="'qty' + i"
                  inputmode="decimal"
                  [placeholder]="type() === 'adjust' ? '±0' : 'Qty'"
                  [(ngModel)]="l.qty"
                />
              </div>
              @if (showCost()) {
                <div>
                  <label class="sr-only" [for]="'en-cost-' + i">Unit cost {{ i + 1 }}</label>
                  <input
                    uiInput
                    [id]="'en-cost-' + i"
                    [name]="'cost' + i"
                    inputmode="decimal"
                    placeholder="Unit cost"
                    [(ngModel)]="l.cost"
                  />
                </div>
              }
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
              @if (inStore(l.itemId); as b) {
                <p class="col-span-full -mt-1 text-xs text-fg-muted">
                  {{ fmt(b.qty) }} {{ b.unit_symbol }} in store · average
                  {{ b.avg_cost_minor | money }}
                </p>
              }
            </div>
          }
          <button
            uiButton
            variant="outline"
            size="sm"
            type="button"
            class="self-start"
            (click)="addLine()"
          >
            Add item
          </button>
          @if (showCost()) {
            <p class="text-xs text-fg-muted">
              Leave the unit cost blank to use the current average.
            </p>
          }
        </fieldset>

        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Reference" for="en-ref" hint="Delivery note, bill no.">
            <input uiInput id="en-ref" name="ref" maxlength="80" [(ngModel)]="reference" />
          </ui-form-field>
          <ui-form-field label="Notes" for="en-notes" [required]="type() === 'adjust'">
            <input uiInput id="en-notes" name="notes" maxlength="500" [(ngModel)]="notes" />
          </ui-form-field>
        </div>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Save entry</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class EntryDrawer {
  protected readonly data = inject<EntryFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Entry>>(DialogRef);
  private readonly api = inject(InventoryApi);
  protected readonly types = ENTRY_TYPES;
  protected readonly today = todayIso();
  protected readonly fmt = qty;
  protected readonly type = signal<EntryType>(this.data.type);
  protected readonly storeId = signal<string | null>(
    this.data.storeId ?? (this.data.stores.length === 1 ? this.data.stores[0].id : null),
  );
  protected toStoreId: string | null = null;
  protected date = todayIso();
  protected employeeId: string | null = null;
  protected issuedTo = '';
  protected reference = '';
  protected notes = '';
  private key = 0;
  protected readonly lines = signal<LineForm[]>([
    { key: ++this.key, itemId: this.data.itemId ?? null, qty: '', cost: '' },
  ]);
  protected readonly balances = signal<Balance[]>([]);
  protected readonly found = signal<ComboOption[]>([]);
  protected readonly searching = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  protected readonly title = computed(
    () =>
      ({
        receive: 'Receive stock',
        issue: 'Issue stock',
        transfer: 'Transfer stock',
        return: 'Return stock',
        adjust: 'Adjust stock',
      })[this.type()],
  );
  protected readonly hint = computed(() => ENTRY_TYPES.find((t) => t[0] === this.type())![2]);
  protected readonly showCost = computed(() =>
    ['receive', 'return', 'adjust'].includes(this.type()),
  );
  protected readonly itemOptions = computed<ComboOption[]>(() =>
    this.data.items.map((i) => ({
      value: i.id,
      label: i.name,
      hint: [i.sku, i.unit_symbol].filter(Boolean).join(' · '),
    })),
  );

  constructor() {
    if (this.storeId()) void this.loadBalances(this.storeId()!);
  }

  protected pickStore(id: string): void {
    this.storeId.set(id);
    if (this.toStoreId === id) this.toStoreId = null;
    void this.loadBalances(id);
  }

  private async loadBalances(id: string): Promise<void> {
    try {
      const list = await firstValueFrom(this.api.stock(id));
      if (this.storeId() === id) this.balances.set(list);
    } catch {
      this.balances.set([]);
    }
  }

  protected inStore(itemId: string | null): Balance | undefined {
    return itemId ? this.balances().find((b) => b.item_id === itemId) : undefined;
  }

  protected addLine(): void {
    this.lines.update((l) => [...l, { key: ++this.key, itemId: null, qty: '', cost: '' }]);
  }

  protected removeLine(key: number): void {
    this.lines.update((l) => l.filter((x) => x.key !== key));
  }

  protected async search(q: string): Promise<void> {
    const mine = ++this.seq;
    if (q.trim().length < 2) return;
    this.searching.set(true);
    try {
      const list = await firstValueFrom(this.api.findEmployees(q.trim()));
      if (mine === this.seq)
        this.found.set(
          list.map((p) => ({
            value: p.id,
            label: p.name,
            hint: [p.code, p.detail].filter(Boolean).join(' · '),
          })),
        );
    } catch {
      if (mine === this.seq) this.found.set([]);
    } finally {
      if (mine === this.seq) this.searching.set(false);
    }
  }

  protected async save(): Promise<void> {
    this.error.set(null);
    const type = this.type();
    const store = this.storeId();
    if (!store) return this.error.set('Choose the store.');
    if (type === 'transfer' && !this.toStoreId)
      return this.error.set('Choose the store to move to.');
    if (!this.date) return this.error.set('Choose the date.');
    if (this.date > this.today) return this.error.set('The date can’t be in the future.');
    if (type === 'issue' && !this.employeeId && !this.issuedTo.trim())
      return this.error.set('Say who the stock was issued to.');
    if (type === 'adjust' && !this.notes.trim())
      return this.error.set('Say why the stock is being adjusted.');
    const lines = [];
    const seen = new Set<string>();
    for (const [i, l] of this.lines().entries()) {
      const n = i + 1;
      if (!l.itemId) return this.error.set(`Choose the item on line ${n}.`);
      if (seen.has(l.itemId)) return this.error.set('Each item can appear only once.');
      seen.add(l.itemId);
      const q = parseQty(l.qty);
      if (!Number.isFinite(q) || q === 0 || (type !== 'adjust' && q < 0))
        return this.error.set(`Enter a quantity on line ${n}.`);
      const item = this.data.items.find((x) => x.id === l.itemId)!;
      if (!item.decimals && !Number.isInteger(q))
        return this.error.set(`${item.name} is counted in whole ${item.unit_symbol}.`);
      let cost: number | undefined;
      if (this.showCost() && q > 0 && String(l.cost).trim()) {
        const c = toMinor(String(l.cost));
        if (c === null) return this.error.set(`Enter the unit cost on line ${n}, like 150.`);
        cost = c;
      }
      lines.push({ item_id: l.itemId, qty: q, unit_cost_minor: cost });
    }
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          type,
          store_id: store,
          to_store_id: type === 'transfer' ? this.toStoreId! : undefined,
          entry_date: this.date,
          issued_to_employee_id:
            (type === 'issue' || type === 'return') && this.employeeId
              ? this.employeeId
              : undefined,
          issued_to:
            (type === 'issue' || type === 'return') && !this.employeeId && this.issuedTo.trim()
              ? this.issuedTo.trim()
              : undefined,
          reference: this.reference.trim() || undefined,
          notes: this.notes.trim() || undefined,
          lines,
        }),
      );
    } catch (e) {
      this.error.set(ivError(e, 'Couldn’t save the entry.'));
    } finally {
      this.saving.set(false);
    }
  }
}
