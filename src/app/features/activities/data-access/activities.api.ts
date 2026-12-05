import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, map, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import {
  cleanParams,
  type ItemResponse,
  type ListParams,
  type ListResponse,
} from '../../../core/http/api.models';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import { ActivitiesDemoBackend } from './activities.demo';
import type {
  Activity,
  ActivityFilter,
  ActivityInput,
  Child,
  JoinInput,
  Member,
  Membership,
  Person,
} from './activities.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

interface StudentRow {
  id: string;
  full_name: string;
  admission_no: string;
  enrollment: { class_name: string; section_name?: string } | null;
}

interface EmployeeRow {
  id: string;
  full_name: string;
  employee_code: string;
  designation_name?: string;
}

/** Clubs and activities (M15, D067). */
@Injectable({ providedIn: 'root' })
export class ActivitiesApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: ActivitiesDemoBackend;

  private demo<T>(fn: (d: ActivitiesDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new ActivitiesDemoBackend());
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

  findStudents(q: string): Observable<Person[]> {
    return (
      this.demo((d) => d.students(q)) ??
      this.http
        .get<ListResponse<StudentRow>>(`${this.api}/students`, {
          params: cleanParams({ q, status: 'active', limit: 10 } as ListParams),
          context: silent(),
        })
        .pipe(
          map((r) =>
            r.data.map((s) => ({
              id: s.id,
              name: s.full_name,
              code: s.admission_no,
              detail: s.enrollment
                ? [s.enrollment.class_name, s.enrollment.section_name].filter(Boolean).join(' ')
                : '',
            })),
          ),
        )
    );
  }

  findEmployees(q: string): Observable<Person[]> {
    return (
      this.demo((d) => d.employees(q)) ??
      this.http
        .get<ListResponse<EmployeeRow>>(`${this.api}/employees`, {
          params: cleanParams({ q, status: 'active', limit: 10 } as ListParams),
          context: silent(),
        })
        .pipe(
          map((r) =>
            r.data.map((e) => ({
              id: e.id,
              name: e.full_name,
              code: e.employee_code,
              detail: e.designation_name ?? '',
            })),
          ),
        )
    );
  }

  list(f: ActivityFilter, yearId: string | null): Observable<Activity[]> {
    return (
      this.demo((d) => d.list(f)) ??
      this.req('GET', '/activities', undefined, {
        academic_year_id: yearId ?? undefined,
        type: f.type,
        q: f.q,
        mine: f.mine || undefined,
        include_archived: f.archived || undefined,
      })
    );
  }

  get(id: string): Observable<Activity> {
    return this.demo((d) => d.get(id)) ?? this.req('GET', `/activities/${id}`);
  }

  create(input: ActivityInput): Observable<Activity> {
    return this.demo((d) => d.create(input)) ?? this.req('POST', '/activities', input);
  }

  update(id: string, input: ActivityInput): Observable<Activity> {
    return this.demo((d) => d.update(id, input)) ?? this.req('PUT', `/activities/${id}`, input);
  }

  setArchived(id: string, archived: boolean): Observable<Activity> {
    return (
      this.demo((d) => d.setArchived(id, archived)) ??
      this.req('POST', `/activities/${id}/${archived ? 'archive' : 'restore'}`, {})
    );
  }

  remove(id: string): Observable<void> {
    return this.demo((d) => d.remove(id)) ?? this.req('DELETE', `/activities/${id}`);
  }

  members(id: string, former: boolean): Observable<Member[]> {
    return (
      this.demo((d) => d.members(id, former)) ??
      this.req('GET', `/activities/${id}/members`, undefined, {
        include_former: former || undefined,
      })
    );
  }

  join(id: string, input: JoinInput): Observable<{ added: number; billed: number }> {
    return (
      this.demo((d) => d.join(id, input)) ?? this.req('POST', `/activities/${id}/members`, input)
    );
  }

  setRole(memberId: string, role: string | null): Observable<void> {
    return (
      this.demo((d) => d.setRole(memberId, role)) ??
      this.req('PUT', `/activities/members/${memberId}`, { role })
    );
  }

  leave(memberId: string): Observable<void> {
    return (
      this.demo((d) => d.leave(memberId)) ??
      this.req('POST', `/activities/members/${memberId}/leave`, {})
    );
  }

  removeMember(memberId: string): Observable<void> {
    return (
      this.demo((d) => d.removeMember(memberId)) ??
      this.req('DELETE', `/activities/members/${memberId}`)
    );
  }

  myChildren(): Observable<Child[]> {
    return (
      this.demo((d) => d.myChildren()) ??
      this.req<Child[]>('GET', '/my/homework/children').pipe(map((c) => c ?? []))
    );
  }

  myActivities(studentId: string): Observable<Membership[]> {
    return (
      this.demo((d) => d.myActivities(studentId)) ??
      this.req('GET', '/my/activities', undefined, { student_id: studentId })
    );
  }
}
