import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  input,
} from '@angular/core';
import { UiIcon } from '../icon/icon';
import type { IconName } from '../icon/icons';
import { UiSkeleton } from '../skeleton/skeleton';

export type StatTone = 'primary' | 'success' | 'warning' | 'danger' | 'info';

const ICON_TONES: Record<StatTone, string> = {
  primary: 'bg-primary-50 text-primary-600 dark:bg-primary-900/40 dark:text-primary-300',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
};

const GLOW_TONES: Record<StatTone, string> = {
  primary: 'bg-primary-100 dark:bg-primary-900/50',
  success: 'bg-success-soft',
  warning: 'bg-warning-soft',
  danger: 'bg-danger-soft',
  info: 'bg-info-soft',
};

/**
 * KPI tile for dashboards.
 *   <ui-stat-card label="Students" value="1,248" icon="users" [delta]="4.2" deltaLabel="vs last month" />
 */
@Component({
  selector: 'ui-stat-card',
  imports: [UiIcon, UiSkeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'group relative isolate block overflow-hidden rounded-xl border border-border bg-surface p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md',
  },
  template: `
    <span
      class="pointer-events-none absolute -top-10 -right-10 -z-10 size-32 rounded-full opacity-70 blur-2xl transition-opacity group-hover:opacity-100 {{
        glowTone()
      }}"
      aria-hidden="true"
    ></span>
    <div class="flex items-start justify-between gap-3">
      <p class="text-xs font-medium tracking-wide text-fg-muted uppercase">{{ label() }}</p>
      @if (icon()) {
        <span
          class="flex size-10 items-center justify-center rounded-xl ring-1 ring-inset ring-current/10 {{
            iconTone()
          }}"
        >
          <ui-icon [name]="icon()!" [size]="18" />
        </span>
      }
    </div>
    @if (loading()) {
      <ui-skeleton class="mt-2 h-8 w-28" />
      <ui-skeleton class="mt-3 h-3 w-20" />
    } @else {
      <p
        class="mt-1 text-[1.75rem] leading-tight font-semibold tracking-tight text-fg tabular-nums"
      >
        {{ value() }}
      </p>
      @if (delta() !== undefined) {
        <p class="mt-2 flex items-center gap-1 text-xs">
          <span
            class="inline-flex items-center gap-0.5 font-medium"
            [class.text-success]="positive()"
            [class.text-danger]="!positive()"
          >
            <ui-icon [name]="delta()! >= 0 ? 'trending-up' : 'trending-down'" [size]="14" />
            {{ delta()! >= 0 ? '+' : '' }}{{ delta() }}%
          </span>
          <span class="text-fg-subtle">{{ deltaLabel() }}</span>
        </p>
      } @else if (hint()) {
        <p class="mt-2 text-xs text-fg-subtle">{{ hint() }}</p>
      }
    }
  `,
})
export class UiStatCard {
  readonly label = input.required<string>();
  readonly value = input<string | number>('—');
  readonly icon = input<IconName>();
  readonly tone = input<StatTone>('primary');
  readonly delta = input<number>();
  readonly deltaLabel = input('vs last period');
  readonly hint = input<string>();
  /** Set when a rising number is bad (e.g. absentees, overdue fees). */
  readonly invertDelta = input(false, { transform: booleanAttribute });
  readonly loading = input(false, { transform: booleanAttribute });

  protected readonly iconTone = computed(() => ICON_TONES[this.tone()]);
  protected readonly glowTone = computed(() => GLOW_TONES[this.tone()]);
  protected readonly positive = computed(() => {
    const up = (this.delta() ?? 0) >= 0;
    return this.invertDelta() ? !up : up;
  });
}
