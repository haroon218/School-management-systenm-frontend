import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { type ComplaintUpdate, updateTitle } from '../data-access/front-office.models';

/** The complaint's history, oldest first: status moves, assignments and notes. */
@Component({
  selector: 'app-complaint-trail',
  imports: [DatePipe, UiBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!updates().length) {
      <p class="text-sm text-fg-muted">Nothing yet.</p>
    } @else {
      <ol class="flex flex-col gap-4" aria-label="History">
        @for (u of updates(); track u.id) {
          <li
            class="border-l-2 pl-3"
            [class]="
              u.internal ? 'border-warning' : u.by_family ? 'border-primary-600' : 'border-border'
            "
            [attr.data-testid]="'update-' + $index"
          >
            <div class="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
              <span class="font-medium text-fg">{{ u.author_name }}</span>
              @if (u.by_family) {
                <span>(family)</span>
              }
              <span>· {{ u.created_at | date: 'd MMM, h:mm a' }}</span>
              @if (title(u); as t) {
                <ui-badge tone="primary">{{ t }}</ui-badge>
              }
              @if (u.internal) {
                <ui-badge tone="warning">Internal</ui-badge>
              }
            </div>
            @if (u.note) {
              <p class="mt-1 text-sm whitespace-pre-line text-fg">{{ u.note }}</p>
            }
          </li>
        }
      </ol>
    }
  `,
})
export class ComplaintTrail {
  readonly updates = input.required<ComplaintUpdate[]>();
  protected readonly title = updateTitle;
}
