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
import { LeaveDemoBackend } from './leave.demo';
import type {
  EmployeeRef,
  LeaveApply,
  LeaveBalance,
  LeaveFilter,
  LeaveRequest,
  LeaveType,
  LeaveTypeInput,
  MyLeave,
  Page,
} from './leave.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

/** Staff leave (M06, D047): types, balances, requests and self-service. */
@Injectable({ providedIn: 'root' })
export class LeaveApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: LeaveDemoBackend;

  private demo<T>(fn: (d: LeaveDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new LeaveDemoBackend());
    return defer(() => of(structuredClone(fn(d)) as T)).pipe(delay(300));
  }

  private req<T>(method: string, path: string, body?: unknown, params?: ListParams): Observable<T> {
    return this.http
      .request<ItemResponse<T>>(method, `${this.api}${path}`, {
        body,
        params: params ? cleanParams(params) : undefined,
        context: silent(),
      })
      .pipe(map((r) => r.data));
  }

  my(year: number): Observable<MyLeave> {
    return this.demo((d) => d.my(year)) ?? this.req('GET', '/my/leave', undefined, { year });
  }

  applyForMe(input: LeaveApply): Observable<LeaveRequest> {
    return this.demo((d) => d.apply(input, false)) ?? this.req('POST', '/my/leave', input);
  }

  applyFor(input: LeaveApply): Observable<LeaveRequest> {
    return this.demo((d) => d.apply(input, true)) ?? this.req('POST', '/leave/requests', input);
  }

  types(): Observable<LeaveType[]> {
    return this.demo((d) => d.listTypes()) ?? this.req('GET', '/leave/types');
  }

  saveType(id: string | null, input: LeaveTypeInput): Observable<LeaveType> {
    return (
      this.demo((d) => d.saveType(id, input)) ??
      (id ? this.req('PUT', `/leave/types/${id}`, input) : this.req('POST', '/leave/types', input))
    );
  }

  balances(employeeId: string, year: number): Observable<LeaveBalance[]> {
    return (
      this.demo((d) => d.balancesFor(employeeId, year)) ??
      this.req('GET', '/leave/balances', undefined, { employee_id: employeeId, year })
    );
  }

  setBalance(
    employeeId: string,
    typeId: string,
    year: number,
    allocated: number,
    carried: number,
  ): Observable<LeaveBalance> {
    return (
      this.demo((d) => d.setBalance(employeeId, typeId, year, allocated, carried)) ??
      this.req('PUT', '/leave/balances', {
        employee_id: employeeId,
        leave_type_id: typeId,
        year,
        allocated,
        carried,
      })
    );
  }

  requests(f: LeaveFilter): Observable<Page<LeaveRequest>> {
    return (
      this.demo((d) => d.list(f)) ??
      this.http
        .get<ListResponse<LeaveRequest>>(`${this.api}/leave/requests`, {
          params: cleanParams({ limit: 25, ...f } as ListParams),
          context: silent(),
        })
        .pipe(map((r) => ({ items: r.data, next_cursor: r.meta?.next_cursor ?? null })))
    );
  }

  decide(id: string, approve: boolean, note?: string): Observable<LeaveRequest> {
    return (
      this.demo((d) => d.decide(id, approve, note)) ??
      this.req('POST', `/leave/requests/${id}/${approve ? 'approve' : 'reject'}`, {
        note: note || undefined,
      })
    );
  }

  cancel(id: string): Observable<LeaveRequest> {
    return this.demo((d) => d.cancel(id)) ?? this.req('POST', `/leave/requests/${id}/cancel`);
  }

  /** Active staff for the on-behalf and balance pickers (needs hr.employee.view; silent). */
  employees(q: string): Observable<EmployeeRef[]> {
    return (
      this.demo((d) =>
        d.employees().filter((e) => e.full_name.toLowerCase().includes(q.toLowerCase())),
      ) ??
      this.http
        .get<ListResponse<EmployeeRef>>(`${this.api}/employees`, {
          params: cleanParams({ q, status: 'active', limit: 20 }),
          context: silent(),
        })
        .pipe(map((r) => r.data))
    );
  }
}
