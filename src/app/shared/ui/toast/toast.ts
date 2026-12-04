import { ChangeDetectionStrategy, Component, Injectable, inject, signal } from '@angular/core';
import { UiIcon } from '../icon/icon';
import type { IconName } from '../icon/icons';

export type ToastKind = 'success' | 'error' | 'info' | 'warning';

export interface Toast {
  id: number;
  kind: ToastKind;
  title: string;
  message?: string;
}

/** Fire-and-forget notifications. `toast.success('Invoice issued')`. Rendered once by <ui-toaster> in the shell. */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private seq = 0;
  readonly toasts = signal<Toast[]>([]);

  success(title: string, message?: string) {
    this.show('success', title, message);
  }
  error(title: string, message?: string) {
    this.show('error', title, message, 7000);
  }
  info(title: string, message?: string) {
    this.show('info', title, message);
  }
  warning(title: string, message?: string) {
    this.show('warning', title, message);
  }

  dismiss(id: number) {
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }

  private show(kind: ToastKind, title: string, message?: string, ttl = 4000) {
    const id = ++this.seq;
    this.toasts.update((list) => [...list.slice(-4), { id, kind, title, message }]);
    setTimeout(() => this.dismiss(id), ttl);
  }
}

const META: Record<ToastKind, { icon: IconName; cls: string }> = {
  success: { icon: 'circle-check', cls: 'text-success' },
  error: { icon: 'circle-alert', cls: 'text-danger' },
  info: { icon: 'info', cls: 'text-info' },
  warning: { icon: 'warning', cls: 'text-warning' },
};

@Component({
  selector: 'ui-toaster',
  imports: [UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'pointer-events-none fixed inset-x-4 bottom-4 z-[1100] flex flex-col items-end gap-2 sm:inset-x-auto sm:right-4',
    'aria-live': 'polite',
  },
  template: `
    @for (t of svc.toasts(); track t.id) {
      <div
        class="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-lg border border-border bg-surface p-3.5 shadow-lg"
        style="animation: toast-in 220ms cubic-bezier(0.22, 1, 0.36, 1)"
        [attr.role]="t.kind === 'error' ? 'alert' : 'status'"
      >
        <ui-icon [name]="meta[t.kind].icon" [class]="meta[t.kind].cls" [size]="18" />
        <div class="min-w-0 flex-1">
          <p class="text-sm font-medium text-fg">{{ t.title }}</p>
          @if (t.message) {
            <p class="mt-0.5 text-xs text-fg-muted">{{ t.message }}</p>
          }
        </div>
        <button
          type="button"
          class="text-fg-subtle hover:text-fg"
          aria-label="Dismiss"
          (click)="svc.dismiss(t.id)"
        >
          <ui-icon name="x" [size]="16" />
        </button>
      </div>
    }
  `,
  styles: `
    @keyframes toast-in {
      from {
        opacity: 0;
        transform: translateY(8px) scale(0.98);
      }
    }
  `,
})
export class UiToaster {
  protected readonly svc = inject(ToastService);
  protected readonly meta = META;
}
