import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, map, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { cleanParams, type ItemResponse, type ListParams } from '../../../core/http/api.models';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import { HonoursDemoBackend } from './honours.demo';
import type {
  Achievement,
  AchievementFilter,
  AchievementInput,
  AwardInput,
  HousePoints,
  HouseStanding,
} from './honours.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

/** Achievements and house points (D069). */
@Injectable({ providedIn: 'root' })
export class HonoursApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: HonoursDemoBackend;

  private demo<T>(fn: (d: HonoursDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new HonoursDemoBackend());
    return defer(() => of(structuredClone(fn(d)) as T)).pipe(delay(250));
  }

  private req<T>(method: string, path: string, body?: unknown, params?: object): Observable<T> {
    return this.http
      .request<ItemResponse<T>>(method, `${this.api}${path}`, {
        body,
        params: params ? cleanParams(params as ListParams) : undefined,
        context: silent(),
      })
      .pipe(map((r) => r?.data as T));
  }

  achievements(f: AchievementFilter, yearId: string | null): Observable<Achievement[]> {
    return (
      this.demo((d) => d.list(f)) ??
      this.req<Achievement[]>('GET', '/achievements', undefined, {
        ...f,
        academic_year_id: f.student_id ? undefined : (yearId ?? undefined),
      }).pipe(map((l) => l ?? []))
    );
  }

  create(input: AchievementInput, eventTitle?: string): Observable<Achievement> {
    return (
      this.demo((d) => d.create(input, eventTitle)) ?? this.req('POST', '/achievements', input)
    );
  }

  update(id: string, input: AchievementInput, eventTitle?: string): Observable<Achievement> {
    return (
      this.demo((d) => d.update(id, input, eventTitle)) ??
      this.req('PUT', `/achievements/${id}`, input)
    );
  }

  remove(id: string): Observable<void> {
    return this.demo((d) => d.remove(id)) ?? this.req('DELETE', `/achievements/${id}`);
  }

  mine(studentId: string): Observable<Achievement[]> {
    return (
      this.demo((d) => d.mine(studentId)) ??
      this.req<Achievement[]>('GET', '/my/achievements', undefined, {
        student_id: studentId,
      }).pipe(map((l) => l ?? []))
    );
  }

  standings(yearId: string): Observable<HouseStanding[]> {
    return (
      this.demo((d) => d.standings()) ??
      this.req<HouseStanding[]>('GET', '/house-points/standings', undefined, {
        academic_year_id: yearId,
      }).pipe(map((l) => l ?? []))
    );
  }

  log(yearId: string, houseId?: string): Observable<HousePoints[]> {
    return (
      this.demo((d) => d.log(houseId)) ??
      this.req<HousePoints[]>('GET', '/house-points', undefined, {
        academic_year_id: yearId,
        house_id: houseId || undefined,
      }).pipe(map((l) => l ?? []))
    );
  }

  award(input: AwardInput): Observable<{ id: string }> {
    return this.demo((d) => d.awardPoints(input)) ?? this.req('POST', '/house-points', input);
  }

  removePoints(id: string): Observable<void> {
    return this.demo((d) => d.removePoints(id)) ?? this.req('DELETE', `/house-points/${id}`);
  }
}
