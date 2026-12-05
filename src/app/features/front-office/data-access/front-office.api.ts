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
import { FrontOfficeDemoBackend } from './front-office.demo';
import type {
  Call,
  CallInput,
  DayFilter,
  EmployeeHit,
  GatePass,
  GatePassInput,
  PickupCard,
  Postal,
  PostalInput,
  StudentHit,
  Summary,
  Visitor,
  VisitorInput,
} from './front-office.models';
import { OVERRIDE } from './front-office.perms';

/** `date: null` means any day; drop it rather than send "null". */
const day = (f: DayFilter) => ({ date: f.date ?? undefined, q: f.q });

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

/** Front office (M20, D063): visitors, gate passes, post and calls. */
@Injectable({ providedIn: 'root' })
export class FrontOfficeApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: FrontOfficeDemoBackend;

  private demo<T>(fn: (d: FrontOfficeDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new FrontOfficeDemoBackend());
    return defer(() => of(structuredClone(fn(d)) as T)).pipe(delay(250));
  }

  private req<T>(method: string, path: string, body?: unknown, params?: object): Observable<T> {
    return this.http
      .request<ItemResponse<T>>(method, `${this.api}/front-office${path}`, {
        body,
        params: params ? cleanParams(params as ListParams) : undefined,
        context: silent(),
      })
      .pipe(map((r) => r?.data as T));
  }

  // ── People pickers ──

  findStudents(q: string): Observable<StudentHit[]> {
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

  findEmployees(q: string): Observable<EmployeeHit[]> {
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

  summary(): Observable<Summary> {
    return this.demo((d) => d.summary()) ?? this.req('GET', '/summary');
  }

  // ── Visitors ──

  visitors(f: DayFilter, inside = false): Observable<Visitor[]> {
    return (
      this.demo((d) => d.visitorList(f, inside)) ??
      this.req('GET', '/visitors', undefined, inside ? { inside, q: f.q } : day(f))
    );
  }

  checkIn(input: VisitorInput): Observable<Visitor> {
    return this.demo((d) => d.checkIn(input)) ?? this.req('POST', '/visitors', input);
  }

  updateVisitor(id: string, input: VisitorInput): Observable<Visitor> {
    return (
      this.demo((d) => d.updateVisitor(id, input)) ?? this.req('PUT', `/visitors/${id}`, input)
    );
  }

  checkOut(id: string): Observable<Visitor> {
    return this.demo((d) => d.checkOut(id)) ?? this.req('POST', `/visitors/${id}/checkout`, {});
  }

  deleteVisitor(id: string): Observable<void> {
    return this.demo((d) => d.deleteVisitor(id)) ?? this.req('DELETE', `/visitors/${id}`);
  }

  // ── Gate passes ──

  gatePasses(f: DayFilter): Observable<GatePass[]> {
    return this.demo((d) => d.passList(f)) ?? this.req('GET', '/gate-passes', undefined, day(f));
  }

  pickups(studentId: string): Observable<PickupCard> {
    return this.demo((d) => d.pickups(studentId)) ?? this.req('GET', `/pickups/${studentId}`);
  }

  issueGatePass(input: GatePassInput): Observable<GatePass> {
    return (
      this.demo((d) => d.issue(input, this.auth.can(OVERRIDE))) ??
      this.req('POST', '/gate-passes', input)
    );
  }

  returned(id: string): Observable<GatePass> {
    return this.demo((d) => d.returned(id)) ?? this.req('POST', `/gate-passes/${id}/return`, {});
  }

  // ── Post ──

  post(f: DayFilter, direction = '', pending = false): Observable<Postal[]> {
    return (
      this.demo((d) => d.postList(f, direction, pending)) ??
      this.req(
        'GET',
        '/post',
        undefined,
        pending ? { pending, direction, q: f.q } : { ...day(f), direction },
      )
    );
  }

  logPost(input: PostalInput): Observable<Postal> {
    return this.demo((d) => d.logPost(input)) ?? this.req('POST', '/post', input);
  }

  updatePost(id: string, input: PostalInput): Observable<Postal> {
    return this.demo((d) => d.updatePost(id, input)) ?? this.req('PUT', `/post/${id}`, input);
  }

  handOver(id: string, to: string): Observable<Postal> {
    return (
      this.demo((d) => d.handOver(id, to)) ??
      this.req('POST', `/post/${id}/handover`, { handed_over_to: to })
    );
  }

  deletePost(id: string): Observable<void> {
    return this.demo((d) => d.deletePost(id)) ?? this.req('DELETE', `/post/${id}`);
  }

  // ── Calls ──

  calls(f: DayFilter, purpose = '', due = false): Observable<Call[]> {
    return (
      this.demo((d) => d.callList(f, purpose, due)) ??
      this.req('GET', '/calls', undefined, due ? { due, purpose, q: f.q } : { ...day(f), purpose })
    );
  }

  logCall(input: CallInput): Observable<Call> {
    return this.demo((d) => d.logCall(input)) ?? this.req('POST', '/calls', input);
  }

  updateCall(id: string, input: CallInput): Observable<Call> {
    return this.demo((d) => d.updateCall(id, input)) ?? this.req('PUT', `/calls/${id}`, input);
  }

  followUp(id: string, done: boolean): Observable<Call> {
    return (
      this.demo((d) => d.followUp(id, done)) ?? this.req('POST', `/calls/${id}/follow-up`, { done })
    );
  }

  deleteCall(id: string): Observable<void> {
    return this.demo((d) => d.deleteCall(id)) ?? this.req('DELETE', `/calls/${id}`);
  }
}
