import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { formatDate, todayIso } from '../../../shared/ui/date-picker/date-utils';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import {
  UiCheckbox,
  UiFormField,
  UiInput,
  UiSelect,
} from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import {
  daysLabel,
  LEAVE_ERRORS,
  type LeaveApply,
  type LeaveBalance,
  type LeaveType,
} from '../data-access/leave.models';
import { EmployeePicker } from './employee-picker';

export interface ApplyLeaveData {
  /** HR applying for someone else: shows the staff picker. */
  onBehalf: boolean;
  types: LeaveType[];
  /** My balances, to show what's left (self-service only). */
  balances?: LeaveBalance[];
  submit: (input: LeaveApply) => Promise<unknown>;
}

/** Apply for leave — for yourself or, with hr.leave.manage, on behalf of a staff member. */
@Component({
  selector: 'app-apply-leave-drawer',
  imports: [
    EmployeePicker,
    FormsModule,
    UiButton,
    UiCheckbox,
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
      [title]="data.onBehalf ? 'Add leave for staff' : 'Apply for leave'"
      description="Weekly offs and holidays inside the dates aren't counted."
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <div class="flex flex-col gap-4">
        @if (data.onBehalf) {
          <ui-form-field
            label="Staff member"
            for="lv-emp"
            required
            [error]="tried() && !employee() ? 'Choose who the leave is for.' : null"
          >
            <app-employee-picker id="lv-emp" [(value)]="employee" [disabled]="saving()" />
          </ui-form-field>
        }
        <ui-form-field
          label="Leave type"
          for="lv-type"
          required
          [hint]="remainingHint()"
          [error]="tried() && !type() ? 'Choose a leave type.' : null"
        >
          <select
            uiSelect
            id="lv-type"
            [ngModel]="type()"
            (ngModelChange)="type.set($event)"
            [disabled]="saving()"
          >
            <option value="" disabled>Select…</option>
            @for (t of activeTypes; track t.id) {
              <option [value]="t.id">{{ t.name }}{{ t.is_paid ? '' : ' (unpaid)' }}</option>
            }
          </select>
        </ui-form-field>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="From" for="lv-from" required>
            <ui-date-picker
              id="lv-from"
              [ngModel]="from()"
              (ngModelChange)="setFrom($event)"
              [disabled]="saving()"
            />
          </ui-form-field>
          <ui-form-field label="To" for="lv-to" required [error]="rangeError()">
            <ui-date-picker
              id="lv-to"
              [ngModel]="to()"
              (ngModelChange)="to.set($event)"
              [disabled]="saving() || half()"
              [min]="from() || undefined"
            />
          </ui-form-field>
        </div>
        <label class="flex items-center gap-2 text-sm text-fg">
          <input
            type="checkbox"
            uiCheckbox
            [ngModel]="half()"
            (ngModelChange)="setHalf($event)"
            [disabled]="saving()"
          />
          Half day
        </label>
        <ui-form-field label="Reason" for="lv-reason" hint="Optional, seen by approvers">
          <textarea
            uiInput
            id="lv-reason"
            rows="3"
            maxlength="1000"
            [(ngModel)]="reason"
            [disabled]="saving()"
          ></textarea>
        </ui-form-field>
      </div>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" icon="send" [loading]="saving()" (click)="submit()">
          {{ data.onBehalf ? 'Add leave' : 'Submit request' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class ApplyLeaveDrawer {
  protected readonly data = inject<ApplyLeaveData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly activeTypes = this.data.types.filter((t) => t.is_active);

  protected readonly employee = signal<string | null>(null);
  protected readonly type = signal('');
  protected readonly from = signal<string | null>(todayIso());
  protected readonly to = signal<string | null>(todayIso());
  protected readonly half = signal(false);
  protected reason = '';
  protected readonly saving = signal(false);
  protected readonly tried = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly remainingHint = computed(() => {
    const b = this.data.balances?.find((x) => x.leave_type_id === this.type());
    if (!b) return undefined;
    return b.remaining === null ? 'Unpaid — no limit' : `${daysLabel(b.remaining)} left`;
  });

  protected readonly rangeError = computed(() => {
    const f = this.from();
    const t = this.to();
    if (this.tried() && (!f || !t)) return 'Choose the dates.';
    if (f && t && t < f) return 'Ends before it starts.';
    if (f && t && f.slice(0, 4) !== t.slice(0, 4))
      return `Split leave at the year end (to ${formatDate(`${f.slice(0, 4)}-12-31`)}).`;
    return null;
  });

  protected setFrom(v: string | null): void {
    this.from.set(v);
    const t = this.to();
    if (v && (this.half() || !t || t < v)) this.to.set(v);
  }

  protected setHalf(v: boolean): void {
    this.half.set(v);
    if (v) this.to.set(this.from());
  }

  protected async submit(): Promise<void> {
    this.tried.set(true);
    if (this.saving()) return;
    if (!this.type() || !this.from() || !this.to() || this.rangeError()) return;
    if (this.data.onBehalf && !this.employee()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.submit({
        employee_id: this.data.onBehalf ? this.employee()! : undefined,
        leave_type_id: this.type(),
        from_date: this.from()!,
        to_date: this.to()!,
        half_day: this.half(),
        reason: this.reason.trim() || undefined,
      });
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(LEAVE_ERRORS[p.code] ?? p.detail ?? 'Couldn’t submit. Try again.');
    } finally {
      this.saving.set(false);
    }
  }
}
