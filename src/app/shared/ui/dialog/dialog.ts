import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import type { ComponentType } from '@angular/cdk/portal';
import { ChangeDetectionStrategy, Component, Injectable, inject, input } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { UiButton, type ButtonVariant } from '../button/button';
import { UiIcon } from '../icon/icon';

/**
 * Dialog shell used inside any dialog component's template:
 *   <ui-dialog-shell title="Add fee head" description="…">
 *     …form…
 *     <div dialog-footer> <button uiButton variant="ghost" (click)="ref.close()">Cancel</button> … </div>
 *   </ui-dialog-shell>
 */
@Component({
  selector: 'ui-dialog-shell',
  imports: [UiButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'flex max-h-[90dvh] w-[min(100vw-2rem,var(--dialog-w,32rem))] flex-col rounded-xl border border-border bg-surface shadow-lg',
  },
  template: `
    <header class="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
      <div>
        <h2 class="text-base font-semibold text-fg">{{ title() }}</h2>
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
      <ng-content select="[dialog-footer]" />
    </footer>
  `,
})
export class UiDialogShell {
  readonly title = input.required<string>();
  readonly description = input<string>();
  protected readonly ref = inject(DialogRef);
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  tone?: 'primary' | 'danger';
}

@Component({
  selector: 'ui-confirm-dialog',
  imports: [UiButton, UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'block w-[min(100vw-2rem,26rem)] rounded-xl border border-border bg-surface p-5 shadow-lg',
  },
  template: `
    <div class="flex gap-4">
      <span
        class="flex size-10 shrink-0 items-center justify-center rounded-full"
        [class]="
          data.tone === 'danger' ? 'bg-danger-soft text-danger' : 'bg-primary-50 text-primary-600'
        "
      >
        <ui-icon [name]="data.tone === 'danger' ? 'warning' : 'info'" [size]="20" />
      </span>
      <div>
        <h2 class="text-base font-semibold text-fg">{{ data.title }}</h2>
        <p class="mt-1 text-sm text-fg-muted">{{ data.message }}</p>
      </div>
    </div>
    <div class="mt-5 flex justify-end gap-2">
      <button uiButton variant="outline" (click)="ref.close(false)">
        {{ data.cancelText ?? 'Cancel' }}
      </button>
      <button uiButton [variant]="variant" (click)="ref.close(true)" cdkFocusInitial>
        {{ data.confirmText ?? 'Confirm' }}
      </button>
    </div>
  `,
})
export class UiConfirmDialog {
  protected readonly data = inject<ConfirmOptions>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly variant: ButtonVariant = this.data.tone === 'danger' ? 'danger' : 'primary';
}

/** App-wide dialog helper. `await dialogs.confirm({...})` resolves true/false. */
@Injectable({ providedIn: 'root' })
export class DialogService {
  private readonly dialog = inject(Dialog);

  open<R, D = unknown, C = unknown>(component: ComponentType<C>, data?: D) {
    return this.dialog.open<R, D, C>(component, {
      data,
      backdropClass: ['bg-overlay', 'backdrop-blur-[2px]'],
      autoFocus: 'first-tabbable',
      restoreFocus: true,
    });
  }

  async confirm(options: ConfirmOptions): Promise<boolean> {
    const ref = this.open<boolean, ConfirmOptions, UiConfirmDialog>(UiConfirmDialog, options);
    return (await firstValueFrom(ref.closed)) === true;
  }
}
