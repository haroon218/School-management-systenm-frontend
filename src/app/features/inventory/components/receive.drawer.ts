import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import {
  ivError,
  parseQty,
  qty,
  type POLine,
  type PurchaseOrder,
  type ReceiptInput,
} from '../data-access/inventory.models';
import { IvError } from './error-alert';

export interface ReceiveFormData {
  order: PurchaseOrder;
  save: (input: ReceiptInput) => Promise<PurchaseOrder>;
}

interface LineForm {
  line: POLine;
  qty: string;
  cost: string;
}

/** Record goods arriving against a purchase order. */
@Component({
  selector: 'app-receive-drawer',
  imports: [FormsModule, IvError, UiButton, UiDatePicker, UiDrawerShell, UiFormField, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="'Receive goods · ' + data.order.po_no"
      [description]="
        'Into ' +
        data.order.store_name +
        '. A bill for ' +
        data.order.vendor_name +
        ' goes to Accounts for approval.'
      "
    >
      <app-iv-error [message]="error()" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Received on" for="rc-date" required>
            <ui-date-picker id="rc-date" name="date" [(ngModel)]="date" />
          </ui-form-field>
          <ui-form-field label="Delivery note" for="rc-ref" hint="Or the supplier’s invoice no.">
            <input uiInput id="rc-ref" name="ref" maxlength="80" [(ngModel)]="reference" />
          </ui-form-field>
        </div>
        <fieldset class="flex flex-col gap-3">
          <legend class="mb-1 text-sm font-medium text-fg">What arrived</legend>
          @for (l of lines; track l.line.item_id; let i = $index) {
            <div class="grid grid-cols-[1fr_5.5rem_7rem] items-end gap-2">
              <div class="text-sm">
                <div class="font-medium text-fg">{{ l.line.item_name }}</div>
                <div class="text-xs text-fg-muted">
                  {{ fmt(l.line.pending_qty) }} {{ l.line.unit_symbol }} to come
                </div>
              </div>
              <div>
                <label class="sr-only" [for]="'rc-qty-' + i">{{ l.line.item_name }} received</label>
                <input
                  uiInput
                  [id]="'rc-qty-' + i"
                  [name]="'qty' + i"
                  inputmode="decimal"
                  [(ngModel)]="l.qty"
                />
              </div>
              <div>
                <label class="sr-only" [for]="'rc-cost-' + i"
                  >{{ l.line.item_name }} unit cost</label
                >
                <input
                  uiInput
                  [id]="'rc-cost-' + i"
                  [name]="'cost' + i"
                  inputmode="decimal"
                  [(ngModel)]="l.cost"
                />
              </div>
            </div>
          }
          <p class="text-xs text-fg-muted">
            Leave a quantity empty or 0 for items that didn’t come.
          </p>
        </fieldset>
        <ui-form-field label="Notes" for="rc-notes">
          <input uiInput id="rc-notes" name="notes" maxlength="500" [(ngModel)]="notes" />
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Receive</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class ReceiveDrawer {
  protected readonly data = inject<ReceiveFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<PurchaseOrder>>(DialogRef);
  protected readonly fmt = qty;
  protected readonly today = todayIso();
  protected date: string | null = this.today;
  protected reference = '';
  protected notes = '';
  protected readonly lines: LineForm[] = (this.data.order.lines ?? [])
    .filter((l) => l.pending_qty > 0)
    .map((l) => ({
      line: l,
      qty: String(l.pending_qty),
      cost: String(fromMinor(l.unit_cost_minor)),
    }));
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    this.error.set(null);
    if (!this.date) return this.error.set('Choose the day the goods arrived.');
    if (this.date > this.today) return this.error.set('The date can’t be in the future.');
    if (this.date < this.data.order.order_date)
      return this.error.set('Goods can’t arrive before the order date.');
    const lines = [];
    for (const l of this.lines) {
      const raw = String(l.qty).trim();
      if (!raw || raw === '0') continue;
      const q = parseQty(raw);
      const name = l.line.item_name;
      if (!Number.isFinite(q) || q < 0) return this.error.set(`Enter how much ${name} arrived.`);
      if (!l.line.decimals && !Number.isInteger(q))
        return this.error.set(`${name} is counted in whole ${l.line.unit_symbol}.`);
      if (Math.round(q * 1000) > Math.round(l.line.pending_qty * 1000))
        return this.error.set(
          `Only ${qty(l.line.pending_qty)} ${l.line.unit_symbol} of ${name} is to come.`,
        );
      const c = toMinor(String(l.cost));
      if (c === null) return this.error.set(`Enter the unit cost of ${name}, like 150.`);
      lines.push({
        item_id: l.line.item_id,
        qty: q,
        unit_cost_minor: c === l.line.unit_cost_minor ? undefined : c,
      });
    }
    if (!lines.length) return this.error.set('Enter what arrived.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          received_on: this.date,
          reference: this.reference.trim() || undefined,
          notes: this.notes.trim() || undefined,
          lines,
        }),
      );
    } catch (e) {
      this.error.set(ivError(e, 'Couldn’t record the receipt.'));
    } finally {
      this.saving.set(false);
    }
  }
}
