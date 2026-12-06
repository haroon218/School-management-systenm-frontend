import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { UiButton } from '../../shared/ui/button/button';
import { UiIcon } from '../../shared/ui/icon/icon';
import { AuthService } from '../auth/auth.service';
import type { ItemResponse } from '../http/api.models';

/** A live platform announcement for this user (backend 5.9, D085). */
export interface PlatformNotice {
  id: string;
  title: string;
  body: string;
  tone: 'info' | 'warning' | 'critical';
  starts_at: string;
  ends_at: string | null;
  dismissible: boolean;
}

/** Demo: one heads-up from Campus OS. */
function demoNotices(now = new Date()): PlatformNotice[] {
  return [
    {
      id: 'ann-1',
      title: 'Scheduled maintenance on Sunday night',
      body: 'Campus OS will be unavailable on Sunday from 01:00 to 02:00 PKT. Attendance taken offline syncs afterwards.',
      tone: 'warning',
      starts_at: new Date(now.getTime() - 6 * 3_600_000).toISOString(),
      ends_at: new Date(now.getTime() + 60 * 3_600_000).toISOString(),
      dismissible: true,
    },
  ];
}

const TONE = {
  info: { box: 'border-info/30 bg-info-soft text-info', icon: 'megaphone' },
  warning: { box: 'border-warning/30 bg-warning-soft text-warning', icon: 'warning' },
  critical: { box: 'border-danger/30 bg-danger-soft text-danger', icon: 'circle-alert' },
} as const;

/**
 * Announcements from Campus OS above every page for school staff (5.9). Loaded lazily from the shell
 * (`@defer`), so it stays out of the initial bundle. Failures are silent: notices are never in the way.
 */
@Component({
  selector: 'app-platform-notices',
  imports: [UiButton, UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (imp(); as i) {
      <div
        class="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-primary-800 bg-primary-700 px-4 py-2 text-sm text-white sm:px-6 dark:bg-primary-900"
        role="status"
        data-testid="impersonation-banner"
      >
        <ui-icon name="shield" [size]="18" class="shrink-0" />
        <p class="min-w-0 flex-1">
          <span class="font-semibold">Support view</span>
          <span class="text-white/85">
            · {{ i.by }} is viewing {{ i.school }} as {{ i.as }}. Read-only.</span
          >
        </p>
        <span class="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold tabular-nums"
          >{{ i.left }} left</span
        >
        <button
          uiButton
          size="sm"
          variant="outline"
          class="border-white/40! bg-transparent! text-white! hover:bg-white/10!"
          (click)="end()"
        >
          End session
        </button>
      </div>
    }
    @for (n of notices(); track n.id) {
      <div
        class="flex items-start gap-3 border-b px-4 py-2.5 text-sm sm:px-6"
        [class]="tone[n.tone].box"
        [attr.role]="n.tone === 'critical' ? 'alert' : 'status'"
        [attr.data-testid]="'platform-notice-' + n.id"
      >
        <ui-icon [name]="tone[n.tone].icon" [size]="18" class="mt-0.5 shrink-0" />
        <p class="min-w-0 flex-1">
          <span class="font-semibold">{{ n.title }}</span>
          <span class="opacity-90"> · {{ n.body }}</span>
        </p>
        @if (n.dismissible && !imp()) {
          <button
            uiButton
            variant="ghost"
            size="icon"
            icon="x"
            class="-my-1 shrink-0"
            [attr.aria-label]="'Dismiss ' + n.title"
            (click)="dismiss(n)"
          ></button>
        }
      </div>
    }
  `,
})
export class PlatformNotices {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly base = `${environment.apiUrl}/platform-announcements`;
  protected readonly tone = TONE;
  protected readonly notices = signal<PlatformNotice[]>([]);
  private readonly now = signal(Date.now());

  /** The support session, if this is one (D086), with the time left. */
  protected readonly imp = computed(() => {
    const me = this.auth.me();
    const i = me?.impersonation;
    if (!i) return null;
    const ms = new Date(i.ends_at).getTime() - this.now();
    const mins = Math.max(0, Math.ceil(ms / 60_000));
    return {
      by: i.by,
      as: me!.full_name,
      school: me!.tenant?.name ?? 'the school',
      ms,
      left: mins >= 60 ? '1 h' : `${mins} min`,
    };
  });

  constructor() {
    const tick = setInterval(() => {
      this.now.set(Date.now());
      const i = this.imp();
      if (i && i.ms <= 0) void this.auth.logout(); // the time box is up
    }, 15_000);
    inject(DestroyRef).onDestroy(() => clearInterval(tick));

    // Reload when the user or school changes; families and the console get none.
    effect(() => {
      const me = this.auth.me();
      const staff = me?.tenant && (me.user_type === 'owner' || me.user_type === 'staff');
      void this.load(!!staff);
    });
  }

  private async load(staff: boolean): Promise<void> {
    if (!staff) return this.notices.set([]);
    if (this.auth.isDemo()) return this.notices.set(demoNotices());
    try {
      const res = await firstValueFrom(this.http.get<ItemResponse<PlatformNotice[]>>(this.base));
      this.notices.set(res.data);
    } catch {
      this.notices.set([]);
    }
  }

  protected end(): void {
    void this.auth.logout();
  }

  protected async dismiss(n: PlatformNotice): Promise<void> {
    this.notices.update((ns) => ns.filter((x) => x.id !== n.id));
    if (this.auth.isDemo()) return;
    try {
      await firstValueFrom(this.http.post(`${this.base}/${n.id}/dismiss`, {}));
    } catch {
      // Shown again on the next load; nothing to tell the user.
    }
  }
}
