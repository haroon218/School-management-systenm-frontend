import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  input,
} from '@angular/core';
import { UiIcon } from '../icon/icon';
import type { IconName } from '../icon/icons';
import { UiSpinner } from '../spinner/spinner';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'link';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

const BASE =
  'relative inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium select-none ' +
  'transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out-soft ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ' +
  'disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 active:scale-[0.98]';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-primary-600 text-white shadow-xs hover:bg-primary-700',
  secondary:
    'bg-primary-50 text-primary-700 hover:bg-primary-100 dark:bg-primary-900/40 dark:text-primary-200',
  outline: 'border border-border-strong bg-surface text-fg shadow-xs hover:bg-surface-2',
  ghost: 'text-fg-muted hover:bg-surface-2 hover:text-fg',
  danger: 'bg-danger text-white shadow-xs hover:brightness-95',
  link: 'text-primary-600 underline-offset-4 hover:underline px-0! h-auto!',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs rounded-md',
  md: 'h-9 px-4 text-sm rounded-md',
  lg: 'h-11 px-5 text-sm rounded-lg',
  icon: 'h-9 w-9 rounded-md',
};

/**
 * Attribute component so native semantics stay intact:
 *   <button uiButton variant="primary" icon="plus" (click)="...">Add student</button>
 *   <a uiButton variant="outline" routerLink="/students">View all</a>
 */
@Component({
  selector: 'button[uiButton], a[uiButton]',
  imports: [UiIcon, UiSpinner],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': 'classes()',
    '[attr.aria-busy]': 'loading() || null',
    '[attr.disabled]': 'disabled() || loading() ? "" : null',
    '[attr.aria-disabled]': 'disabled() || loading() || null',
    '[attr.tabindex]': 'disabled() ? -1 : null',
  },
  template: `
    @if (loading()) {
      <ui-spinner [size]="14" />
    } @else if (icon()) {
      <ui-icon [name]="icon()!" [size]="iconSize()" />
    }
    <ng-content />
    @if (iconRight()) {
      <ui-icon [name]="iconRight()!" [size]="iconSize()" />
    }
  `,
})
export class UiButton {
  readonly variant = input<ButtonVariant>('primary');
  readonly size = input<ButtonSize>('md');
  readonly icon = input<IconName>();
  readonly iconRight = input<IconName>();
  readonly loading = input(false, { transform: booleanAttribute });
  /** Use this instead of the native attribute so loading + disabled compose correctly. */
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly block = input(false, { transform: booleanAttribute });

  protected readonly iconSize = computed(() => (this.size() === 'sm' ? 14 : 16));
  protected readonly classes = computed(() =>
    [BASE, VARIANTS[this.variant()], SIZES[this.size()], this.block() ? 'w-full' : ''].join(' '),
  );
}
