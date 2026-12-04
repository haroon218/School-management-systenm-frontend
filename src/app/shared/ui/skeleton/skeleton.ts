import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Loading placeholder that matches final layout (prefer over spinners for content areas).
 *   <ui-skeleton class="h-4 w-32" />   — size it with utility classes
 */
@Component({
  selector: 'ui-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'relative block overflow-hidden bg-surface-3',
    '[class.rounded-full]': 'shape() === "circle"',
    '[class.rounded-md]': 'shape() === "rect"',
    'aria-hidden': 'true',
  },
  template: `<span
    class="absolute inset-0 -translate-x-full bg-linear-to-r from-transparent via-white/40 to-transparent dark:via-white/5"
    style="animation: shimmer 1.4s infinite"
  ></span>`,
})
export class UiSkeleton {
  readonly shape = input<'rect' | 'circle'>('rect');
}
