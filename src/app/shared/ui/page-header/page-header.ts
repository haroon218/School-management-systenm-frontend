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
    '[class.hero]': "variant() === 'hero'",
  },
  template: `
    @if (variant() === 'hero') {
      <span class="hero-glow hero-glow-a" aria-hidden="true"></span>
      <span class="hero-glow hero-glow-b" aria-hidden="true"></span>
    }
    <div class="hero-text relative min-w-0">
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
      <h1
        class="truncate font-semibold tracking-tight text-fg"
        [class]="variant() === 'hero' ? 'text-2xl sm:text-3xl' : 'text-xl sm:text-2xl'"
      >
        {{ title() }}
      </h1>
      @if (description()) {
        <p class="mt-1 text-sm text-fg-muted">{{ description() }}</p>
      }
    </div>
    <div class="relative flex flex-wrap items-center gap-2"><ng-content /></div>
  `,
  styles: `
    /* Hero: a brand-ink welcome banner (dashboards). */
    :host(.hero) {
      position: relative;
      overflow: hidden;
      isolation: isolate;
      border-radius: var(--radius-xl);
      padding: 1.75rem 1.75rem;
      color: white;
      background:
        radial-gradient(120% 120% at 0% 0%, oklch(1 0 0 / 0.08), transparent 55%),
        linear-gradient(120deg, var(--nav-bg), var(--primary-700));
      box-shadow: 0 18px 40px -20px var(--nav-glow);
    }
    /* Text on the banner reads light; projected buttons keep their own colours. */
    :host(.hero) .hero-text {
      --fg: white;
      --fg-muted: oklch(0.88 0.03 var(--brand-h));
      --fg-subtle: oklch(0.8 0.05 var(--brand-h));
    }
    @media (min-width: 640px) {
      :host(.hero) {
        padding: 2rem 2.25rem;
      }
    }
    .hero-glow {
      position: absolute;
      z-index: -1;
      border-radius: 9999px;
      filter: blur(48px);
      pointer-events: none;
    }
    .hero-glow-a {
      right: -4rem;
      top: -5rem;
      width: 18rem;
      height: 18rem;
      background: oklch(0.72 0.17 var(--brand-h) / 0.55);
    }
    .hero-glow-b {
      right: 30%;
      bottom: -7rem;
      width: 14rem;
      height: 14rem;
      background: oklch(0.75 0.14 calc(var(--brand-h) + 50) / 0.35);
    }
  `,
})
export class UiPageHeader {
  readonly title = input.required<string>();
  readonly description = input<string>();
  readonly breadcrumbs = input<Breadcrumb[]>([]);
  /** Small line above the title (e.g. today's date). */
  readonly eyebrow = input<string>();
  /** `hero`: a brand-coloured banner for dashboards; `default` for every other page. */
  readonly variant = input<'default' | 'hero'>('default');
}
