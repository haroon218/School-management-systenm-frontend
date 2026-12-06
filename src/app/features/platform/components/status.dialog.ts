import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { UiBadge, UiButton, UiDialogShell, UiFormField, UiIcon } from '../../../shared/ui';
import type { IconName } from '../../../shared/ui';
import { PlatformApi, errorText } from '../data-access/platform.api';
import {
  MOVE_LABEL,
  STATUS_META,
  needsReason,
  type PlatformTenantDetail,
  type TenantStatus,
} from '../data-access/platform.models';

export interface StatusDialogData {
  tenant: PlatformTenantDetail;
  /** Pre-selected move (from a button on the page). */
  to?: TenantStatus;
}

const MOVE_COPY: Record<TenantStatus, { icon: IconName; text: string }> = {
  trial: { icon: 'clock', text: 'Back on a free trial.' },
  active: { icon: 'circle-check', text: 'Paying and in good standing. Full access.' },
  past_due: {
    icon: 'wallet',
    text: 'A payment is overdue. Access continues while billing follows up.',
  },
  suspended: { icon: 'lock', text: 'Pause access for everyone at the school. Data is kept.' },
  cancelled: { icon: 'x', text: 'The school has left. Data is kept until it is purged.' },
  purged: { icon: 'trash', text: 'Delete the school’s data.' },
};

/** Move a school through its lifecycle. Closes with the updated school, or undefined. */
@Component({
  selector: 'app-status-dialog',
  imports: [UiBadge, UiButton, UiDialogShell, UiFormField, UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: '--dialog-w: 34rem' },
  template: `
    <ui-dialog-shell
      title="Change status"
      [description]="data.tenant.name + ' is ' + meta[data.tenant.status].label.toLowerCase() + '.'"
    >
      <fieldset>
        <legend class="mb-2 text-sm font-medium text-fg">Move to</legend>
        <div class="flex flex-col gap-2" role="radiogroup">
          @for (s of data.tenant.next_statuses; track s) {
            <label
              class="flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-primary-500/30"
              [class]="
                to() === s
                  ? s === 'suspended' || s === 'cancelled'
                    ? 'border-danger bg-danger-soft'
                    : 'border-primary-500 bg-primary-50 dark:bg-primary-900/30'
                  : 'border-border hover:bg-surface-2'
              "
            >
              <input
                type="radio"
                name="to"
                class="sr-only"
                [value]="s"
                [checked]="to() === s"
                (change)="to.set(s)"
              />
              <span
                class="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-surface-2 text-fg-muted"
              >
                <ui-icon [name]="copy[s].icon" [size]="16" />
              </span>
              <span class="min-w-0 flex-1">
                <span class="flex items-center gap-2 text-sm font-medium text-fg">
                  {{ moves[s] }} <ui-badge [tone]="meta[s].tone">{{ meta[s].label }}</ui-badge>
                </span>
                <span class="mt-0.5 block text-xs text-fg-muted">{{ copy[s].text }}</span>
              </span>
            </label>
          }
        </div>
      </fieldset>

      <ui-form-field
        class="mt-4 block"
        label="Reason"
        for="status-reason"
        [hint]="
          reasonRequired()
            ? 'Required. Kept in the school’s history and audit log.'
            : 'Optional. Kept in the school’s history.'
        "
      >
        <textarea
          id="status-reason"
          rows="3"
          maxlength="500"
          class="w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm text-fg shadow-xs placeholder:text-fg-subtle focus:border-primary-500 focus:ring-3 focus:ring-primary-500/20 focus:outline-none"
          placeholder="e.g. Card declined twice; billing contacted the bursar"
          [value]="reason()"
          (input)="reason.set($any($event.target).value)"
        ></textarea>
      </ui-form-field>

      @if (error()) {
        <p class="mt-3 flex items-center gap-2 text-sm text-danger" role="alert">
          <ui-icon name="circle-alert" [size]="16" /> {{ error() }}
        </p>
      }

      <div dialog-footer>
        <button uiButton variant="ghost" (click)="ref.close()">Cancel</button>
        <button
          uiButton
          [variant]="to() === 'suspended' || to() === 'cancelled' ? 'danger' : 'primary'"
          [disabled]="!to() || (reasonRequired() && !reason().trim())"
          [loading]="saving()"
          (click)="save()"
        >
          {{ to() ? moves[to()!] : 'Choose a status' }}
        </button>
      </div>
    </ui-dialog-shell>
  `,
})
export class StatusDialog {
  protected readonly data = inject<StatusDialogData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<PlatformTenantDetail>>(DialogRef);
  private readonly api = inject(PlatformApi);
  protected readonly meta = STATUS_META;
  protected readonly moves = MOVE_LABEL;
  protected readonly copy = MOVE_COPY;

  protected readonly to = signal<TenantStatus | null>(
    this.data.to ?? this.data.tenant.next_statuses[0] ?? null,
  );
  protected readonly reason = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly reasonRequired = computed(() => !!this.to() && needsReason(this.to()!));

  protected async save(): Promise<void> {
    const to = this.to();
    if (!to) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      this.ref.close(await this.api.changeStatus(this.data.tenant.id, to, this.reason().trim()));
    } catch (e) {
      this.error.set(errorText(e, 'Could not change the status'));
    } finally {
      this.saving.set(false);
    }
  }
}
