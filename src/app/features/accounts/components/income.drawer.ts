import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { toMinor } from '../../../shared/utils/money';
import { EXPENSE_ERRORS, type Income, type IncomeInput } from '../data-access/expenses.models';
import { problemMessage } from '../../../core/http/problem';

export interface IncomeDrawerData {
  /** Active income posting accounts. */
  incomeAccounts: { id: string; label: string }[];
  /** Active bank and cash accounts. */
  moneyAccounts: { id: string; label: string }[];
  branches: { id: string; name: string }[];
  branchId: string | null;
  save: (input: IncomeInput) => Promise<Income>;
}

/** Record money received outside fees; it posts to the ledger straight away. */
@Component({
  selector: 'app-income-drawer',
  imports: [
    FormsModule,
    UiButton,
    UiDatePicker,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      title="Record other income"
      description="Hall hire, donations, scrap sales and the like. It's posted at once."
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
        <div class="grid gap-4 sm:grid-cols-2">
          <ui-form-field label="Amount" for="i-amount" required>
            <input uiInput id="i-amount" name="amount" inputmode="decimal" [(ngModel)]="amount" />
          </ui-form-field>
          <ui-form-field label="Received on" for="i-date" required>
            <ui-date-picker id="i-date" name="date" [(ngModel)]="on" />
          </ui-form-field>
          <ui-form-field label="Income account" for="i-acc" required>
            <select uiSelect id="i-acc" name="acc" [(ngModel)]="incomeId">
              @for (a of data.incomeAccounts; track a.id) {
                <option [value]="a.id">{{ a.label }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Received into" for="i-money" required>
            <select uiSelect id="i-money" name="money" [(ngModel)]="moneyId">
              @for (a of data.moneyAccounts; track a.id) {
                <option [value]="a.id">{{ a.label }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Received from" for="i-from">
            <input uiInput id="i-from" name="from" maxlength="120" [(ngModel)]="from" />
          </ui-form-field>
          <ui-form-field label="Branch" for="i-branch" required>
            <select uiSelect id="i-branch" name="branch" [(ngModel)]="branchId">
              @for (b of data.branches; track b.id) {
                <option [value]="b.id">{{ b.name }}</option>
              }
            </select>
          </ui-form-field>
        </div>
        <ui-form-field label="Reference" for="i-ref">
          <input uiInput id="i-ref" name="ref" maxlength="60" [(ngModel)]="reference" />
        </ui-form-field>
        <ui-form-field label="Note" for="i-memo">
          <input uiInput id="i-memo" name="memo" maxlength="500" [(ngModel)]="memo" />
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Save and post</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class IncomeDrawer {
  protected readonly data = inject<IncomeDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Income>>(DialogRef);
  protected amount = '';
  protected on: string | null = todayIso();
  protected incomeId = this.data.incomeAccounts[0]?.id ?? '';
  protected moneyId = this.data.moneyAccounts[0]?.id ?? '';
  protected branchId = this.data.branchId ?? this.data.branches[0]?.id ?? '';
  protected from = '';
  protected reference = '';
  protected memo = '';
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    const amount = toMinor(this.amount);
    if (!amount) return this.error.set('Enter an amount above zero.');
    if (!this.on) return this.error.set('Choose the date it was received.');
    if (!this.incomeId || !this.moneyId) return this.error.set('Choose the accounts.');
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      this.ref.close(
        await this.data.save({
          branch_id: this.branchId,
          received_on: this.on,
          income_account_id: this.incomeId,
          money_account_id: this.moneyId,
          amount_minor: amount,
          received_from: this.from.trim() || undefined,
          reference: this.reference.trim() || undefined,
          memo: this.memo.trim() || undefined,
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
