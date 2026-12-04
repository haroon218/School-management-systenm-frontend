import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, map, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { cleanParams, type ItemResponse } from '../../../core/http/api.models';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import { SetupDemoBackend } from './setup.demo';
import type {
  Building,
  CalendarEvent,
  Department,
  Designation,
  EventInput,
  NumberSequence,
  Room,
  Setting,
  WeeklyOffs,
} from './setup.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

export type LookupKind = 'buildings' | 'rooms' | 'departments' | 'designations';
export interface LookupMap {
  buildings: Building;
  rooms: Room;
  departments: Department;
  designations: Designation;
}

/** Calendar, infrastructure lookups, the settings registry and number sequences. */
@Injectable({ providedIn: 'root' })
export class SetupApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: SetupDemoBackend;

  private demo<T>(fn: (d: SetupDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new SetupDemoBackend());
    return defer(() => of(structuredClone(fn(d)) as T)).pipe(delay(300));
  }

  private get<T>(path: string, params: Record<string, string | undefined> = {}): Observable<T> {
    return this.http
      .get<ItemResponse<T>>(`${this.api}${path}`, { params: cleanParams(params) })
      .pipe(map((r) => r.data));
  }

  private send<T>(
    method: string,
    path: string,
    body?: unknown,
    params: Record<string, string | undefined> = {},
  ): Observable<T> {
    return this.http
      .request<ItemResponse<T> | null>(method, `${this.api}${path}`, {
        body,
        params: cleanParams(params),
        context: silent(),
      })
      .pipe(map((r) => r?.data as T));
  }

  // ── Calendar ────────────────────────────────────────────────────────────
  events(from: string, to: string, branchId?: string): Observable<CalendarEvent[]> {
    return (
      this.demo((d) => d.listEvents(from, to, branchId)) ??
      this.get('/calendar/events', { from, to, branch_id: branchId })
    );
  }

  saveEvent(id: string | null, input: EventInput): Observable<CalendarEvent> {
    return (
      this.demo((d) => d.saveEvent(id, input)) ??
      (id
        ? this.send('PUT', `/calendar/events/${id}`, input)
        : this.send('POST', '/calendar/events', input))
    );
  }

  deleteEvent(id: string): Observable<void> {
    return this.demo((d) => d.deleteEvent(id)) ?? this.send('DELETE', `/calendar/events/${id}`);
  }

  weeklyOffs(branchId: string): Observable<number[]> {
    const pick = (list: WeeklyOffs[]) => list.find((w) => w.branch_id === branchId)?.weekdays ?? [];
    return (
      this.demo((d) => pick(d.getWeeklyOffs(branchId))) ??
      this.get<WeeklyOffs[]>('/calendar/weekly-offs', { branch_id: branchId }).pipe(map(pick))
    );
  }

  setWeeklyOffs(branchId: string, weekdays: number[]): Observable<WeeklyOffs> {
    return (
      this.demo((d) => d.setWeeklyOffs(branchId, weekdays)) ??
      this.send('PUT', `/branches/${branchId}/weekly-offs`, { weekdays })
    );
  }

  // ── Infrastructure lookups ──────────────────────────────────────────────
  list<K extends LookupKind>(kind: K, branchId?: string): Observable<LookupMap[K][]> {
    const scoped = kind === 'buildings' || kind === 'rooms';
    return (
      this.demo((d) => d.list(kind, scoped ? branchId : undefined) as LookupMap[K][]) ??
      this.get(`/${kind}`, { branch_id: scoped ? branchId : undefined })
    );
  }

  save<K extends LookupKind>(
    kind: K,
    id: string | null,
    input: Record<string, unknown>,
  ): Observable<LookupMap[K]> {
    return (
      this.demo((d) => d.save(kind, id, input) as LookupMap[K]) ??
      (id ? this.send('PATCH', `/${kind}/${id}`, input) : this.send('POST', `/${kind}`, input))
    );
  }

  remove(kind: LookupKind, id: string): Observable<void> {
    return this.demo((d) => d.remove(kind, id)) ?? this.send('DELETE', `/${kind}/${id}`);
  }

  // ── Settings registry & sequences ───────────────────────────────────────
  settings(branchId?: string): Observable<Setting[]> {
    return (
      this.demo((d) => d.listSettings(branchId)) ?? this.get('/settings', { branch_id: branchId })
    );
  }

  putSetting(key: string, value: unknown, branchId?: string | null): Observable<unknown> {
    return (
      this.demo((d) => d.putSetting(key, value, branchId)) ??
      this.send('PUT', `/settings/${key}`, { value, ...(branchId ? { branch_id: branchId } : {}) })
    );
  }

  resetSetting(key: string, branchId?: string | null): Observable<void> {
    return (
      this.demo((d) => d.resetSetting(key, branchId)) ??
      this.send('DELETE', `/settings/${key}`, undefined, { branch_id: branchId ?? undefined })
    );
  }

  sequences(): Observable<NumberSequence[]> {
    return this.demo((d) => d.sequences) ?? this.get('/number-sequences');
  }

  updateSequence(
    id: string,
    u: Partial<Pick<NumberSequence, 'prefix' | 'padding' | 'next_value'>>,
  ): Observable<NumberSequence> {
    return (
      this.demo((d) => d.updateSequence(id, u)) ?? this.send('PATCH', `/number-sequences/${id}`, u)
    );
  }
}
