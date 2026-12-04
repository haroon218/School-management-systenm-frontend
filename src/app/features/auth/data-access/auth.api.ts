import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import type { TokenResponse } from '../../../core/auth/auth.models';
import type { ItemResponse } from '../../../core/http/api.models';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';

/** These pages show every error inline, so skip the global error toasts. */
const silent = () => new HttpContext().set(SILENT_ERRORS, true);

/** POST /public/signup body (backend `platform.SignupRequest`). */
export interface SignupRequest {
  school_name: string;
  slug: string;
  owner_name: string;
  email: string;
  phone?: string;
  password: string;
  country: string;
  currency: string;
  timezone: string;
  locale?: string;
  plan_code?: PlanCode;
}

export type PlanCode = 'trial' | 'starter' | 'growth';

export interface SignupResponse extends TokenResponse {
  tenant: { id: string; slug: string; name: string };
}

/** GET /public/invite — shown before the invitee accepts. */
export interface InvitePreview {
  school_name: string;
  school_slug: string;
  full_name: string;
  email: string | null;
  /** false when the person already has an account (they just accept). */
  needs_password: boolean;
}

export interface SlugAvailability {
  slug: string;
  available: boolean;
  reason?: 'invalid' | 'reserved' | 'taken';
}

/** Signed-out endpoints: sign-up, slug check, password reset, invite acceptance. */
@Injectable({ providedIn: 'root' })
export class AuthApi {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  checkSlug(slug: string): Observable<SlugAvailability> {
    return this.http
      .get<ItemResponse<SlugAvailability>>(`${this.api}/public/slug-available`, {
        params: { slug },
        context: silent(),
      })
      .pipe(map((r) => r.data));
  }

  /** Creates the school and returns tokens (the refresh cookie is set by the API). */
  signup(req: SignupRequest): Observable<SignupResponse> {
    return this.http
      .post<ItemResponse<SignupResponse>>(`${this.api}/public/signup`, req, {
        withCredentials: true,
        context: silent(),
      })
      .pipe(map((r) => r.data));
  }

  forgotPassword(email: string): Observable<void> {
    return this.http.post<void>(
      `${this.api}/auth/forgot-password`,
      { email },
      { context: silent() },
    );
  }

  previewInvite(token: string): Observable<InvitePreview> {
    return this.http
      .get<ItemResponse<InvitePreview>>(`${this.api}/public/invite`, {
        params: { token },
        context: silent(),
      })
      .pipe(map((r) => r.data));
  }

  /** Joins the school (sets a password for a new account) and returns tokens for auto sign-in. */
  acceptInvite(token: string, password?: string): Observable<TokenResponse> {
    return this.http
      .post<ItemResponse<TokenResponse>>(
        `${this.api}/auth/accept-invite`,
        { token, ...(password ? { password } : {}) },
        { withCredentials: true, context: silent() },
      )
      .pipe(map((r) => r.data));
  }

  resetPassword(token: string, password: string): Observable<void> {
    return this.http.post<void>(
      `${this.api}/auth/reset-password`,
      { token, password },
      { withCredentials: true, context: silent() },
    );
  }
}

/** "Green Valley School!" → "green-valley-school" (matches the backend slug rule, max 40 chars). */
export function slugify(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
}

export const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
