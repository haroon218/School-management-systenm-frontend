import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import {
  UiButton,
  UiDatePicker,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  todayIso,
} from '../../../shared/ui';
import { EMPLOYEE_STATUS, type Employee, type EmployeeStatus } from '../data-access/staff.models';

export interface StatusDrawerData {
  employee: Employee;
  save: (status: EmployeeStatus, exitDate?: string) => Promise<void>;
}

const OPTIONS: { value: EmployeeStatus; hint: string }[] = [
  { value: 'active', hint: 'Working normally.' },
  { value: 'on_leave', hint: 'Away for a while; stays in the directory.' },
  { value: 'resigned', hint: 'Left by choice. Needs a last working day.' },
  { value: 'terminated', hint: 'Let go. Needs a last working day.' },
];

/** Change an employee's status; leaving needs an exit date on or after joining. */
@Component({
  selector: 'app-status-drawer',
  imports: [ReactiveFormsModule, UiButton, UiDatePicker, UiDrawerShell, UiFormField, UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell title="Change status" [description]="data.employee.full_name">
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form [formGroup]="form" (ngSubmit)="submit()" class="flex flex-col gap-4">
        <div role="radiogroup" aria-label="Status" class="flex flex-col gap-2">
          @for (o of options; track o.value) {
            <label
              class="flex cursor-pointer gap-3 rounded-lg border p-3 transition"
              [class]="
                status() === o.value
                  ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/30'
                  : 'border-border hover:bg-surface-2'
              "
            >
              <input
                type="radio"
                formControlName="status"
                [value]="o.value"
                class="mt-1 accent-primary-600"
              />
              <span>
                <span class="block text-sm font-medium text-fg">{{ label(o.value) }}</span>
                <span class="block text-xs text-fg-muted">{{ o.hint }}</span>
              </span>
            </label>
          }
        </div>
        @if (leaving()) {
          <ui-form-field label="Last working day" for="st-exit" required [error]="exitError()">
            <ui-date-picker id="st-exit" formControlName="exit_date" />
          </ui-form-field>
        }
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button
          uiButton
          type="button"
          [variant]="leaving() ? 'danger' : 'primary'"
          [loading]="saving()"
          [disabled]="status() === data.employee.status"
          (click)="submit()"
        >
          Save
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class StatusDrawer {
  protected readonly data = inject<StatusDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly options = OPTIONS;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly serverExit = signal<string | null>(null);
  private readonly touched = signal(false);

  protected readonly form = inject(NonNullableFormBuilder).group({
    status: [this.data.employee.status],
    exit_date: [this.data.employee.exit_date ?? todayIso()],
  });
  protected readonly status = toSignal(this.form.controls.status.valueChanges, {
    initialValue: this.form.controls.status.value,
  });
  private readonly exit = toSignal(this.form.controls.exit_date.valueChanges, {
    initialValue: this.form.controls.exit_date.value,
  });
  protected readonly leaving = computed(
    () => this.status() === 'resigned' || this.status() === 'terminated',
  );
  protected readonly exitError = computed(() => {
    if (this.serverExit()) return this.serverExit();
    if (!this.touched()) return null;
    if (!this.exit()) return 'Required.';
    if (this.exit() < this.data.employee.joining_date) return "Can't be before the joining date.";
    return null;
  });

  protected label(s: EmployeeStatus): string {
    return EMPLOYEE_STATUS[s].label;
  }

  protected async submit(): Promise<void> {
    this.touched.set(true);
    this.serverExit.set(null);
    if (this.leaving() && this.exitError()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.save(this.status(), this.leaving() ? this.exit() : undefined);
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      const fe = p.errors?.find((x) => x.field === 'exit_date');
      if (fe) this.serverExit.set(fe.message);
      else this.error.set(p.detail ?? 'Could not change the status.');
    } finally {
      this.saving.set(false);
    }
  }
}
