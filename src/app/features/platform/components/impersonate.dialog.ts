import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { UiButton, UiDialogShell, UiFormField, UiIcon, UiSkeleton } from '../../../shared/ui';
import { PlatformApi, errorText } from '../data-access/platform.api';
import type {
  ImpersonateCode,
  PlatformTenantDetail,
  SchoolMember,
} from '../data-access/platform.models';

export interface ImpersonateDialogData {
  tenant: PlatformTenantDetail;
}

const LENGTHS = [15, 30, 60];

/**
 * "View as" (5.10, D086): pick a staff member, say why, choose how long; then open the school in a new
 * tab with a one-time link. Closes with true when a session was started (so the page reloads its history).
 */
@Component({
  selector: 'app-impersonate-dialog',
  imports: [UiButton, UiDialogShell, UiFormField, UiIcon, UiSkeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: '--dialog-w: 34rem' },
  template: `
    <ui-dialog-shell
      [title]="ready() ? 'Ready to open' : 'View ' + data.tenant.name + ' as…'"
      [description]="
        ready()
          ? 'Opens in a new tab. Your console stays signed in here.'
          : 'A read-only support session. Recorded in the school’s audit log.'
      "
    >
      @if (ready(); as r) {
        <div
          class="flex flex-col items-center gap-4 py-2 text-center"
          data-testid="impersonate-ready"
        >
          <span
            class="flex size-14 items-center justify-center rounded-full bg-primary-50 text-primary-600 dark:bg-primary-900/30"
          >
            <ui-icon name="shield" [size]="26" />
          </span>
          <div>
            <p class="text-base font-semibold text-fg">{{ r.user_name }}</p>
            <p class="text-sm text-fg-muted">
              {{ data.tenant.name }} · read-only for {{ r.minutes }} minutes
            </p>
          </div>
          @if (secondsLeft() > 0) {
            <a
              uiButton
              size="lg"
              icon="eye"
              [href]="'/impersonate#code=' + r.code"
              target="_blank"
              rel="noopener"
              (click)="opened()"
            >
              Open school view
            </a>
            <p class="text-xs text-fg-subtle tabular-nums">
              The link works once, for {{ clock() }} more.
            </p>
          } @else {
            <p class="text-sm text-danger" role="alert">
              The link expired. Close this and start again.
            </p>
          }
        </div>
      } @else {
        <fieldset>
          <legend class="mb-2 text-sm font-medium text-fg">Person</legend>
          @if (members() === null) {
            <div class="flex flex-col gap-2">
              @for (i of [1, 2, 3]; track i) {
                <ui-skeleton class="h-14 rounded-lg" />
              }
            </div>
          } @else {
            <div class="flex max-h-64 flex-col gap-2 overflow-y-auto pr-1" role="radiogroup">
              @for (m of members(); track m.membership_id) {
                <label
                  class="flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-primary-500/30"
                  [class]="
                    pick() === m.membership_id
                      ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/30'
                      : 'border-border hover:bg-surface-2'
                  "
                >
                  <input
                    type="radio"
                    name="member"
                    class="sr-only"
                    [checked]="pick() === m.membership_id"
                    (change)="pick.set(m.membership_id)"
                  />
                  <span
                    class="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-3 text-xs font-semibold text-fg-muted"
                    aria-hidden="true"
                    >{{ initials(m.name) }}</span
                  >
                  <span class="min-w-0 flex-1">
                    <span class="block truncate text-sm font-medium text-fg">{{ m.name }}</span>
                    <span class="block truncate text-xs text-fg-muted">{{
                      m.email ?? 'No email'
                    }}</span>
                  </span>
                  <span
                    class="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                    [class]="
                      m.user_type === 'owner'
                        ? 'bg-primary-600/10 text-primary-600'
                        : 'bg-surface-3 text-fg-muted'
                    "
                    >{{ m.user_type === 'owner' ? 'Owner' : 'Staff' }}</span
                  >
                </label>
              }
            </div>
          }
        </fieldset>

        <ui-form-field
          class="mt-4 block"
          label="Reason"
          for="imp-reason"
          required
          hint="Kept with the session and in the school’s audit log."
        >
          <textarea
            id="imp-reason"
            rows="2"
            maxlength="500"
            class="w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm text-fg shadow-xs placeholder:text-fg-subtle focus:border-primary-500 focus:ring-3 focus:ring-primary-500/20 focus:outline-none"
            placeholder="e.g. Ticket 4411: fee report totals differ from the ledger"
            [value]="reason()"
            (input)="reason.set($any($event.target).value)"
          ></textarea>
        </ui-form-field>

        <fieldset class="mt-4">
          <legend class="mb-2 text-sm font-medium text-fg">Length</legend>
          <div
            class="inline-flex rounded-lg border border-border bg-surface-2 p-0.5"
            role="radiogroup"
          >
            @for (l of lengths; track l) {
              <button
                type="button"
                role="radio"
                [attr.aria-checked]="minutes() === l"
                class="rounded-md px-3 py-1.5 text-sm font-medium transition-colors"
                [class]="
                  minutes() === l ? 'bg-surface text-fg shadow-xs' : 'text-fg-muted hover:text-fg'
                "
                (click)="minutes.set(l)"
              >
                {{ l === 60 ? '1 hour' : l + ' min' }}
              </button>
            }
          </div>
        </fieldset>

        <div
          class="mt-4 flex items-start gap-2.5 rounded-lg bg-surface-2 p-3 text-xs text-fg-muted"
        >
          <ui-icon name="lock" [size]="14" class="mt-0.5 shrink-0" />
          <p>
            You’ll see exactly what they see. Nothing can be changed, and the session ends on its
            own when the time is up.
          </p>
        </div>
      }

      @if (error()) {
        <p class="mt-3 flex items-center gap-2 text-sm text-danger" role="alert">
          <ui-icon name="circle-alert" [size]="16" /> {{ error() }}
        </p>
      }

      <div dialog-footer>
        @if (ready()) {
          <button uiButton variant="ghost" (click)="ref.close(true)">Done</button>
        } @else {
          <button uiButton variant="ghost" (click)="ref.close()">Cancel</button>
          <button
            uiButton
            [disabled]="!pick() || !reason().trim()"
            [loading]="saving()"
            (click)="start()"
          >
            Create link
          </button>
        }
      </div>
    </ui-dialog-shell>
  `,
})
export class ImpersonateDialog {
  protected readonly data = inject<ImpersonateDialogData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly api = inject(PlatformApi);
  protected readonly lengths = LENGTHS;

