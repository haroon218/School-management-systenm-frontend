import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { toMinor } from '../../../shared/utils/money';
import { aError } from '../data-access/activities.models';
import type { ExpenseInput, SchoolEvent } from '../data-access/events.models';
import { ErrorAlert } from './error-alert';

export interface ExpenseFormData {
  title: string;
  save: (input: ExpenseInput) => Promise<SchoolEvent>;
}

/** Record money spent on an event. */
@Component({
  selector: 'app-expense-drawer',
  imports: [ErrorAlert, FormsModule, UiButton, UiDrawerShell, UiFormField, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell title="Record spending" [description]="data.title">
      <app-error-alert [message]="error()" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field label="What for" for="ex-desc" required>
          <input uiInput id="ex-desc" name="desc" maxlength="200" [(ngModel)]="description" />
        </ui-form-field>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Amount" for="ex-amount" required>
            <input
              uiInput
              id="ex-amount"
              name="amount"
              inputmode="decimal"
              placeholder="5000"
              [(ngModel)]="amount"
            />
          </ui-form-field>
          <ui-form-field label="Date" for="ex-date" required>
            <input uiInput id="ex-date" name="date" type="date" [(ngModel)]="date" />
          </ui-form-field>
        </div>
        <p class="text-xs text-fg-muted">
          This tracks the event against its budget. Pay suppliers through Accounts.
        </p>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class ExpenseDrawer {
  protected readonly data = inject<ExpenseFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<SchoolEvent>>(DialogRef);
  protected description = '';
  protected amount = '';
  protected date = todayIso();
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    this.error.set(null);
    if (!this.description.trim()) return this.error.set('Say what the money was spent on.');
    const amount = toMinor(this.amount.toString());
    if (!amount) return this.error.set('Enter the amount, like 5000.');
    if (!this.date) return this.error.set('Choose the date.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          description: this.description.trim(),
          amount_minor: amount,
          spent_on: this.date,
        }),
      );
    } catch (e) {
      this.error.set(aError(e, 'Couldn’t save it.'));
    } finally {
      this.saving.set(false);
    }
  }
}
