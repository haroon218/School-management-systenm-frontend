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
import { fromMinor, toMinor } from '../../../shared/utils/money';
import { InventoryApi } from '../data-access/inventory.api';
import {
  PAYMENTS,
  ivError,
  parseQty,
  qty,
  type Balance,
  type Item,
  type Payment,
  type Sale,
  type SaleInput,
  type Store,
} from '../data-access/inventory.models';
import { IvError } from './error-alert';

export interface SaleFormData {
  stores: Store[];
  /** Saleable items. */
  items: Item[];
  storeId?: string;
  save: (input: SaleInput) => Promise<Sale>;
}

interface LineForm {
  key: number;
  itemId: string | null;
  qty: string;
  price: string;
}

/** Sell school store items to a student, for cash or on the fee account. */
@Component({
  selector: 'app-sale-drawer',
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
    <ui-drawer-shell
      title="New sale"
      description="The items leave the store; the total is paid in cash or goes on the student’s fee account."
    >
      <app-iv-error [message]="error()" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field label="Store" for="sl-store" required>
          <select
            uiSelect
            id="sl-store"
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
        <fieldset>
          <legend class="mb-1.5 text-sm font-medium text-fg">Payment</legend>
          <div class="flex flex-wrap gap-4 text-sm">
            @for (p of payments; track p[0]) {
              <label class="flex items-center gap-2">
                <input
                  type="radio"
                  name="payment"
                  [value]="p[0]"
                  [ngModel]="payment()"
                  (ngModelChange)="payment.set($event)"
                />
                {{ p[1] }}
              </label>
            }
          </div>
        </fieldset>
        <ui-form-field label="Student" for="sl-student" [required]="payment() === 'fee_ledger'">
          <ui-combobox
            id="sl-student"
            name="student"
            remote
            placeholder="Name or admission number"
            emptyText="Type at least 2 characters"
            [(ngModel)]="studentId"
            [options]="found()"
            [loading]="searching()"
            (search)="search($event)"
          />
        </ui-form-field>
        @if (payment() === 'cash' && !studentId) {
          <ui-form-field label="Or sold to" for="sl-buyer" hint="For a cash sale to someone else.">
            <input uiInput id="sl-buyer" name="buyer" maxlength="120" [(ngModel)]="buyer" />
          </ui-form-field>
        }

        <fieldset class="flex flex-col gap-2">
          <legend class="mb-1 text-sm font-medium text-fg">Items</legend>
          @for (l of lines(); track l.key; let i = $index) {
            <div class="grid grid-cols-[1fr_4.5rem_6.5rem_auto] items-end gap-2">
              <div>
                <label class="sr-only" [for]="'sl-item-' + i">Item {{ i + 1 }}</label>
                <ui-combobox
                  [id]="'sl-item-' + i"
                  [name]="'item' + i"
                  placeholder="Choose an item"
                  [options]="itemOptions()"
                  [ngModel]="l.itemId"
                  (ngModelChange)="pickItem(l, $event)"
                />
              </div>
              <div>
                <label class="sr-only" [for]="'sl-qty-' + i">Quantity {{ i + 1 }}</label>
                <input
                  uiInput
                  [id]="'sl-qty-' + i"
                  [name]="'qty' + i"
                  inputmode="decimal"
                  placeholder="Qty"
                  [(ngModel)]="l.qty"
                  (ngModelChange)="touch()"
                />
              </div>
              <div>
                <label class="sr-only" [for]="'sl-price-' + i">Price {{ i + 1 }}</label>
                <input
                  uiInput
                  [id]="'sl-price-' + i"
                  [name]="'price' + i"
                  inputmode="decimal"
                  placeholder="Price"
                  [(ngModel)]="l.price"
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
              @if (inStore(l.itemId); as b) {
                <p class="col-span-full -mt-1 text-xs text-fg-muted">
                  {{ fmt(b.qty) }} {{ b.unit_symbol }} in store
                </p>
              }
            </div>
          }
          <div class="flex items-center gap-3">
            <button uiButton variant="outline" size="sm" type="button" (click)="addLine()">
              Add item
            </button>
            <span class="ml-auto text-sm font-medium text-fg" data-testid="sale-total">
              Total {{ total() | money }}
            </span>
          </div>
        </fieldset>
        <ui-form-field label="Notes" for="sl-notes">
          <input uiInput id="sl-notes" name="notes" maxlength="500" [(ngModel)]="notes" />
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">
          {{ payment() === 'cash' ? 'Take payment' : 'Charge to fee account' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class SaleDrawer {
  protected readonly data = inject<SaleFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Sale>>(DialogRef);
  private readonly api = inject(InventoryApi);
  protected readonly payments = PAYMENTS;
  protected readonly fmt = qty;
  protected readonly storeId = signal<string | null>(
    this.data.storeId ?? (this.data.stores.length === 1 ? this.data.stores[0].id : null),
  );
  protected readonly payment = signal<Payment>('fee_ledger');
  protected studentId: string | null = null;
  protected buyer = '';
  protected notes = '';
  private key = 0;
  protected readonly lines = signal<LineForm[]>([
    { key: ++this.key, itemId: null, qty: '1', price: '' },
  ]);
  private readonly version = signal(0);
  protected readonly balances = signal<Balance[]>([]);
  protected readonly found = signal<ComboOption[]>([]);
  protected readonly searching = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private seq = 0;
  protected readonly itemOptions = computed<ComboOption[]>(() =>
    this.data.items.map((i) => ({
      value: i.id,
      label: i.name,
      hint: [i.sku, i.sale_price_minor !== null ? fromMinor(i.sale_price_minor) : '']
        .filter(Boolean)
        .join(' · '),
    })),
  );
  protected readonly total = computed(() => {
    this.version();
    return this.lines().reduce((n, l) => {
      const q = parseQty(l.qty);
      const p = toMinor(String(l.price));
      return Number.isFinite(q) && p !== null ? n + Math.round(q * p) : n;
    }, 0);
  });

  constructor() {
    if (this.storeId()) void this.loadBalances(this.storeId()!);
  }

  protected touch(): void {
    this.version.update((v) => v + 1);
  }

  protected pickStore(id: string): void {
    this.storeId.set(id);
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

  protected pickItem(l: LineForm, id: string | null): void {
    l.itemId = id;
    const it = this.data.items.find((x) => x.id === id);
    if (it?.sale_price_minor !== null && it?.sale_price_minor !== undefined)
      l.price = fromMinor(it.sale_price_minor);
    this.lines.update((x) => [...x]);
    this.touch();
  }

  protected addLine(): void {
    this.lines.update((l) => [...l, { key: ++this.key, itemId: null, qty: '1', price: '' }]);
  }

  protected removeLine(key: number): void {
    this.lines.update((l) => l.filter((x) => x.key !== key));
  }

  protected async search(q: string): Promise<void> {
    const mine = ++this.seq;
    if (q.trim().length < 2) return;
    this.searching.set(true);
    try {
      const list = await firstValueFrom(this.api.findStudents(q.trim()));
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
    const store = this.storeId();
    const payment = this.payment();
    if (!store) return this.error.set('Choose the store.');
    if (payment === 'fee_ledger' && !this.studentId)
      return this.error.set('Choose the student whose fee account to charge.');
    if (!this.studentId && !this.buyer.trim())
      return this.error.set('Choose the student, or say who bought it.');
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
        return this.error.set(`${item.name} is sold in whole ${item.unit_symbol}.`);
      const p = toMinor(String(l.price));
      if (p === null) return this.error.set(`Enter the price on line ${n}, like 450.`);
      lines.push({
        item_id: l.itemId,
        qty: q,
        unit_price_minor: p === item.sale_price_minor ? undefined : p,
      });
    }
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          store_id: store,
          student_id: this.studentId ?? undefined,
          buyer_name: !this.studentId ? this.buyer.trim() : undefined,
          sale_date: todayIso(),
          payment,
          notes: this.notes.trim() || undefined,
          lines,
        }),
      );
    } catch (e) {
      this.error.set(ivError(e, 'Couldn’t record the sale.'));
    } finally {
      this.saving.set(false);
    }
  }
}
