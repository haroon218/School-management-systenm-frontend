import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  input,
  numberAttribute,
} from '@angular/core';
import { ICONS, type IconName } from './icons';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * <ui-icon name="users" [size]="18" /> — renders a Lucide icon as inline SVG.
 * Decorative by default (aria-hidden). Pass `label` to make it meaningful to screen readers.
 */
@Component({
  selector: 'ui-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '',
  host: {
    class: 'inline-flex shrink-0 items-center justify-center',
    '[attr.aria-hidden]': 'label() ? null : "true"',
    '[attr.role]': 'label() ? "img" : null',
    '[attr.aria-label]': 'label() || null',
  },
})
export class UiIcon {
  readonly name = input.required<IconName>();
  readonly size = input(18, { transform: numberAttribute });
  readonly strokeWidth = input(1.75, { transform: numberAttribute });
  readonly label = input<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    effect(() => {
      const svg = document.createElementNS(SVG_NS, 'svg');
      const size = String(this.size());
      for (const [k, v] of Object.entries({
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': String(this.strokeWidth()),
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      })) {
        svg.setAttribute(k, v);
      }
      for (const [tag, attrs] of ICONS[this.name()]) {
        const el = document.createElementNS(SVG_NS, tag);
        for (const [k, v] of Object.entries(attrs)) {
          if (v !== undefined) el.setAttribute(k, String(v));
        }
        svg.appendChild(el);
      }
      this.host.nativeElement.replaceChildren(svg);
    });
  }
}
