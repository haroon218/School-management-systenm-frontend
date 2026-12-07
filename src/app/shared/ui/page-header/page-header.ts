import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { UiIcon } from '../icon/icon';

export interface Breadcrumb {
  label: string;
  link?: string;
}

/**
 * Top of every page: breadcrumbs, title, description and primary actions (projected, right-aligned).
 *   <ui-page-header title="Students" description="All enrolled students" [breadcrumbs]="[{label:'Academics'}]">
 *     <button uiButton icon="plus">Add student</button>
 *   </ui-page-header>
 */
@Component({
  selector: 'ui-page-header',
  imports: [RouterLink, UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between',
  },
  template: `
    <div class="min-w-0">
      @if (eyebrow()) {
        <p class="mb-1.5 text-xs font-medium tracking-wide text-fg-subtle uppercase">
          {{ eyebrow() }}
        </p>
      }
      @if (breadcrumbs().length) {
        <nav aria-label="Breadcrumb" class="mb-1.5 flex items-center gap-1 text-xs text-fg-subtle">
          @for (b of breadcrumbs(); track b.label; let last = $last) {
            @if (b.link) {
              <a [routerLink]="b.link" class="hover:text-fg">{{ b.label }}</a>
            } @else {
              <span>{{ b.label }}</span>
            }
            @if (!last) {
              <ui-icon name="chevron-right" [size]="12" />
            }
          }
        </nav>
      }
      <h1 class="truncate text-xl font-semibold tracking-tight text-fg sm:text-2xl">
        {{ title() }}
      </h1>
      @if (description()) {
        <p class="mt-1 text-sm text-fg-muted">{{ description() }}</p>
      }
    </div>
    <div class="flex flex-wrap items-center gap-2"><ng-content /></div>
  `,
})
export class UiPageHeader {
  readonly title = input.required<string>();
  readonly description = input<string>();
  readonly breadcrumbs = input<Breadcrumb[]>([]);
  /** Small line above the title (e.g. today's date). */
  readonly eyebrow = input<string>();
}
