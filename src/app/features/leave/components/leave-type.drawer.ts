import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiSwitch } from '../../../shared/ui/switch/switch';
import {
  isHalfStep,
  LEAVE_ERRORS,
  type LeaveType,
  type LeaveTypeInput,
} from '../data-access/leave.models';

export interface LeaveTypeData {
  type: LeaveType | null;
  save: (input: LeaveTypeInput) => Promise<unknown>;
}

/** Add or edit a leave type: yearly quota, paid or unpaid, carry-forward. */
@Component({
  selector: 'app-leave-type-drawer',
  imports: [FormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput, UiSwitch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.type ? 'Edit leave type' : 'Add leave type'"
      description="Quota changes apply to balances created from now on."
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
        <div class="grid grid-cols-[1fr_7rem] gap-3">
          <ui-form-field
            label="Name"
            for="lt-name"
            required
            [error]="tried() && !v.name.trim() ? 'Enter a name.' : null"
          >
            <input uiInput id="lt-name" maxlength="60" [(ngModel)]="v.name" />
          </ui-form-field>
          <ui-form-field label="Code" for="lt-code" hint="e.g. CL">
            <input uiInput id="lt-code" maxlength="10" [(ngModel)]="v.code" />
          </ui-form-field>
        </div>
        <ui-switch [(checked)]="v.is_paid" description="Unpaid leave has no yearly limit.">
          Paid leave
        </ui-switch>
        @if (v.is_paid) {
          <div class="grid grid-cols-2 gap-3">
            <ui-form-field
              label="Days per year"
              for="lt-quota"
              [error]="tried() && !isHalfStep(v.yearly_quota) ? 'Whole or half days.' : null"
            >
              <input
                uiInput
                id="lt-quota"
                type="number"
                min="0"
                step="0.5"
                [(ngModel)]="v.yearly_quota"
              />
            </ui-form-field>
            <ui-form-field
              label="Carry forward up to"
              for="lt-carry"
              hint="Unused days into next year"
              [error]="tried() && !isHalfStep(v.carry_forward_max) ? 'Whole or half days.' : null"
            >
              <input
                uiInput
                id="lt-carry"
                type="number"
                min="0"
                step="0.5"
                [(ngModel)]="v.carry_forward_max"
              />
            </ui-form-field>
          </div>
        }
        <ui-switch [(checked)]="v.is_active" description="Inactive types can't be applied for.">
          In use
        </ui-switch>
      </div>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class LeaveTypeDrawer {
  protected readonly data = inject<LeaveTypeData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly isHalfStep = isHalfStep;
  protected readonly v: LeaveTypeInput = {
    name: this.data.type?.name ?? '',
    code: this.data.type?.code ?? '',
    yearly_quota: this.data.type?.yearly_quota ?? 0,
    is_paid: this.data.type?.is_paid ?? true,
    carry_forward_max: this.data.type?.carry_forward_max ?? 0,
    is_active: this.data.type?.is_active ?? true,
    sort: this.data.type?.sort,
  };
  protected readonly saving = signal(false);
  protected readonly tried = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async submit(): Promise<void> {
    this.tried.set(true);
    const v = this.v;
    if (!v.name.trim() || this.saving()) return;
    if (v.is_paid && (!isHalfStep(v.yearly_quota) || !isHalfStep(v.carry_forward_max))) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.save({
        ...v,
        name: v.name.trim(),
        code: v.code?.trim() || undefined,
        yearly_quota: v.is_paid ? v.yearly_quota : 0,
        carry_forward_max: v.is_paid ? v.carry_forward_max : 0,
      });
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(LEAVE_ERRORS[p.code] ?? p.detail ?? 'Couldn’t save. Try again.');
    } finally {
      this.saving.set(false);
    }
  }
}
