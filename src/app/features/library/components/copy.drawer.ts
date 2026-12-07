import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import {
  LIB_ERRORS,
  type Copy,
  type CopyInput,
  type CopyStatus,
} from '../data-access/library.models';
import { problemMessage } from '../../../core/http/problem';

export interface CopyFormData {
  copy: Copy;
  save: (input: CopyInput) => Promise<Copy>;
}

/** Edit one copy: barcode, rack, price, status (lost, damaged, withdrawn). */
@Component({
  selector: 'app-copy-drawer',
  imports: [FormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput, UiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="'Copy ' + data.copy.accession_no"
      [description]="data.copy.branch_name"
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field label="Status" for="cy-status">
          <select uiSelect id="cy-status" name="status" [(ngModel)]="status" [disabled]="locked">
            @if (locked) {
              <option [value]="status">{{ status === 'issued' ? 'Issued' : 'On hold' }}</option>
            } @else {
              <option value="available">On shelf</option>
              <option value="damaged">Damaged</option>
              <option value="lost">Lost</option>
              <option value="withdrawn">Withdrawn</option>
            }
          </select>
        </ui-form-field>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Barcode" for="cy-barcode">
            <input uiInput id="cy-barcode" name="barcode" maxlength="100" [(ngModel)]="barcode" />
          </ui-form-field>
          <ui-form-field label="Rack" for="cy-rack">
            <input uiInput id="cy-rack" name="rack" maxlength="50" [(ngModel)]="rack" />
          </ui-form-field>
          <ui-form-field label="Price" for="cy-price">
            <input uiInput id="cy-price" name="price" inputmode="decimal" [(ngModel)]="price" />
          </ui-form-field>
        </div>
        <ui-form-field label="Notes" for="cy-notes">
          <textarea
            uiInput
            id="cy-notes"
            name="notes"
            rows="2"
            maxlength="1000"
            [(ngModel)]="notes"
          ></textarea>
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class CopyDrawer {
  protected readonly data = inject<CopyFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Copy>>(DialogRef);
  private readonly c = this.data.copy;
  protected readonly locked = this.c.status === 'issued' || this.c.status === 'on_hold';
  protected status: CopyStatus = this.c.status;
  protected barcode = this.c.barcode ?? '';
  protected rack = this.c.rack ?? '';
  protected price = this.c.price_minor === null ? '' : fromMinor(this.c.price_minor);
  protected notes = this.c.notes ?? '';
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    this.error.set(null);
    const price = this.price.trim() ? toMinor(this.price) : null;
    if (this.price.trim() && price === null)
      return this.error.set('Enter the price as an amount, like 450.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          status: this.status,
          barcode: this.barcode.trim() || null,
          rack: this.rack.trim() || null,
          price_minor: price,
          acquired_on: this.c.acquired_on,
          source: this.c.source,
          notes: this.notes.trim() || null,
        }),
      );
    } catch (e) {
      const p = toProblem(e);
      this.error.set(problemMessage(p, { codes: LIB_ERRORS, fallback: 'Couldn’t save.' }));
    } finally {
      this.saving.set(false);
    }
  }
}
