import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiSwitch } from '../../../shared/ui/switch/switch';
import { EXPENSE_ERRORS, type Vendor, type VendorInput } from '../data-access/expenses.models';
import { problemMessage } from '../../../core/http/problem';

export interface VendorDrawerData {
  vendor?: Vendor;
  save: (input: VendorInput) => Promise<Vendor>;
}

/** Add or edit a supplier the school pays. */
@Component({
  selector: 'app-vendor-drawer',
  imports: [FormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput, UiSwitch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell [title]="data.vendor ? 'Edit vendor' : 'New vendor'">
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field label="Name" for="vn-name" required>
          <input uiInput id="vn-name" name="name" maxlength="120" [(ngModel)]="f.name" />
        </ui-form-field>
        <div class="grid gap-4 sm:grid-cols-2">
          <ui-form-field label="Contact person" for="vn-contact">
            <input uiInput id="vn-contact" name="contact" maxlength="120" [(ngModel)]="f.contact" />
          </ui-form-field>
          <ui-form-field label="Phone" for="vn-phone">
            <input
              uiInput
              id="vn-phone"
              name="phone"
              type="tel"
              maxlength="30"
              [(ngModel)]="f.phone"
            />
          </ui-form-field>
          <ui-form-field label="Email" for="vn-email">
            <input
              uiInput
              id="vn-email"
              name="email"
              type="email"
              maxlength="254"
              [(ngModel)]="f.email"
            />
          </ui-form-field>
          <ui-form-field label="Tax number (NTN)" for="vn-tax">
            <input uiInput id="vn-tax" name="tax" maxlength="40" [(ngModel)]="f.tax_number" />
          </ui-form-field>
        </div>
        <ui-form-field label="Address" for="vn-address">
          <textarea
            uiInput
            id="vn-address"
            name="address"
            maxlength="300"
            [(ngModel)]="f.address"
          ></textarea>
        </ui-form-field>
        @if (data.vendor) {
          <ui-switch
            [(checked)]="f.is_active"
            description="Inactive vendors can't be put on new bills."
            >Active</ui-switch
          >
        }
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class VendorDrawer {
  protected readonly data = inject<VendorDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Vendor>>(DialogRef);
  private readonly v = this.data.vendor;
  protected readonly f = {
    name: this.v?.name ?? '',
    contact: this.v?.contact ?? '',
    phone: this.v?.phone ?? '',
    email: this.v?.email ?? '',
    tax_number: this.v?.tax_number ?? '',
    address: this.v?.address ?? '',
    is_active: this.v?.is_active ?? true,
  };
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    if (!this.f.name.trim()) {
      this.error.set('Enter a name.');
      return;
    }
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    const t = (s: string) => s.trim() || undefined;
    try {
      this.ref.close(
        await this.data.save({
          name: this.f.name.trim(),
          contact: t(this.f.contact),
          phone: t(this.f.phone),
          email: t(this.f.email),
          tax_number: t(this.f.tax_number),
          address: t(this.f.address),
          is_active: this.f.is_active,
        }),
      );
    } catch (e) {
      const p = toProblem(e);
      this.error.set(problemMessage(p, { codes: EXPENSE_ERRORS, fallback: 'Couldn’t save.' }));
    } finally {
      this.saving.set(false);
    }
  }
}
