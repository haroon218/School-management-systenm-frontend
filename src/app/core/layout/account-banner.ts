import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { UiButton } from '../../shared/ui/button/button';
import { UiIcon } from '../../shared/ui/icon/icon';
import { storage } from '../../shared/utils/storage';
import { AuthService } from '../auth/auth.service';
import { accountNotice } from './account-notice';

/** The school account's trial / past-due notice above every page (D081). Dismissible per situation. */
@Component({
  selector: 'app-account-banner',
  imports: [UiButton, UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (guardian()) {
      <div
        class="flex flex-wrap items-center gap-3 border-b border-info/30 bg-info-soft px-4 py-2.5 text-sm text-info sm:px-6"
        role="status"
      >
        <ui-icon name="phone" [size]="18" class="shrink-0" />
        <p class="min-w-0 flex-1">
          <span class="font-semibold">Attendance, fees and results are in the parent app.</span>
          <span class="opacity-90"> Sign in there with the same email and password.</span>
        </p>
        <a uiButton size="sm" href="/parent/">Open parent app</a>
      </div>
    }
    @if (visible(); as n) {
      <div
        class="flex items-start gap-3 border-b px-4 py-2.5 text-sm sm:items-center sm:px-6"
        [class]="
          n.tone === 'danger'
            ? 'border-danger/30 bg-danger-soft text-danger'
            : n.tone === 'warning'
              ? 'border-warning/30 bg-warning-soft text-warning'
              : 'border-info/30 bg-info-soft text-info'
        "
        role="status"
        data-testid="account-banner"
      >
        <ui-icon
          [name]="n.tone === 'danger' ? 'lock' : n.tone === 'warning' ? 'wallet' : 'sparkles'"
          [size]="18"
          class="mt-0.5 shrink-0 sm:mt-0"
        />
        <p class="min-w-0 flex-1">
          <span class="font-semibold">{{ n.title }}.</span>
          <span class="opacity-90"> {{ n.text }}</span>
        </p>
        @if (n.dismissible) {
          <button
            uiButton
            variant="ghost"
            size="icon"
            icon="x"
            class="-my-1 shrink-0"
            aria-label="Dismiss"
            (click)="dismiss(n.key)"
          ></button>
        }
      </div>
    }
  `,
})
export class AccountBanner {
  private readonly auth = inject(AuthService);
  private readonly dismissed = signal(storage.get('account-notice'));

  /** Parents get the full family experience (attendance, fees, results) in the parent app served at /parent/. */
  protected readonly guardian = computed(() => this.auth.me()?.user_type === 'guardian');

  protected readonly visible = computed(() => {
    const me = this.auth.me();
    const n = accountNotice(me?.tenant ?? null, me?.user_type);
    return n && this.dismissed() !== `${me?.tenant?.id}:${n.key}` ? n : null;
  });

  protected dismiss(key: string): void {
    const id = `${this.auth.me()?.tenant?.id}:${key}`;
    storage.set('account-notice', id);
    this.dismissed.set(id);
  }
}
