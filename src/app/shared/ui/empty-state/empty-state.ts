import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { UiIcon } from '../icon/icon';
import type { IconName } from '../icon/icons';

/**
 * Every list/table must show this when empty — explain why and offer the next action.
 *   <ui-empty-state icon="users" title="No students yet" description="Add or import students to get started.">
 *     <button uiButton icon="upload">Import CSV</button>
 *   </ui-empty-state>
 */
@Component({
  selector: 'ui-empty-state',
  imports: [UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col items-center justify-center px-6 py-12 text-center' },
  template: `
    <div
      class="mb-4 flex size-12 items-center justify-center rounded-xl bg-primary-50 text-primary-600 dark:bg-primary-900/40 dark:text-primary-300"
    >
      <ui-icon [name]="icon()" [size]="22" />
    </div>
    <h3 class="text-sm font-semibold text-fg">{{ title() }}</h3>
    @if (description()) {
      <p class="mt-1 max-w-sm text-sm text-fg-muted">{{ description() }}</p>
    }
    <div class="mt-5 flex flex-wrap items-center justify-center gap-2"><ng-content /></div>
  `,
})
export class UiEmptyState {
  readonly icon = input<IconName>('inbox');
  readonly title = input.required<string>();
  readonly description = input<string>();
}
