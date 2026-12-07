import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SILENT_ERRORS } from '../http/error.interceptor';
import { ThemeService } from '../theme/theme.service';
import type { LoginRequest, Me, TokenResponse } from './auth.models';
import { TenantContext } from './tenant-context';

/**
 * Session state.
 * - The access token is kept IN MEMORY only (never localStorage) → XSS can't persist it.
 * - The refresh token is an HttpOnly cookie set by the API (`withCredentials`), used to restore sessions on reload.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly ctx = inject(TenantContext);
  private readonly theme = inject(ThemeService);
  private readonly api = environment.apiUrl;

  private accessToken: string | null = null;
  private refreshInFlight: Promise<boolean> | null = null;

  readonly me = signal<Me | null>(null);
  readonly isAuthenticated = computed(() => this.me() !== null);
  readonly isDemo = signal(false);
  /** A read-only support session (D086): no refresh, and signing out only ends it. */
  readonly impersonating = computed(() => !!this.me()?.impersonation);
  private readonly permissionSet = computed(() => new Set(this.me()?.permissions ?? []));

  get token(): string | null {
    return this.accessToken;
  }

  can(permission: string): boolean {
    return this.permissionSet().has(permission);
  }

  canAny(permissions: readonly string[]): boolean {
    return permissions.length === 0 || permissions.some((p) => this.permissionSet().has(p));
  }

  async login(req: LoginRequest): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<{ data: TokenResponse }>(`${this.api}/auth/login`, req, {
        withCredentials: true,
        context: new HttpContext().set(SILENT_ERRORS, true), // the login page shows errors inline
      }),
    );
    await this.startSession(res.data);
  }

  /** Adopts tokens issued by another endpoint (e.g. sign-up auto-login) and loads `/me`. */
  async startSession(tokens: TokenResponse): Promise<void> {
    this.isDemo.set(false);
    this.accessToken = tokens.access_token;
    await this.loadMe();
  }

  /** Explore the UI with sample data (development only): a school, or the platform console. */
  loginDemo(me: Me): void {
    if (!environment.demoMode) return;
    this.isDemo.set(true);
    this.accessToken = 'demo';
    this.setMe(me);
  }

  /** Called once at startup: try to restore the session from the refresh cookie. */
  async restore(): Promise<void> {
    // A support tab redeems its own one-time code; the browser's cookie is the admin's, not the school's.
    if (location.pathname.startsWith('/impersonate')) return;
    if (await this.refresh()) {
      await this.loadMe().catch(() => this.clear());
    }
  }

  /** Rotates the refresh cookie and gets a new access token. De-duplicates concurrent calls. */
  refresh(): Promise<boolean> {
    if (this.impersonating()) return Promise.resolve(false);
    if (this.isDemo()) return Promise.resolve(true);
    this.refreshInFlight ??= this.tryRefresh().finally(() => (this.refreshInFlight = null));
    return this.refreshInFlight;
  }

  /**
   * One refresh, retried when the failure is temporary (rate limit, API waking up, network blip) so a busy
   * school network or a sleeping server doesn't sign people out. Only a real refusal (401) ends the session.
   */
  private async tryRefresh(): Promise<boolean> {
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await firstValueFrom(
          this.http.post<{ data: TokenResponse }>(
            `${this.api}/auth/refresh`,
            {},
            { withCredentials: true, context: new HttpContext().set(SILENT_ERRORS, true) },
          ),
        );
        this.accessToken = res.data.access_token;
        return true;
      } catch (err) {
        const status = (err as { status?: number }).status ?? 0;
        const temporary = status === 0 || status === 429 || status >= 500;
        if (!temporary || attempt >= 3) {
          this.accessToken = null;
          return false;
        }
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      }
    }
  }

  async logout(): Promise<void> {
    if (this.impersonating()) {
      // Never /auth/logout here: that would revoke the support admin's own refresh cookie.
      if (!this.isDemo()) {
        await firstValueFrom(this.http.post(`${this.api}/impersonation/end`, {})).catch(() => null);
      }
      this.clear();
      await this.router.navigateByUrl('/impersonate/ended');
      return;
    }
    if (!this.isDemo()) {
      await firstValueFrom(
        this.http.post(`${this.api}/auth/logout`, {}, { withCredentials: true }),
      ).catch(() => null);
    }
    this.clear();
    await this.router.navigateByUrl('/login');
  }

  private async loadMe(): Promise<void> {
    const res = await firstValueFrom(this.http.get<{ data: Me }>(`${this.api}/me`));
    this.setMe(res.data);
  }

  private setMe(me: Me): void {
    this.me.set(me);
    this.ctx.tenant.set(me.tenant);
    this.ctx.branches.set(me.branches);
    this.ctx.academicYears.set(me.academic_years);
    this.theme.setBrandHue(me.tenant?.brand_hue ?? null);
  }

  private clear(): void {
    this.accessToken = null;
    this.isDemo.set(false);
    this.me.set(null);
    this.ctx.reset();
    this.theme.setBrandHue(null);
  }
}
