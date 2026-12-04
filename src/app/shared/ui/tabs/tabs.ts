import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

export interface TabItem {
  id: string;
  label: string;
  count?: number;
}

/**
 * Underline tabs with roving keyboard support (←/→). Content switching is done by the parent with @switch.
 *   <ui-tabs [tabs]="tabs" [(active)]="tab" />
 */
@Component({
  selector: 'ui-tabs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block border-b border-border' },
  template: `
    <div role="tablist" class="-mb-px flex gap-1 overflow-x-auto" (keydown)="onKey($event)">
      @for (t of tabs(); track t.id) {
        <button
          type="button"
          role="tab"
          [id]="'tab-' + t.id"
          [attr.aria-selected]="active() === t.id"
          [attr.tabindex]="active() === t.id ? 0 : -1"
          (click)="active.set(t.id)"
          [class]="tabClass(t.id)"
        >
          {{ t.label }}
          @if (t.count !== undefined) {
            <span class="rounded-full bg-surface-3 px-1.5 text-xs text-fg-muted tabular-nums">{{
              t.count
            }}</span>
          }
        </button>
      }
    </div>
  `,
})
export class UiTabs {
  readonly tabs = input.required<TabItem[]>();
  readonly active = model.required<string>();

  protected tabClass(id: string): string {
    const base =
      'inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ';
    return (
      base +
      (this.active() === id
        ? 'border-primary-600 text-primary-700 dark:text-primary-300'
        : 'border-transparent text-fg-muted hover:text-fg')
    );
  }

  protected onKey(e: KeyboardEvent): void {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const list = this.tabs();
    const i = list.findIndex((t) => t.id === this.active());
    const next = list[(i + (e.key === 'ArrowRight' ? 1 : -1) + list.length) % list.length];
    this.active.set(next.id);
    (document.getElementById('tab-' + next.id) as HTMLElement | null)?.focus();
  }
}