  protected readonly members = signal<SchoolMember[] | null>(null);
  protected readonly pick = signal<string | null>(null);
  protected readonly reason = signal('');
  protected readonly minutes = signal(30);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly ready = signal<ImpersonateCode | null>(null);
  private readonly now = signal(Date.now());

  protected readonly secondsLeft = computed(() => {
    const r = this.ready();
    return r
      ? Math.max(0, Math.round((new Date(r.code_expires_at).getTime() - this.now()) / 1000))
      : 0;
  });
  protected readonly clock = computed(() => {
    const s = this.secondsLeft();
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  });

  constructor() {
    const tick = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(tick));
    this.api
      .members(this.data.tenant.id)
      .then((ms) => {
        this.members.set(ms);
        this.pick.set(
          ms.find((m) => m.user_type === 'owner')?.membership_id ?? ms[0]?.membership_id ?? null,
        );
      })
      .catch((e) => {
        this.members.set([]);
        this.error.set(errorText(e, 'Could not load the school’s staff'));
      });
  }

  protected async start(): Promise<void> {
    this.saving.set(true);
    this.error.set(null);
    try {
      this.ready.set(
        await this.api.impersonate(this.data.tenant.id, {
          membership_id: this.pick(),
          reason: this.reason().trim(),
          minutes: this.minutes(),
        }),
      );
    } catch (e) {
      this.error.set(errorText(e, 'Could not start the session'));
    } finally {
      this.saving.set(false);
    }
  }

  /** The link is single-use: close once it's opened. */
  protected opened(): void {
    setTimeout(() => this.ref.close(true));
  }

  protected initials(name: string): string {
    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0] ?? '')
      .join('')
      .toUpperCase();
  }
}
