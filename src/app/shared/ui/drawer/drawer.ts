import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import type { ComponentType } from '@angular/cdk/portal';
import { ChangeDetectionStrategy, Component, Injectable, inject, input } from '@angular/core';
import { UiButton } from '../button/button';

/**
 * Side panel for create/edit forms and detail previews that keep the list visible behind them.
 * Open with `DrawerService.open(MyFormComponent, data)`; the component's template uses the shell:
 *   <ui-drawer-shell title="Edit fee head" description="…">
 *     …form…
 *     <div drawer-footer> <button uiButton variant="ghost" (click)="ref.close()">Cancel</button> … </div>
 *   </ui-drawer-shell>
 * Focus is trapped and restored; Escape or the backdrop closes it (CDK Dialog).
 */
@Component({
  selector: 'ui-drawer-shell',
  imports: [UiButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'flex h-dvh w-[min(100vw,var(--drawer-w,28rem))] flex-col border-l border-border bg-surface shadow-xl animate-slide-in-right',
  },
  template: `
    <header class="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
      <div class="min-w-0">
        <h2 class="truncate text-base font-semibold text-fg">{{ title() }}</h2>
        @if (description()) {
          <p class="mt-0.5 text-sm text-fg-muted">{{ description() }}</p>
        }
      </div>
      <button
        uiButton
        variant="ghost"
        size="icon"
        icon="x"
        aria-label="Close"
        (click)="ref.close()"
      ></button>
    </header>
    <div class="flex-1 overflow-y-auto px-5 py-4"><ng-content /></div>
    <footer class="flex justify-end gap-2 border-t border-border px-5 py-3 empty:hidden">
      <ng-content select="[drawer-footer]" />
    </footer>
  `,
})
export class UiDrawerShell {
  readonly title = input.required<string>();
  readonly description = input<string>();
  protected readonly ref = inject(DialogRef);
}

@Injectable({ providedIn: 'root' })
export class DrawerService {
  private readonly dialog = inject(Dialog);
  private readonly overlay = inject(Overlay);

  /** Opens `component` as a right-hand drawer. `width` is a CSS length (default 28rem). */
  open<R, D = unknown, C = unknown>(component: ComponentType<C>, data?: D, width = '28rem') {
    return this.dialog.open<R, D, C>(component, {
      data,
      positionStrategy: this.overlay.position().global().right('0').top('0'),
      height: '100dvh',
      panelClass: 'ui-drawer-panel',
      backdropClass: ['bg-overlay', 'backdrop-blur-[2px]'],
      autoFocus: 'first-tabbable',
      restoreFocus: true,
      providers: [],
      ...(width ? { width: `min(100vw, ${width})` } : {}),
    });
  }
}
