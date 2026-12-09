import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { UiIcon } from '../ui/icon/icon';
import type { IconName } from '../ui/icon/icons';
import {
  actorText,
  approversText,
  type ApprovalRequest,
  type StepStatus,
} from './approvals.models';

const MARK: Record<StepStatus, { icon: IconName; cls: string; label: string }> = {
  done: { icon: 'check', cls: 'bg-success-soft text-success', label: 'Approved' },
  current: { icon: 'clock', cls: 'bg-warning-soft text-warning', label: 'Waiting' },
  waiting: { icon: 'ellipsis', cls: 'bg-surface-3 text-fg-subtle', label: 'Next' },
  rejected: { icon: 'x', cls: 'bg-danger-soft text-danger', label: 'Rejected' },
  withdrawn: { icon: 'rotate-ccw', cls: 'bg-surface-3 text-fg-muted', label: 'Withdrawn' },
};

/** A request's steps as a vertical timeline: who approves, who acted, notes. */
@Component({
  selector: 'app-approval-steps',
  imports: [DatePipe, UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ol class="flex flex-col gap-3" [attr.aria-label]="'Approval steps of ' + request().title">
      @for (s of request().steps; track s.index) {
        <li class="flex gap-3">
          <span
            class="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full"
            [class]="mark[s.status].cls"
            [attr.aria-label]="mark[s.status].label"
          >
            <ui-icon [name]="mark[s.status].icon" [size]="14" />
          </span>
          <div class="min-w-0 text-sm">
            <p class="text-fg">
              <span class="font-medium">{{ s.index + 1 }}. {{ s.label }}</span>
              <span class="text-fg-muted"> · {{ mark[s.status].label }}</span>
            </p>
            @if (s.acted_by) {
              <p class="text-fg-muted">
                {{ actor(s) }}
                @if (s.acted_at) {
                  · {{ s.acted_at | date: 'MMM d, h:mm a' }}
                }
              </p>
            } @else if (s.approvers.length) {
              <p class="text-fg-muted">{{ who(s.approvers) }}</p>
            }
            @if (s.note) {
              <p class="mt-1 rounded-md bg-surface-2 px-2.5 py-1.5 text-fg-muted">“{{ s.note }}”</p>
            }
          </div>
        </li>
      }
    </ol>
  `,
})
export class ApprovalSteps {
  readonly request = input.required<ApprovalRequest>();
  protected readonly mark = MARK;
  protected readonly actor = actorText;
  protected readonly who = approversText;
}
