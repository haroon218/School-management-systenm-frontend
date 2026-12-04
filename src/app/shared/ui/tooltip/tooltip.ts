import { Overlay, type OverlayRef } from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  ElementRef,
  type OnDestroy,
  inject,
  input,
  signal,
} from '@angular/core';

let nextId = 0;

@Component({
  selector: 'ui-tooltip-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'tooltip',
    '[id]': 'id()',
    class:
      'block max-w-64 rounded-md bg-fg px-2 py-1 text-xs font-medium text-surface shadow-md animate-fade-in',
  },
  template: `{{ text() }}`,
})
export class UiTooltipPanel {
  readonly text = signal('');
  readonly id = signal('');
}

/**
 * Hover/focus hint for icon buttons and truncated text. The text is also exposed via aria-describedby.
 *   <button uiButton size="icon" icon="trash" aria-label="Delete" uiTooltip="Delete student"></button>
 * Shows after 300 ms on hover, immediately on keyboard focus; Escape hides it.
 */
@Directive({
  selector: '[uiTooltip]',
  host: {
    '(mouseenter)': 'show(300)',
    '(mouseleave)': 'hide()',
    '(focusin)': 'show(0)',
    '(focusout)': 'hide()',
    '(keydown.escape)': 'hide()',
    '[attr.aria-describedby]': 'open() ? id : null',
  },
})
export class UiTooltip implements OnDestroy {
  readonly uiTooltip = input.required<string>();
  readonly tooltipPosition = input<'top' | 'bottom' | 'left' | 'right'>('top');
  protected readonly id = `ui-tooltip-${nextId++}`;
  protected readonly open = signal(false);
  private readonly overlay = inject(Overlay);
  private readonly el = inject(ElementRef<HTMLElement>);
  private ref?: OverlayRef;
  private timer?: ReturnType<typeof setTimeout>;

  protected show(delay: number) {
    clearTimeout(this.timer);
    if (!this.uiTooltip()) return;
    this.timer = setTimeout(() => this.attach(), delay);
  }

  protected hide() {
    clearTimeout(this.timer);
    this.ref?.detach();
    this.open.set(false);
  }

  private attach() {
    if (this.ref?.hasAttached()) return;
    const pos = this.tooltipPosition();
    const gap = 6;
    const positions = {
      top: {
        originX: 'center',
        originY: 'top',
        overlayX: 'center',
        overlayY: 'bottom',
        offsetY: -gap,
      },
      bottom: {
        originX: 'center',
        originY: 'bottom',
        overlayX: 'center',
        overlayY: 'top',
        offsetY: gap,
      },
      left: {
        originX: 'start',
        originY: 'center',
        overlayX: 'end',
        overlayY: 'center',
        offsetX: -gap,
      },
      right: {
        originX: 'end',
        originY: 'center',
        overlayX: 'start',
        overlayY: 'center',
        offsetX: gap,
      },
    } as const;
    const flip = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' } as const;
    this.ref ??= this.overlay.create({
      positionStrategy: this.overlay
        .position()
        .flexibleConnectedTo(this.el)
        .withPositions([positions[pos], positions[flip[pos]]]),
      scrollStrategy: this.overlay.scrollStrategies.close(),
    });
    const panel = this.ref.attach(new ComponentPortal(UiTooltipPanel)).instance;
    panel.text.set(this.uiTooltip());
    panel.id.set(this.id);
    this.open.set(true);
  }

  ngOnDestroy(): void {
    clearTimeout(this.timer);
    this.ref?.dispose();
  }
}
