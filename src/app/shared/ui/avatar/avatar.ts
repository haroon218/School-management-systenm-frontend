import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  numberAttribute,
  signal,
} from '@angular/core';

const PALETTE = [262, 200, 155, 25, 330, 70, 290, 180];

/** <ui-avatar name="Ayesha Khan" [src]="photoUrl" [size]="32" /> — image with initials fallback. */
@Component({
  selector: 'ui-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold select-none',
    '[style.width.px]': 'size()',
    '[style.height.px]': 'size()',
    '[style.font-size.px]': 'size() * 0.38',
    '[style.background]': 'showImage() ? null : bg()',
    '[style.color]': 'showImage() ? null : fg()',
  },
  template: `
    @if (showImage()) {
      <img
        [src]="src()"
        [alt]="name()"
        class="size-full object-cover"
        (error)="failed.set(true)"
        loading="lazy"
      />
    } @else {
      <span aria-hidden="true">{{ initials() }}</span>
      <span class="sr-only">{{ name() }}</span>
    }
  `,
})
export class UiAvatar {
  readonly name = input.required<string>();
  readonly src = input<string | null>();
  readonly size = input(32, { transform: numberAttribute });

  protected readonly failed = signal(false);
  protected readonly showImage = computed(() => !!this.src() && !this.failed());
  protected readonly initials = computed(() =>
    this.name()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join(''),
  );
  private readonly hue = computed(() => {
    // FNV-1a: well-distributed, so similar names still get different colours.
    let h = 0x811c9dc5;
    for (const c of this.name()) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
    return PALETTE[(h >>> 0) % PALETTE.length];
  });
  protected readonly bg = computed(() => `oklch(0.93 0.05 ${this.hue()})`);
  protected readonly fg = computed(() => `oklch(0.42 0.12 ${this.hue()})`);
}
