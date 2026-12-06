import { HttpClient, HttpContext, HttpContextToken, HttpHeaders } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { DEMO_ME } from '../data/demo-me';
import type { Me, TokenResponse } from './models';
import { Storage } from './storage';

/** Calls that must not trigger a refresh-and-retry (the auth calls themselves). */
export const SKIP_AUTH = new HttpContextToken<boolean>(() => false);

const REFRESH = 'refresh_token';
const DEMO = 'demo';
const MOBILE = new HttpHeaders({ 'X-Client-Type': 'mobile' });

export class NotAParentError extends Error {
  constructor() {
    super('This app is for parents. Staff can use the school’s web app.');
  }
}

/**
 * The signed-in family. Access tokens live in memory; the refresh token is kept in device storage and
 * rotated on every refresh (the API revokes the whole session if an old one is replayed).
 */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly http = inject(HttpClient);
  private readonly storage = inject(Storage);
  private readonly api = environment.apiUrl;
  private access: string | null = null;
  private refreshing: Promise<string | null> | null = null;

  readonly me = signal<Me | null>(null);
  readonly demo = signal(false);
  readonly ready = signal(false);
  readonly signedIn = computed(() => this.me() !== null);
  readonly currency = computed(() => this.me()?.tenant?.currency ?? 'PKR');
  readonly locale = computed(() => this.me()?.tenant?.locale ?? 'en-PK');

  get accessToken(): string | null {
    return this.access;
  }

  /** Restores the last session on start-up. */
  async restore(): Promise<void> {
    try {
      if (environment.demoMode && (await this.storage.get(DEMO)) === '1') {
        this.startDemo(false);
        return;
      }
      if ((await this.storage.get(REFRESH)) && (await this.refresh())) await this.loadMe();
    } catch {
      await this.clear();
    } finally {
      this.ready.set(true);
    }
  }

  async login(login: string, password: string, tenantSlug?: string): Promise<void> {
    const tokens = await firstValueFrom(
      this.http.post<{ data: TokenResponse }>(
        `${this.api}/auth/login`,
        { login: login.trim(), password, tenant_slug: tenantSlug || undefined },
        { headers: MOBILE, context: new HttpContext().set(SKIP_AUTH, true) },
      ),
    );
    await this.keep(tokens.data);
    await this.loadMe();
  }

  /** Exchanges the stored refresh token for a new pair; null when the session is over. */
  refresh(): Promise<string | null> {
    this.refreshing ??= (async () => {
      try {
        const token = await this.storage.get(REFRESH);
        if (!token) return null;
        const res = await firstValueFrom(
          this.http.post<{ data: TokenResponse }>(
            `${this.api}/auth/refresh`,
            { refresh_token: token },
            { headers: MOBILE, context: new HttpContext().set(SKIP_AUTH, true) },
          ),
        );
        await this.keep(res.data);
        return this.access;
      } catch {
        await this.clear();
        return null;
      } finally {
        this.refreshing = null;
      }
    })();
    return this.refreshing;
  }

  async logout(): Promise<void> {
    const token = await this.storage.get(REFRESH);
    if (token && !this.demo())
      await firstValueFrom(
        this.http.post(
          `${this.api}/auth/logout`,
          { refresh_token: token },
          { headers: MOBILE, context: new HttpContext().set(SKIP_AUTH, true) },
        ),
      ).catch(() => undefined);
    await this.clear();
  }

  /** Demo mode: sample data, no backend (development builds only). */
  startDemo(remember = true): void {
    if (!environment.demoMode) return;
    this.demo.set(true);
    this.me.set(DEMO_ME);
    if (remember) void this.storage.set(DEMO, '1');
  }

  private async loadMe(): Promise<void> {
    const me = (await firstValueFrom(this.http.get<{ data: Me }>(`${this.api}/me`))).data;
    if (me.user_type !== 'guardian') {
      await this.logout();
      throw new NotAParentError();
    }
    this.me.set(me);
  }

  private async keep(t: TokenResponse): Promise<void> {
    this.access = t.access_token;
    if (t.refresh_token) await this.storage.set(REFRESH, t.refresh_token);
  }

  private async clear(): Promise<void> {
    this.access = null;
    this.me.set(null);
    this.demo.set(false);
    await this.storage.set(REFRESH, null);
    await this.storage.set(DEMO, null);
  }
}
