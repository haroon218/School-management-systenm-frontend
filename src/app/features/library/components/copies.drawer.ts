import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { toMinor } from '../../../shared/utils/money';
import {
  LIB_ERRORS,
  parseAccessions,
  type Book,
  type CopiesInput,
} from '../data-access/library.models';
import { problemMessage } from '../../../core/http/problem';

export interface CopiesFormData {
  title: string;
  save: (input: CopiesInput) => Promise<Book>;
}

/** Add copies of a title: numbered automatically, or with the accession numbers typed in. */
@Component({
  selector: 'app-copies-drawer',
  imports: [FormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput, UiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell title="Add copies" [description]="data.title">
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field label="Branch" for="cp-branch">
          <select uiSelect id="cp-branch" name="branch" [(ngModel)]="branchId">
            @for (b of tenant.branches(); track b.id) {
              <option [value]="b.id">{{ b.name }}</option>
            }
          </select>
        </ui-form-field>
        <ui-form-field label="Numbering" for="cp-mode">
          <select uiSelect id="cp-mode" name="mode" [(ngModel)]="mode">
            <option value="auto">Next accession numbers</option>
            <option value="manual">Type accession numbers</option>
          </select>
        </ui-form-field>
        @if (mode === 'auto') {
          <ui-form-field label="How many" for="cp-count">
            <input
              uiInput
              id="cp-count"
              name="count"
              type="number"
              min="1"
              max="100"
              [(ngModel)]="count"
            />
          </ui-form-field>
        } @else {
          <ui-form-field
            label="Accession numbers"
            for="cp-nos"
            hint="Separated by commas or one per line"
          >
            <textarea uiInput id="cp-nos" name="nos" rows="3" [(ngModel)]="nos"></textarea>
          </ui-form-field>
        }
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Rack" for="cp-rack">
            <input uiInput id="cp-rack" name="rack" maxlength="50" [(ngModel)]="rack" />
          </ui-form-field>
          <ui-form-field label="Price per copy" for="cp-price">
            <input uiInput id="cp-price" name="price" inputmode="decimal" [(ngModel)]="price" />
          </ui-form-field>
          <ui-form-field label="Source" for="cp-src">
            <select uiSelect id="cp-src" name="src" [(ngModel)]="source">
              <option value="purchase">Purchase</option>
              <option value="donation">Donation</option>
              <option value="other">Other</option>
            </select>
          </ui-form-field>
        </div>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Add copies</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class CopiesDrawer {
  protected readonly data = inject<CopiesFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Book>>(DialogRef);
  protected readonly tenant = inject(TenantContext);
  protected branchId = this.tenant.branchId() ?? this.tenant.branches()[0]?.id ?? '';
  protected mode: 'auto' | 'manual' = 'auto';
  protected count: number | string = 1;
  protected nos = '';
  protected rack = '';
  protected price = '';
  protected source: 'purchase' | 'donation' | 'other' = 'purchase';
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    this.error.set(null);
    const input: CopiesInput = {
      branch_id: this.branchId,
      rack: this.rack.trim() || null,
      source: this.source,
    };
    if (this.mode === 'auto') {
      const n = Number(this.count);
      if (!Number.isInteger(n) || n < 1 || n > 100)
        return this.error.set('Add 1 to 100 copies at a time.');
      input.count = n;
    } else {
      const nos = parseAccessions(this.nos);
      if (!nos.length || nos.length > 100)
        return this.error.set('Type 1 to 100 accession numbers.');
      input.accession_nos = nos;
    }
    if (this.price.trim()) {
      const p = toMinor(this.price);
      if (p === null) return this.error.set('Enter the price as an amount, like 450.');
      input.price_minor = p;
    }
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(await this.data.save(input));
    } catch (e) {
      const p = toProblem(e);
      this.error.set(problemMessage(p, { codes: LIB_ERRORS, fallback: 'Couldn’t add copies.' }));
    } finally {
      this.saving.set(false);
    }
  }
}
