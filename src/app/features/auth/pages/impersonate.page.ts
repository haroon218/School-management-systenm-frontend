import { HttpClient, HttpContext } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import type { TokenResponse } from '../../../core/auth/auth.models';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import { AuthService } from '../../../core/auth/auth.service';
import { toProblem } from '../../../core/http/api.models';
import { UiButton, UiIcon, UiSkeleton } from '../../../shared/ui';
import { AuthAlert, AuthLayout } from '../auth-layout';

/**
 * /impersonate#code=… — the tab the platform console opens to view a school as one of its staff (5.10,
 * D086). The one-time code sits in the URL fragment (never sent to a server) and is wiped before use.
 * /impersonate/ended is where the session lands when it ends or runs out.
 */
@Component({
  selector: 'app-impersonate-page',
  imports: [AuthLayout, AuthAlert, UiButton, UiIcon, UiSkeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-auth-layout>
      <span
        class="flex size-12 items-center justify-center rounded-full bg-primary-50 text-primary-600 dark:bg-primary-900/30"
      >
        <ui-icon [name]="ended() ? 'circle-check' : 'shield'" [size]="24" />
      </span>
      @if (ended()) {
        <h1 class="mt-6 text-2xl font-semibold tracking-tight text-fg">Support view ended</h1>
        <p class="mt-1.5 text-sm text-fg-muted">
          The read-only session is over and its access is gone from this tab. You can close it.
        </p>
        <button uiButton variant="outline" size="lg" block class="mt-6" (click)="close()">
          Close this tab
        </button>
      } @else if (error()) {
        <h1 class="mt-6 text-2xl font-semibold tracking-tight text-fg">This link can't be used</h1>
        <app-auth-alert>{{ error() }}</app-auth-alert>
        <p class="mt-4 text-sm text-fg-muted">
          Links work once, for two minutes. Start again from the school's page in the console.
        </p>
        <button uiButton variant="outline" size="lg" block class="mt-6" (click)="close()">
          Close this tab
        </button>
      } @else {
        <h1 class="mt-6 text-2xl font-semibold tracking-tight text-fg">Opening the school…</h1>
        <p class="mt-1.5 text-sm text-fg-muted">Starting a read-only support session.</p>
        <ui-skeleton class="mt-8 h-10" />
      }
    </app-auth-layout>
  `,
})
export class ImpersonatePage implements OnInit {
  /** Route data: true on /impersonate/ended. */
  readonly ended = input(false);
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  protected readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    if (this.ended()) return;
    const code = new URLSearchParams(location.hash.slice(1)).get('code');
    history.replaceState(null, '', location.pathname); // the code is single-use: keep it out of history
    if (!code) {
      this.error.set('The link is incomplete.');
      return;
    }
    try {
      await this.redeem(code);
      await this.router.navigateByUrl('/');
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'This link has expired or was already used.');
    }
  }

  /** Trades the one-time code for a read-only support session (no refresh token). */
  private async redeem(code: string): Promise<void> {
    if (environment.demoMode && code.startsWith('demo-')) {
      const { DEMO_ME } = await import('../../../core/auth/demo-session');
      this.auth.loginDemo(DEMO_ME);
      const ends = new Date(Date.now() + (Number(code.split('-')[1]) || 30) * 60_000);
      this.auth.me.update(
        (m) => m && { ...m, impersonation: { by: 'Pat Platform', ends_at: ends.toISOString() } },
      );
      return;
    }
    const res = await firstValueFrom(
      this.http.post<{ data: TokenResponse }>(
        `${environment.apiUrl}/impersonation/redeem`,
        { code },
        { context: new HttpContext().set(SILENT_ERRORS, true) },
      ),
    );
    await this.auth.startSession(res.data);
  }

  protected close(): void {
    window.close();
  }
}
