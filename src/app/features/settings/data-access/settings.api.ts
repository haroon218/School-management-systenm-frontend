import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, map, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import type { ItemResponse } from '../../../core/http/api.models';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import { SettingsDemoBackend } from './settings.demo';
import type {
  AcademicYear,
  Branch,
  BranchInput,
  ProfileUpdate,
  SchoolProfile,
  Term,
  YearInput,
} from './settings.models';

/** Forms show errors inline, so writes skip the global error toast. */
import { demoSubscription } from './subscription.demo';
import type { Subscription } from './subscription.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

/** Thin client for the backend `school` endpoints (profile, branches, academic years). */
@Injectable({ providedIn: 'root' })
export class SettingsApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: SettingsDemoBackend;

  private demo<T>(fn: (d: SettingsDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new SettingsDemoBackend());
    return defer(() => of(structuredClone(fn(d)))).pipe(delay(350));
  }

  private get<T>(path: string, params?: Record<string, string>): Observable<T> {
    return this.http
      .get<ItemResponse<T>>(`${this.api}${path}`, { params })
      .pipe(map((r) => r.data));
  }

  private send<T>(method: 'POST' | 'PATCH' | 'PUT', path: string, body: unknown): Observable<T> {
    return this.http
      .request<ItemResponse<T>>(method, `${this.api}${path}`, { body, context: silent() })
      .pipe(map((r) => r.data));
  }

  // ── School profile ──────────────────────────────────────────────────────
  profile(): Observable<SchoolProfile> {
    return this.demo((d) => d.profile) ?? this.get('/school');
  }

  updateProfile(u: ProfileUpdate): Observable<SchoolProfile> {
    return this.demo((d) => d.updateProfile(u)) ?? this.send('PATCH', '/school', u);
  }

  // ── Subscription (5.7) ─────────────────────────────────────────────────
  subscription(): Observable<Subscription> {
    return (
      (this.auth.isDemo() ? defer(() => of(demoSubscription())).pipe(delay(350)) : null) ??
      this.get('/school/subscription')
    );
  }

  // ── Branches ────────────────────────────────────────────────────────────
  branches(): Observable<Branch[]> {
    return this.demo((d) => d.branches) ?? this.get('/branches');
  }

  createBranch(b: BranchInput): Observable<Branch> {
    return this.demo((d) => d.createBranch(b)) ?? this.send('POST', '/branches', b);
  }

  updateBranch(id: string, b: Partial<BranchInput>): Observable<Branch> {
    return this.demo((d) => d.updateBranch(id, b)) ?? this.send('PATCH', `/branches/${id}`, b);
  }

  // ── Academic years ──────────────────────────────────────────────────────
  years(branchId: string): Observable<AcademicYear[]> {
    return (
      this.demo((d) => d.listYears(branchId)) ??
      this.get('/academic-years', { branch_id: branchId })
    );
  }

  createYear(y: YearInput): Observable<AcademicYear> {
    return this.demo((d) => d.createYear(y)) ?? this.send('POST', '/academic-years', y);
  }

  updateYear(id: string, y: Partial<YearInput>): Observable<AcademicYear> {
    return this.demo((d) => d.updateYear(id, y)) ?? this.send('PATCH', `/academic-years/${id}`, y);
  }

  activateYear(id: string, closeCurrent: boolean): Observable<AcademicYear> {
    return (
      this.demo((d) => d.activate(id, closeCurrent)) ??
      this.send('POST', `/academic-years/${id}/activate`, { close_current: closeCurrent })
    );
  }

  closeYear(id: string): Observable<AcademicYear> {
    return this.demo((d) => d.close(id)) ?? this.send('POST', `/academic-years/${id}/close`, {});
  }

  setTerms(id: string, terms: Term[]): Observable<AcademicYear> {
    const body = {
      terms: terms.map(({ name, start_date, end_date }) => ({ name, start_date, end_date })),
    };
    return (
      this.demo((d) => d.setTerms(id, terms)) ??
      this.send('PUT', `/academic-years/${id}/terms`, body)
    );
  }
}
