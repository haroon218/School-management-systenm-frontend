import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { toProblem } from '../../../core/http/api.models';
import {
  APPROVAL_ERRORS,
  APPROVAL_STATUS,
  ApprovalSteps,
  type ApprovalRequest,
  stepText,
} from '../../../shared/approvals';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiBadge, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput } from '../../../shared/ui';

export interface DecideData {
  request: ApprovalRequest;
  /** null = view only. */
  approve: boolean | null;
  decide?: (note: string) => Promise<unknown>;
}

/** A request's details and steps; approve or reject its current step. */
@Component({
  selector: 'app-approval-decide-drawer',
  imports: [
    ApprovalSteps,
    FormsModule,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell [title]="heading" [description]="r.type_label + ' · ' + r.title">
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <dl class="mb-5 grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2 text-sm">
        <dt class="text-fg-muted">Status</dt>
        <dd>
          <ui-badge [tone]="status[r.status].tone" dot>{{ status[r.status].label }}</ui-badge>
          @if (r.status === 'pending') {
            <span class="ml-2 text-fg-muted">{{ stepText(r) }}</span>
          }
        </dd>
        <dt class="text-fg-muted">Requested by</dt>
        <dd class="text-fg">{{ r.requester_name || '—' }}</dd>
        @if (r.amount_minor !== null) {
          <dt class="text-fg-muted">Amount</dt>
          <dd class="text-fg tabular-nums">{{ r.amount_minor | money }}</dd>
        }
        @if (r.days !== null) {
          <dt class="text-fg-muted">Days</dt>
          <dd class="text-fg tabular-nums">{{ r.days }}</dd>
        }
        @if (r.branch_name) {
          <dt class="text-fg-muted">Branch</dt>
          <dd class="text-fg">{{ r.branch_name }}</dd>
        }
        <dt class="text-fg-muted">Workflow</dt>
        <dd class="text-fg">{{ r.workflow_name }}</dd>
        @if (r.link) {
          <dt class="text-fg-muted">Item</dt>
          <dd>
            <a
              [routerLink]="r.link"
              (click)="ref.close()"
              class="font-medium text-primary-700 hover:underline dark:text-primary-300"
              >Open it</a
            >
          </dd>
        }
      </dl>
      @if (r.act_via === 'delegate') {
        <p class="mb-4 rounded-md bg-info-soft px-3 py-2 text-sm text-info">
          You're deciding as a delegate; it's recorded on behalf of the approver.
        </p>
      } @else if (r.act_via === 'escalation') {
        <p class="mb-4 rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">
          This waited past the workflow's time, so it was escalated to you.
        </p>
      }
      <h3 class="mb-3 text-sm font-semibold text-fg">Steps</h3>
      <app-approval-steps [request]="r" />

      @if (data.approve !== null) {
        <div class="mt-5">
          <ui-form-field
            [label]="data.approve ? 'Note' : 'Why is it rejected?'"
            for="ap-note"
            [required]="!data.approve"
            [hint]="data.approve ? 'Optional; the requester sees it' : 'The requester sees this'"
            [error]="tried() && !data.approve && !note.trim() ? 'Say why it is rejected.' : null"
          >
            <textarea
              uiInput
              id="ap-note"
              rows="3"
              maxlength="500"
              [(ngModel)]="note"
              [disabled]="saving()"
            ></textarea>
          </ui-form-field>
        </div>
      }
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">
          {{ data.approve === null ? 'Close' : 'Cancel' }}
        </button>
        @if (data.approve !== null) {
          <button
            uiButton
            type="button"
            [variant]="data.approve ? 'primary' : 'danger'"
            [icon]="data.approve ? 'check' : 'x'"
            [loading]="saving()"
            (click)="submit()"
          >
            {{ data.approve ? (last ? 'Approve' : 'Approve step') : 'Reject' }}
          </button>
        }
      </div>
    </ui-drawer-shell>
  `,
})
export class DecideDrawer {
  protected readonly data = inject<DecideData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly r = this.data.request;
  protected readonly status = APPROVAL_STATUS;
  protected readonly stepText = stepText;
  protected readonly last = this.r.current_step + 1 >= this.r.step_count;
  protected readonly heading =
    this.data.approve === null ? 'Approval' : this.data.approve ? 'Approve' : 'Reject';
  protected note = '';
  protected readonly saving = signal(false);
  protected readonly tried = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async submit(): Promise<void> {
    this.tried.set(true);
    if (this.saving() || (!this.data.approve && !this.note.trim())) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.decide!(this.note.trim());
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(APPROVAL_ERRORS[p.code] ?? p.detail ?? 'Something went wrong.');
    } finally {
      this.saving.set(false);
    }
  }
}
