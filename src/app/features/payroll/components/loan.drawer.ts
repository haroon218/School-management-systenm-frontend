import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiButton } from '../../../shared/ui/button/button';
import { type ComboOption, UiCombobox } from '../../../shared/ui/combobox/combobox';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { toMinor } from '../../../shared/utils/money';
import {
  instalments,
  LOAN_ERRORS,
  periodLabel,
  type LoanInput,
  type LoanKind,
} from '../data-access/payroll.models';

export interface LoanDrawerData {
  employees: ComboOption[];
  /** Pre-selects an employee (from their salary page). */
  employeeId?: string;
  create: (input: LoanInput) => Promise<unknown>;
}

/** Record a loan (monthly instalments) or a salary advance (taken back from one payslip). */
@Component({
  selector: 'app-loan-drawer',
  imports: [
    FormsModule,
    MoneyPipe,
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
      title="New loan or advance"
      description="Recoveries are deducted automatically when payroll is computed."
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
          for="loan-emp"
          required
          [error]="tried() && !employeeId() ? 'Choose an employee.' : null"
        >
          <ui-combobox
            id="loan-emp"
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
                    (change)="kind.set(k.value)"
                  />{{ k.label }}
                </span>
                <span class="text-xs">{{ k.hint }}</span>
              </label>
            }
          </div>
        </fieldset>
        <div class="grid gap-4 sm:grid-cols-2">
          <ui-form-field label="Amount" for="loan-amount" required [error]="shown('amount')">
            <input
              uiInput
              id="loan-amount"
              name="amount"
              inputmode="decimal"
              [ngModel]="amount()"
              (ngModelChange)="amount.set($event)"
            />
          </ui-form-field>
          @if (kind() === 'loan') {
            <ui-form-field
              label="Monthly instalment"
              for="loan-inst"
              required
              [error]="shown('installment')"
            >
              <input
                uiInput
                id="loan-inst"
                name="installment"
                inputmode="decimal"
                [ngModel]="installment()"
                (ngModelChange)="installment.set($event)"
              />
            </ui-form-field>
          }
        </div>
        <ui-form-field
          [label]="kind() === 'loan' ? 'First instalment' : 'Recover from'"
          for="loan-start"
          required
        >
          <select
            uiSelect
            id="loan-start"
            name="start"
            [ngModel]="start()"
            (ngModelChange)="start.set($event)"
          >
            @for (p of periods; track p) {
              <option [value]="p">{{ label(p) }} payroll</option>
            }
          </select>
        </ui-form-field>
        <ui-form-field label="Reason" for="loan-reason">
          <input uiInput id="loan-reason" name="reason" maxlength="300" [(ngModel)]="reason" />
        </ui-form-field>
        @if (schedule(); as s) {
          <p class="rounded-md bg-surface-2 px-3 py-2 text-sm text-fg-muted" data-testid="schedule">
            @if (kind() === 'advance') {
              The full {{ s.amount | money }} comes off the {{ label(start()) }} payslip.
            } @else {
              {{ s.months }} {{ s.months === 1 ? 'instalment' : 'instalments' }} of up to
              {{ s.installment | money }}, from {{ label(start()) }}.
            }
          </p>
        }
        <button type="submit" hidden></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class LoanDrawer {
  protected readonly data = inject<LoanDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly kinds: { value: LoanKind; label: string; hint: string }[] = [
    { value: 'loan', label: 'Loan', hint: 'Repaid in monthly instalments' },
    { value: 'advance', label: 'Salary advance', hint: 'Taken back from one payslip' },
  ];
  /** Last month to five months ahead; this month is the usual choice. */
  protected readonly periods = Array.from({ length: 7 }, (_, i) => {
    const [y, m] = todayIso().split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 2 + i, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  });
  protected readonly label = periodLabel;
  protected readonly employeeId = signal(this.data.employeeId ?? '');
  protected readonly kind = signal<LoanKind>('loan');
  protected readonly amount = signal('');
  protected readonly installment = signal('');
  protected readonly start = signal(this.periods[1]);
  protected reason = '';
  protected readonly tried = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  private readonly amountMinor = computed(() => toMinor(this.amount()));
  private readonly installmentMinor = computed(() =>
    this.kind() === 'advance' ? this.amountMinor() : toMinor(this.installment()),
  );

  protected readonly schedule = computed(() => {
    const a = this.amountMinor();
    const i = this.installmentMinor();
    if (!a || !i || i > a) return null;
    return { amount: a, installment: i, months: instalments(a, i) };
  });

  protected shown(field: 'amount' | 'installment'): string | null {
    if (!this.tried()) return null;
    const a = this.amountMinor();
    if (field === 'amount') return a ? null : 'Enter an amount above zero.';
    const i = this.installmentMinor();
    if (!i) return 'Enter the monthly instalment.';
    return a && i > a ? 'The instalment can’t be more than the amount.' : null;
  }

  protected async submit(): Promise<void> {
    this.tried.set(true);
    if (!this.employeeId() || this.shown('amount') || this.shown('installment') || this.saving())
      return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.create({
        employee_id: this.employeeId(),
        kind: this.kind(),
        principal_minor: this.amountMinor()!,
        installment_minor: this.installmentMinor()!,
        start_period: this.start(),
        reason: this.reason.trim() || undefined,
      });
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(LOAN_ERRORS[p.code] ?? p.detail ?? 'Couldn’t save. Try again.');
    } finally {
      this.saving.set(false);
    }
  }
}
