import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiButton } from '../../../shared/ui/button/button';
import { type ComboOption, UiCombobox } from '../../../shared/ui/combobox/combobox';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { fromMinor } from '../../../shared/utils/money';
import {
  EXPENSE_ERRORS,
  checkBill,
  toBillLines,
  type Bill,
  type BillInput,
  type DraftBillLine,
} from '../data-access/expenses.models';
import { problemMessage } from '../../../core/http/problem';

export interface BillFormData {
  /** Active expense and asset posting accounts (not bank or cash). */
  accounts: ComboOption[];
  vendors: { id: string; name: string }[];
  branches: { id: string; name: string }[];
  branchId: string | null;
  /** Editing a draft, pending or rejected bill. */
  bill?: Bill;
  save: (input: BillInput) => Promise<Bill>;
}

const blank = (): DraftBillLine => ({ account_id: '', description: '', amount: '' });

/** Record a supplier's bill: what was bought, booked to expense accounts. It posts once approved. */
@Component({
  selector: 'app-bill-form-drawer',
  imports: [
    FormsModule,
    MoneyPipe,
    UiButton,
    UiCombobox,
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
      [title]="data.bill ? 'Edit ' + data.bill.number : 'New bill'"
      description="Book each line to an expense account. It posts to the ledger once approved."
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault()">
        <div class="grid gap-4 sm:grid-cols-2">
          <ui-form-field label="Vendor" for="b-vendor">
            <select uiSelect id="b-vendor" name="vendor" [(ngModel)]="vendorId">
              <option value="">No vendor</option>
              @for (v of data.vendors; track v.id) {
                <option [value]="v.id">{{ v.name }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Branch" for="b-branch" required>
            <select
              uiSelect
              id="b-branch"
              name="branch"
              [disabled]="!!data.bill"
              [(ngModel)]="branchId"
            >
              @for (b of data.branches; track b.id) {
                <option [value]="b.id">{{ b.name }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Bill date" for="b-date" required>
            <ui-date-picker id="b-date" name="date" [(ngModel)]="billDate" />
          </ui-form-field>
          <ui-form-field label="Due date" for="b-due">
            <ui-date-picker id="b-due" name="due" [(ngModel)]="dueDate" />
          </ui-form-field>
          <ui-form-field label="Vendor's bill no." for="b-ref">
            <input uiInput id="b-ref" name="ref" maxlength="60" [(ngModel)]="reference" />
          </ui-form-field>
          <ui-form-field label="Note" for="b-memo">
            <input uiInput id="b-memo" name="memo" maxlength="500" [(ngModel)]="memo" />
          </ui-form-field>
        </div>

        <fieldset>
          <legend class="mb-2 text-sm font-medium text-fg">Lines</legend>
          <div class="flex flex-col gap-3">
            @for (l of lines(); track $index; let i = $index) {
              <div
                class="rounded-md border p-3"
                [class]="tried() && check().lineErrors[i] ? 'border-danger' : 'border-border'"
              >
                <div class="flex items-start gap-2">
                  <div class="min-w-0 flex-1">
                    <label class="sr-only" [for]="'b-acc-' + i">Account, line {{ i + 1 }}</label>
                    <ui-combobox
                      [id]="'b-acc-' + i"
                      [name]="'acc' + i"
                      placeholder="Expense account"
                      [options]="data.accounts"
                      [ngModel]="l.account_id"
                      (ngModelChange)="patch(i, { account_id: $event ?? '' })"
                    />
                  </div>
                  <input
                    uiInput
                    class="w-32!"
                    inputmode="decimal"
                    placeholder="Amount"
                    [attr.aria-label]="'Amount, line ' + (i + 1)"
                    [name]="'amt' + i"
                    [ngModel]="l.amount"
                    (ngModelChange)="patch(i, { amount: $event })"
                  />
                  <button
                    uiButton
                    variant="ghost"
                    size="sm"
                    type="button"
                    icon="trash"
                    [attr.aria-label]="'Remove line ' + (i + 1)"
                    [disabled]="lines().length <= 1"
                    (click)="removeLine(i)"
                  ></button>
                </div>
                <input
                  uiInput
                  class="mt-2"
                  placeholder="Description (optional)"
                  maxlength="300"
                  [attr.aria-label]="'Description, line ' + (i + 1)"
                  [name]="'desc' + i"
                  [ngModel]="l.description"
                  (ngModelChange)="patch(i, { description: $event })"
                />
                @if (tried() && check().lineErrors[i]; as msg) {
                  <p class="mt-1.5 text-xs text-danger">{{ msg }}</p>
                }
              </div>
            }
          </div>
          <button
            uiButton
            variant="outline"
            size="sm"
            type="button"
            icon="plus"
            class="mt-2"
            (click)="addLine()"
          >
            Add line
          </button>
        </fieldset>
        <div
          class="flex justify-between rounded-md bg-surface-2 px-3 py-2 text-sm"
          data-testid="bill-total"
        >
          <span class="text-fg-muted">Total</span>
          <span class="font-medium text-fg tabular-nums">{{ check().total | money }}</span>
        </div>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button
          uiButton
          variant="outline"
          type="button"
          [loading]="saving() === 'draft'"
          [disabled]="!!saving()"
          (click)="submit(false)"
        >
          Save draft
        </button>
        <button
          uiButton
          type="button"
          [loading]="saving() === 'submit'"
          [disabled]="!!saving()"
          (click)="submit(true)"
        >
          Submit for approval
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class BillFormDrawer {
  protected readonly data = inject<BillFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Bill>>(DialogRef);
  private readonly b = this.data.bill;
  protected vendorId = this.b?.vendor_id ?? '';
  protected branchId = this.b?.branch_id ?? this.data.branchId ?? this.data.branches[0]?.id ?? '';
  protected billDate: string | null = this.b?.bill_date ?? todayIso();
  protected dueDate: string | null = this.b?.due_date ?? null;
  protected reference = this.b?.reference ?? '';
  protected memo = this.b?.memo ?? '';
  protected readonly lines = signal<DraftBillLine[]>(
    this.b
      ? this.b.lines.map((l) => ({
          account_id: l.account_id,
          description: l.description ?? '',
          amount: fromMinor(l.amount_minor),
        }))
      : [blank()],
  );
  protected readonly check = computed(() => checkBill(this.lines()));
  protected readonly tried = signal(false);
  protected readonly saving = signal<'draft' | 'submit' | null>(null);
  protected readonly error = signal<string | null>(null);

  protected patch(i: number, p: Partial<DraftBillLine>): void {
    this.lines.update((ls) => ls.map((l, j) => (j === i ? { ...l, ...p } : l)));
  }

  protected addLine(): void {
    this.lines.update((ls) => [...ls, blank()]);
  }

  protected removeLine(i: number): void {
    this.lines.update((ls) => ls.filter((_, j) => j !== i));
  }

  protected async submit(submit: boolean): Promise<void> {
    this.tried.set(true);
    this.error.set(null);
    const c = this.check();
    if (!this.billDate) return this.error.set('Choose the bill date.');
    if (this.dueDate && this.dueDate < this.billDate)
      return this.error.set('The due date can’t be before the bill date.');
    if (c.error) return this.error.set(c.error);
    if (this.saving()) return;
    this.saving.set(submit ? 'submit' : 'draft');
    try {
      const bill = await this.data.save({
        branch_id: this.branchId,
        vendor_id: this.vendorId || undefined,
        bill_date: this.billDate,
        due_date: this.dueDate ?? undefined,
        reference: this.reference.trim() || undefined,
        memo: this.memo.trim() || undefined,
        lines: toBillLines(this.lines()),
        submit,
      });
      this.ref.close(bill);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(
        problemMessage(p, { codes: EXPENSE_ERRORS, fallback: 'Couldn’t save. Try again.' }),
      );
    } finally {
      this.saving.set(null);
    }
  }
}
