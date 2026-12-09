import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { type ComboOption, UiCombobox } from '../../../shared/ui/combobox/combobox';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import {
  ADJUSTMENT_ERRORS,
  CATEGORY_LABEL,
  categoriesOf,
  type AdjustmentCategory,
  type AdjustmentInput,
  type AdjustmentKind,
  type AdjustmentRow,
} from '../data-access/payroll.models';

export interface AdjustmentDrawerData {
  employees: ComboOption[];
  item?: AdjustmentRow;
  save: (input: AdjustmentInput) => Promise<unknown>;
}

/** Add or change a one-time earning (bonus, arrears…) or deduction (fine, recovery…) on a run (P1). */
@Component({
  selector: 'app-adjustment-drawer',
  imports: [
    FormsModule,
    UiButton,
    UiCombobox,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.item ? 'Edit one-time item' : 'Add one-time item'"
      description="Paid or deducted on this run's payslip only."
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); submit()">
        <ui-form-field
          label="Employee"
          for="adj-emp"
          required
          [error]="tried() && !employeeId() ? 'Choose an employee.' : null"
        >
          <ui-combobox
            id="adj-emp"
            name="employee"
            placeholder="Name or code"
            [options]="data.employees"
            [ngModel]="employeeId()"
            (ngModelChange)="employeeId.set($event)"
          />
        </ui-form-field>
        <fieldset class="flex flex-col gap-1.5">
          <legend class="mb-1.5 text-sm font-medium text-fg">Type</legend>
          <div class="grid grid-cols-2 gap-2">
            @for (k of kinds; track k.value) {
              <label
                class="flex cursor-pointer flex-col rounded-md border px-3 py-2 text-sm transition-colors"
                [class]="
                  kind() === k.value
                    ? 'border-primary-600 bg-primary-50 text-fg'
                    : 'border-border text-fg-muted hover:bg-surface-2'
                "
              >
                <span class="flex items-center gap-2 font-medium text-fg">
                  <input
                    type="radio"
                    name="kind"
                    class="accent-primary-600"
                    [value]="k.value"
                    [checked]="kind() === k.value"
                    (change)="setKind(k.value)"
                  />{{ k.label }}
                </span>
                <span class="text-xs">{{ k.hint }}</span>
              </label>
            }
          </div>
        </fieldset>
        <div class="grid gap-4 sm:grid-cols-2">
          <ui-form-field label="Category" for="adj-cat" required>
            <select
              uiSelect
              id="adj-cat"
              name="category"
              [ngModel]="category()"
              (ngModelChange)="category.set($event)"
            >
              @for (c of categories(); track c) {
                <option [value]="c">{{ catLabel[c] }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field
            label="Amount"
            for="adj-amount"
            required
            [error]="tried() && !amountMinor() ? 'Enter an amount above zero.' : null"
          >
            <input
              uiInput
              id="adj-amount"
              name="amount"
              inputmode="decimal"
              [ngModel]="amount()"
              (ngModelChange)="amount.set($event)"
            />
          </ui-form-field>
        </div>
        <ui-form-field
          label="Shown on the payslip as"
          for="adj-label"
          [hint]="'Leave blank for “' + catLabel[category()] + '”'"
        >
          <input
            uiInput
            id="adj-label"
            name="label"
            maxlength="60"
            [placeholder]="catLabel[category()]"
            [(ngModel)]="label"
          />
        </ui-form-field>
        @if (kind() === 'earning') {
          <label class="flex items-start gap-2 text-sm text-fg">
            <input
              type="checkbox"
              name="taxable"
              class="mt-0.5 accent-primary-600"
              [(ngModel)]="taxable"
            />
            <span>
              Taxable
              <span class="block text-xs text-fg-muted">Counted in this month's income tax.</span>
            </span>
          </label>
        } @else {
          <p class="rounded-md bg-surface-2 px-3 py-2 text-sm text-fg-muted">
            Taken after tax. If net pay is too small, only what's left is deducted.
          </p>
        }
        <ui-form-field label="Note" for="adj-note" hint="Optional, for your records">
          <input uiInput id="adj-note" name="note" maxlength="200" [(ngModel)]="note" />
        </ui-form-field>
        <button type="submit" hidden></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class AdjustmentDrawer {
  protected readonly data = inject<AdjustmentDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly kinds: { value: AdjustmentKind; label: string; hint: string }[] = [
    { value: 'earning', label: 'Earning', hint: 'Bonus, arrears, allowance, overtime' },
    { value: 'deduction', label: 'Deduction', hint: 'Fine or a one-off recovery' },
  ];
  protected readonly catLabel = CATEGORY_LABEL;
  private readonly it = this.data.item;
  protected readonly employeeId = signal(this.it?.employee_id ?? '');
  protected readonly kind = signal<AdjustmentKind>(this.it?.kind ?? 'earning');
  protected readonly category = signal<AdjustmentCategory>(this.it?.category ?? 'bonus');
  protected readonly categories = computed(() => categoriesOf(this.kind()));
  protected readonly amount = signal(this.it ? fromMinor(this.it.amount_minor) : '');
  protected readonly amountMinor = computed(() => {
    const n = toMinor(this.amount());
    return n && n > 0 ? n : null;
  });
  protected label =
    this.it && this.it.label !== CATEGORY_LABEL[this.it.category] ? this.it.label : '';
  protected taxable = this.it?.is_taxable ?? false;
  protected note = this.it?.note ?? '';
  protected readonly tried = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected setKind(k: AdjustmentKind): void {
    this.kind.set(k);
    if (!categoriesOf(k).includes(this.category())) this.category.set(categoriesOf(k)[0]);
  }

  protected async submit(): Promise<void> {
    this.tried.set(true);
    if (!this.employeeId() || !this.amountMinor() || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.save({
        employee_id: this.employeeId(),
        kind: this.kind(),
        category: this.category(),
        label: this.label.trim(),
        amount_minor: this.amountMinor()!,
        is_taxable: this.kind() === 'earning' && this.taxable,
        note: this.note.trim(),
      });
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      const code = p.errors?.[0]?.code ?? p.code;
      this.error.set(
        ADJUSTMENT_ERRORS[code] ?? p.errors?.[0]?.message ?? p.detail ?? 'Couldn’t save.',
      );
    } finally {
      this.saving.set(false);
    }
  }
}
