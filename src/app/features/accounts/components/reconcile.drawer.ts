import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import {
  REPORT_ERRORS,
  type ReconciliationDetail,
  type ReconciliationInput,
} from '../data-access/reports.models';
import { problemMessage } from '../../../core/http/problem';

export interface ReconcileDrawerData {
  /** Bank and cash accounts to choose from (start only). */
  accounts: { id: string; name: string }[];
  /** Editing the statement of an open reconciliation. */
  recon?: ReconciliationDetail;
  save: (input: ReconciliationInput) => Promise<ReconciliationDetail>;
}

/** Signed amount: "-1,250.50" → -125050. */
export function toSignedMinor(text: string): number | null {
  const s = text.trim();
  const neg = s.startsWith('-');
  const m = toMinor(neg ? s.slice(1) : s);
  return m === null ? null : neg ? -m : m;
}

/** -50 → "-0.50" (fromMinor drops the sign below one unit). */
export function fromSignedMinor(m: number): string {
  return (m < 0 ? '-' : '') + fromMinor(Math.abs(m));
}

/** Start a bank reconciliation, or correct the statement it is checked against. */
@Component({
  selector: 'app-reconcile-drawer',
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
      [title]="data.recon ? 'Edit statement' : 'Reconcile an account'"
      description="Enter the closing balance and date printed on the bank statement."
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
        <ui-form-field label="Account" for="rc-account" required>
          <select
            uiSelect
            id="rc-account"
            name="account"
            [disabled]="!!data.recon"
            [(ngModel)]="accountId"
          >
            @if (data.recon) {
              <option [value]="data.recon.account_id">
                {{ data.recon.account_code }} · {{ data.recon.account_name }}
              </option>
            } @else {
              <option value="" disabled>Choose an account</option>
              @for (a of data.accounts; track a.id) {
                <option [value]="a.id">{{ a.name }}</option>
              }
            }
          </select>
        </ui-form-field>
        <ui-form-field label="Statement date" for="rc-date" required>
          <ui-date-picker id="rc-date" name="date" [(ngModel)]="date" />
        </ui-form-field>
        <ui-form-field
          label="Statement closing balance"
          for="rc-balance"
          hint="Use a minus sign for an overdrawn account."
          required
        >
          <input uiInput id="rc-balance" name="balance" inputmode="decimal" [(ngModel)]="balance" />
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">
          {{ data.recon ? 'Save' : 'Start' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class ReconcileDrawer {
  protected readonly data = inject<ReconcileDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<ReconciliationDetail>>(DialogRef);
  private readonly r = this.data.recon;
  protected accountId = this.r?.account_id ?? '';
  protected date: string | null = this.r?.statement_date ?? null;
  protected balance = this.r ? fromSignedMinor(this.r.statement_balance_minor) : '';
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    this.error.set(null);
    if (!this.accountId) return this.error.set('Choose an account.');
    if (!this.date) return this.error.set('Choose the statement date.');
    const bal = toSignedMinor(this.balance);
    if (bal === null) return this.error.set('Enter the statement balance.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          account_id: this.r ? undefined : this.accountId,
          statement_date: this.date,
          statement_balance_minor: bal,
        }),
      );
    } catch (e) {
      const p = toProblem(e);
      this.error.set(problemMessage(p, { codes: REPORT_ERRORS, fallback: 'Couldn’t save.' }));
    } finally {
      this.saving.set(false);
    }
  }
}
