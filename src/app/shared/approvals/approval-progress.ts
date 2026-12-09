import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { UiBadge } from '../ui/badge/badge';
import { UiSkeleton } from '../ui/skeleton/skeleton';
import { ApprovalSteps } from './approval-steps';
import { ApprovalsApi } from './approvals.api';
import {
  APPROVAL_STATUS,
  stepText,
  type ApprovalRequest,
  type RequestType,
} from './approvals.models';

/**
 * Where an item's approval workflow stands (H1), for item pages and drawers. Renders nothing when the item
 * never went through a workflow, or the viewer may not see it.
 *   <app-approval-progress type="leave" [subjectId]="request.id" />
 */
@Component({
  selector: 'app-approval-progress',
  imports: [ApprovalSteps, RouterLink, UiBadge, UiSkeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loading()) {
      <ui-skeleton class="h-16 w-full rounded-md" />
    } @else if (req(); as r) {
      <section
        class="rounded-lg border border-border bg-surface p-4"
        aria-labelledby="ap-progress-title"
      >
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 id="ap-progress-title" class="text-sm font-semibold text-fg">
            Approval · {{ r.workflow_name }}
          </h3>
          <span class="flex items-center gap-2">
            @if (r.status === 'pending') {
              <span class="text-xs text-fg-muted">{{ stepText(r) }}</span>
            }
            <ui-badge [tone]="status[r.status].tone" dot>{{ status[r.status].label }}</ui-badge>
          </span>
        </div>
        <app-approval-steps [request]="r" />
        @if (r.can_act) {
          <a
            routerLink="/approvals"
            class="mt-3 inline-block text-sm font-medium text-primary-700 hover:underline dark:text-primary-300"
            >Decide in Approvals</a
          >
        }
      </section>
    }
  `,
})
export class ApprovalProgress {
  private readonly api = inject(ApprovalsApi);
  readonly type = input.required<RequestType>();
  readonly subjectId = input.required<string>();
  /** Reloads whenever this changes, e.g. bind the item's status so a decision refreshes it. */
  readonly version = input<unknown>(0);
  protected readonly req = signal<ApprovalRequest | null>(null);
  protected readonly loading = signal(true);
  protected readonly status = APPROVAL_STATUS;
  protected readonly stepText = stepText;

  constructor() {
    effect(() => {
      const [type, id] = [this.type(), this.subjectId()];
      this.version();
      void this.load(type, id);
    });
  }

  private async load(type: RequestType, id: string): Promise<void> {
    this.loading.set(!this.req());
    try {
      this.req.set(await firstValueFrom(this.api.subject(type, id)));
    } catch {
      this.req.set(null); // Progress is extra information; the item page works without it.
    } finally {
      this.loading.set(false);
    }
  }
}
