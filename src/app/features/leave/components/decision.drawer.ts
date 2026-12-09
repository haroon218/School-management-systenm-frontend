import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { ApprovalProgress } from '../../../shared/approvals/approval-progress';
import { UiButton } from '../../../shared/ui/button/button';
import { formatDate } from '../../../shared/ui/date-picker/date-utils';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { daysLabel, LEAVE_ERRORS, type LeaveRequest } from '../data-access/leave.models';

export interface DecisionData {
  request: LeaveRequest;
  approve: boolean;
  decide: (note: string) => Promise<unknown>;
}

/** Approve or reject a pending leave request, with an optional note to the employee. */
@Component({
  selector: 'app-leave-decision-drawer',
  imports: [ApprovalProgress, FormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.approve ? 'Approve leave' : 'Reject leave'"
      [description]="r.employee_name + ' · ' + r.type_name"
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <dl class="mb-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt class="text-fg-muted">Dates</dt>
        <dd class="text-fg">{{ dates }}</dd>
        <dt class="text-fg-muted">Working days</dt>
        <dd class="text-fg">{{ days }}</dd>
        @if (r.reason) {
          <dt class="text-fg-muted">Reason</dt>
          <dd class="text-fg">{{ r.reason }}</dd>
        }
      </dl>
      <app-approval-progress type="leave" [subjectId]="r.id" class="mb-4 block" />
      @if (data.approve) {
        <p class="mb-4 text-sm text-fg-muted">
          The days come off their {{ r.type_name.toLowerCase() }} balance and staff attendance is
          marked as leave.
        </p>
      }
      <ui-form-field
        label="Note to the employee"
        for="lv-note"
        [hint]="data.approve ? 'Optional' : 'Optional — say why, so they can re-apply'"
      >
        <textarea
          uiInput
          id="lv-note"
          rows="3"
          maxlength="500"
          [(ngModel)]="note"
          [disabled]="saving()"
        ></textarea>
      </ui-form-field>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button
          uiButton
          type="button"
          [variant]="data.approve ? 'primary' : 'danger'"
          [icon]="data.approve ? 'check' : 'x'"
          [loading]="saving()"
          (click)="submit()"
        >
          {{ data.approve ? 'Approve' : 'Reject' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class DecisionDrawer {
  protected readonly data = inject<DecisionData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly r = this.data.request;
  protected readonly dates =
    this.r.from_date === this.r.to_date
      ? formatDate(this.r.from_date)
      : `${formatDate(this.r.from_date)} – ${formatDate(this.r.to_date)}`;
  protected readonly days = daysLabel(this.r.days);
  protected note = '';
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async submit(): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.decide(this.note.trim());
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(LEAVE_ERRORS[p.code] ?? p.detail ?? 'Something went wrong.');
    } finally {
      this.saving.set(false);
    }
  }
}
