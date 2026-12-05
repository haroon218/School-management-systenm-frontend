import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import type { PayAccount, PayMode } from '../data-access/payroll.models';

export interface AccountDrawerData {
  name: string;
  account: PayAccount;
  save: (a: PayAccount) => Promise<unknown>;
}

/** How a staff member is paid: bank transfer (bank + account / IBAN), cash or cheque. */
@Component({
  selector: 'app-account-drawer',
  imports: [FormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput, UiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell title="Payment details" [description]="data.name">
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <div class="flex flex-col gap-4">
        <ui-form-field label="Paid by" for="acct-mode">
          <select uiSelect id="acct-mode" [(ngModel)]="mode">
            <option value="bank">Bank transfer</option>
            <option value="cash">Cash</option>
            <option value="cheque">Cheque</option>
          </select>
        </ui-form-field>
        @if (mode === 'bank') {
          <ui-form-field
            label="Bank"
            for="acct-bank"
            required
            [error]="tried() && !bank.trim() ? 'Enter the bank.' : null"
          >
            <input uiInput id="acct-bank" maxlength="80" [(ngModel)]="bank" />
          </ui-form-field>
          <ui-form-field
            label="Account number or IBAN"
            for="acct-number"
            required
            [error]="tried() && !number.trim() ? 'Enter the account number.' : null"
          >
            <input uiInput id="acct-number" maxlength="40" [(ngModel)]="number" />
          </ui-form-field>
        }
        <ui-form-field
          label="Account title"
          for="acct-title"
          hint="Name on the account, if different"
        >
          <input uiInput id="acct-title" maxlength="120" [(ngModel)]="title" />
        </ui-form-field>
      </div>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class AccountDrawer {
  protected readonly data = inject<AccountDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected mode: PayMode = this.data.account.pay_mode;
  protected bank = this.data.account.bank_name ?? '';
  protected number = this.data.account.account_number ?? '';
  protected title = this.data.account.account_title ?? '';
  protected readonly saving = signal(false);
  protected readonly tried = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async submit(): Promise<void> {
    this.tried.set(true);
    if (this.mode === 'bank' && (!this.bank.trim() || !this.number.trim())) return;
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.save({
        pay_mode: this.mode,
        bank_name: this.mode === 'bank' ? this.bank.trim() : null,
        account_number: this.mode === 'bank' ? this.number.trim() : null,
        account_title: this.title.trim() || null,
      });
      this.ref.close(true);
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Couldn’t save. Try again.');
    }
    this.saving.set(false);
  }
}
