import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  model,
  output,
} from '@angular/core';
import { UiButton } from '../button/button';
import { UiIcon } from '../icon/icon';

/**
 * Toolbar above lists: debounced search, any filter controls (projected), active-filter count and "Clear".
 *   <ui-filter-bar [(search)]="q" placeholder="Search students" [activeCount]="activeFilters()" (clear)="reset()">
 *     <select uiSelect …>…</select>
 *     <ui-combobox …/>
 *     <div filter-actions><button uiButton variant="outline" icon="download">Export</button></div>
 *   </ui-filter-bar>
 * `search` updates 300 ms after typing stops (Enter applies at once); `clear` also empties the search.
 */
@Component({
  selector: 'ui-filter-bar',
  imports: [UiButton, UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center' },
  template: `
    <div class="relative w-full sm:w-64">
      <ui-icon
        name="search"
        [size]="15"
        class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-subtle"
      />
      <input
        type="search"
        class="h-9 w-full rounded-md border border-border-strong bg-surface pr-3 pl-9 text-sm text-fg shadow-xs placeholder:text-fg-subtle transition-colors duration-150 hover:border-fg-subtle focus:border-primary-500 focus:ring-3 focus:ring-primary-500/20 focus:outline-none"
        [placeholder]="placeholder()"
        [attr.aria-label]="placeholder()"
        [value]="search()"
        (input)="typed($any($event.target).value)"
        (keydown.enter)="apply($any($event.target).value)"
      />
    </div>
    <div class="flex flex-wrap items-center gap-2"><ng-content /></div>
    @if (activeCount() > 0 || search()) {
      <button uiButton variant="ghost" size="sm" icon="x" (click)="clearAll()">
        Clear{{ activeCount() > 0 ? ' (' + activeCount() + ')' : '' }}
      </button>
    }
    <div class="flex items-center gap-2 sm:ml-auto empty:hidden">
      <ng-content select="[filter-actions]" />
    </div>
  `,
})
export class UiFilterBar {
  readonly search = model('');
  readonly placeholder = input('Search…');
  /** Number of filters (besides search) currently applied. */
  readonly activeCount = input(0);
  readonly clear = output<void>();
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected typed(v: string) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.apply(v), 300);
  }

  protected apply(v: string) {
    clearTimeout(this.timer);
    if (v.trim() !== this.search()) this.search.set(v.trim());
  }

  protected clearAll() {
    clearTimeout(this.timer);
    this.search.set('');
    this.clear.emit();
  }
}
