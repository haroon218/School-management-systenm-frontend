import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiSwitch } from '../../../shared/ui/switch/switch';
import {
  EXPENSE_ERRORS,
  type MoneyAccount,
  type MoneyAccountInput,
  type MoneyKind,
} from '../data-access/expenses.models';
import { problemMessage } from '../../../core/http/problem';

export interface MoneyDrawerData {
  account?: MoneyAccount;
  save: (input: MoneyAccountInput) => Promise<MoneyAccount>;
}

/** Add or edit a bank or cash account; it lives in the chart under Cash and bank. */
@Component({
  selector: 'app-money-drawer',
  imports: [FormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput, UiSelect, UiSwitch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.account ? 'Edit ' + data.account.name : 'New bank or cash account'"
      description="Payments and receipts come out of and go into these accounts."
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
        <ui-form-field label="Name" for="m-name" required>
          <input
            uiInput
            id="m-name"
            name="name"
            maxlength="120"
            placeholder="e.g. HBL current account"
            [(ngModel)]="name"
          />
        </ui-form-field>
        <ui-form-field label="Kind" for="m-kind" required>
          <select
            uiSelect
            id="m-kind"
            name="kind"
            [ngModel]="kind()"
            (ngModelChange)="kind.set($event)"
          >
            <option value="bank">Bank account</option>
            <option value="cash">Cash (till or petty cash)</option>
          </select>
        </ui-form-field>
        @if (kind() === 'bank') {
          <div class="grid gap-4 sm:grid-cols-2">
            <ui-form-field label="Bank" for="m-bank">
              <input uiInput id="m-bank" name="bank" maxlength="120" [(ngModel)]="bankName" />
            </ui-form-field>
            <ui-form-field label="Account number" for="m-no">
              <input uiInput id="m-no" name="no" maxlength="40" [(ngModel)]="accountNumber" />
            </ui-form-field>
          </div>
        }
        @if (data.account) {
          <ui-switch
            [(checked)]="active"
            [disabled]="data.account.built_in"
            [description]="
              data.account.built_in
                ? 'Built-in accounts stay active.'
                : 'Inactive accounts can’t take new payments or receipts.'
            "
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
export class MoneyDrawer {
  protected readonly data = inject<MoneyDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<MoneyAccount>>(DialogRef);
  private readonly a = this.data.account;
  protected name = this.a?.name ?? '';
  protected readonly kind = signal<MoneyKind>(this.a?.kind ?? 'bank');
  protected bankName = this.a?.bank_name ?? '';
  protected accountNumber = this.a?.account_number ?? '';
  protected active = this.a?.is_active ?? true;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    if (!this.name.trim()) {
      this.error.set('Enter a name.');
      return;
    }
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      const bank = this.kind() === 'bank';
      this.ref.close(
        await this.data.save({
          name: this.name.trim(),
          kind: this.kind(),
          bank_name: bank ? this.bankName.trim() || undefined : undefined,
          account_number: bank ? this.accountNumber.trim() || undefined : undefined,
          is_active: this.active,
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
