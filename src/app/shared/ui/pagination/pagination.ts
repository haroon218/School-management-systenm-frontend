import { ChangeDetectionStrategy, Component, booleanAttribute, input, output } from '@angular/core';
import { UiButton } from '../button/button';

/**
 * Cursor pagination footer (matches API `meta.next_cursor` / `has_more`).
 * The parent keeps a stack of previous cursors for "Previous".
 *   <ui-pagination [hasPrev]="store.hasPrev()" [hasNext]="store.hasMore()" [summary]="'Showing 25'" (prev)="…" (next)="…" />
 */
@Component({
  selector: 'ui-pagination',
  imports: [UiButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex items-center justify-between gap-3 px-4 py-3 text-xs text-fg-muted' },
  template: `
    <span>{{ summary() }}</span>
    <div class="flex items-center gap-2">
      <button
        uiButton
        variant="outline"
        size="sm"
        icon="chevron-left"
        [disabled]="!hasPrev()"
        (click)="prev.emit()"
      >
        Previous
      </button>
      <button
        uiButton
        variant="outline"
        size="sm"
        iconRight="chevron-right"
        [disabled]="!hasNext()"
        (click)="next.emit()"
      >
        Next
      </button>
    </div>
  `,
})
export class UiPagination {
  readonly hasPrev = input(false, { transform: booleanAttribute });
  readonly hasNext = input(false, { transform: booleanAttribute });
  readonly summary = input('');
  readonly prev = output<void>();
  readonly next = output<void>();
}
