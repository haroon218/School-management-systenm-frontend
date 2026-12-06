import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** A stable hue (0–359) for a name, so each child keeps their colour. */
export function nameHue(name: string): number {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

/** Up to two initials. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (
    (parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')
  ).toUpperCase();
}

/** A round avatar with initials on a colour picked from the name. */
@Component({
  selector: 'm-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'aria-hidden': 'true',
    '[style.--h]': 'hue()',
    '[style.width.px]': 'size()',
    '[style.height.px]': 'size()',
    '[style.font-size.px]': 'size() * 0.38',
  },
  template: `{{ letters() }}`,
  styles: `
    :host {
      flex: none;
      display: inline-grid;
      place-items: center;
      border-radius: 50%;
      font-weight: 750;
      letter-spacing: 0.02em;
      color: #fff;
      background: linear-gradient(
        140deg,
        oklch(0.72 0.15 var(--h)) 0%,
        oklch(0.52 0.17 calc(var(--h) + 30)) 100%
      );
      box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.18);
    }
  `,
})
export class Avatar {
  readonly name = input.required<string>();
  readonly size = input(40);
  protected readonly letters = computed(() => initials(this.name()));
  protected readonly hue = computed(() => nameHue(this.name()));
}

/** A circular progress ring (0–100) with content in the middle. */
@Component({
  selector: 'm-ring',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.width.px]': 'size()', '[style.height.px]': 'size()' },
  template: `
    <svg [attr.viewBox]="'0 0 ' + size() + ' ' + size()" aria-hidden="true">
      <circle
        class="track"
        [attr.cx]="c()"
        [attr.cy]="c()"
        [attr.r]="r()"
        [attr.stroke-width]="stroke()"
      />
      <circle
        class="value"
        [attr.cx]="c()"
        [attr.cy]="c()"
        [attr.r]="r()"
        [attr.stroke-width]="stroke()"
        [attr.stroke-dasharray]="len()"
        [attr.stroke-dashoffset]="offset()"
        [attr.transform]="'rotate(-90 ' + c() + ' ' + c() + ')'"
      />
    </svg>
    <div class="mid"><ng-content /></div>
  `,
  styles: `
    :host {
      position: relative;
      display: inline-block;
      flex: none;
    }
    svg {
      width: 100%;
      height: 100%;
      display: block;
    }
    circle {
      fill: none;
    }
    .track {
      stroke: var(--ring-track, var(--surface-3));
    }
    .value {
      stroke: var(--ring-color, var(--chip-fg, var(--primary-500)));
      stroke-linecap: round;
      transition: stroke-dashoffset 0.8s cubic-bezier(0.2, 0.8, 0.2, 1);
    }
    .mid {
      position: absolute;
      inset: 0;
      display: grid;
      place-items: center;
      text-align: center;
    }
  `,
})
export class Ring {
  readonly value = input<number | null>(0);
  readonly size = input(72);
  readonly stroke = input(8);
  protected readonly c = computed(() => this.size() / 2);
  protected readonly r = computed(() => (this.size() - this.stroke()) / 2);
  protected readonly len = computed(() => 2 * Math.PI * this.r());
  protected readonly offset = computed(() => {
    const v = Math.max(0, Math.min(100, this.value() ?? 0));
    return this.len() * (1 - v / 100);
  });
}
