import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';

/**
 * Surface container.
 *   <ui-card>
 *     <ui-card-header title="Fee collection" subtitle="This month"> <button uiButton …/> </ui-card-header>
 *     …content…
 *   </ui-card>
 */
@Component({
  selector: 'ui-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block rounded-xl border border-border bg-surface shadow-xs',
    '[class.p-5]': '!flush()',
  },
  template: `<ng-content />`,
})
export class UiCard {
  /** Remove padding (for tables / full-bleed content). */
  readonly flush = input(false, { transform: booleanAttribute });
}

@Component({
  selector: 'ui-card-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mb-4 flex items-start justify-between gap-3' },
  template: `
    <div class="min-w-0">
      <h3 class="truncate text-sm font-semibold text-fg">{{ title() }}</h3>
      @if (subtitle()) {
        <p class="mt-0.5 truncate text-xs text-fg-muted">{{ subtitle() }}</p>
      }
    </div>
    <div class="flex shrink-0 items-center gap-2"><ng-content /></div>
  `,
})
export class UiCardHeader {
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
}
