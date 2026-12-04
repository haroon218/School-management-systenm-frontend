import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  input,
} from '@angular/core';

export type BadgeTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';

const TONES: Record<BadgeTone, string> = {
  neutral: 'bg-surface-3 text-fg-muted',
  primary: 'bg-primary-50 text-primary-700 dark:bg-primary-900/50 dark:text-primary-200',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
};

/** <ui-badge tone="success" dot>Paid</ui-badge> — status pill. Map domain statuses with `statusTone()`. */
@Component({
  selector: 'ui-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': 'classes()' },
  template: `
    @if (dot()) {
      <span class="size-1.5 rounded-full bg-current" aria-hidden="true"></span>
    }
    <ng-content />
  `,
})
export class UiBadge {
  readonly tone = input<BadgeTone>('neutral');
  readonly dot = input(false, { transform: booleanAttribute });
  protected readonly classes = computed(
    () =>
      'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ' +
      TONES[this.tone()],
  );
}

/** Central mapping of backend status codes → badge tones (keeps colours consistent app-wide). */
export function statusTone(status: string): BadgeTone {
  switch (status) {
    case 'active':
    case 'paid':
    case 'present':
    case 'approved':
    case 'published':
    case 'pass':
      return 'success';
    case 'partially_paid':
    case 'pending':
    case 'late':
    case 'draft':
    case 'trial':
      return 'warning';
    case 'overdue':
    case 'absent':
    case 'rejected':
    case 'fail':
    case 'suspended':
    case 'void':
      return 'danger';
    case 'leave':
    case 'scheduled':
      return 'info';
    default:
      return 'neutral';
  }
}
