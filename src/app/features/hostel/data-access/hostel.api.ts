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
import { HostelDemoBackend } from './hostel.demo';
import type {
  AllocateInput,
  Allocation,
  AllocationFilter,
  Bed,
  Child,
  Hostel,
  HostelInput,
  MenuItem,
  MoveInput,
  MyMenu,
  MyStay,
  Outpass,
  OutpassFilter,
  OutpassInput,
  Visitor,
  VisitorFilter,
  VisitorInput,
  Person,
  Room,
  RoomInput,
} from './hostel.models';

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

/** Hostels, rooms, beds and stays (M18, D070). */
@Injectable({ providedIn: 'root' })
export class HostelApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: HostelDemoBackend;

  private demo<T>(fn: (d: HostelDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new HostelDemoBackend());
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

  findStudents(q: string, academicYearId: string | null): Observable<Person[]> {
    return (
      this.demo((d) => d.students(q)) ??
      this.http
        .get<ListResponse<StudentRow>>(`${this.api}/students`, {
          params: cleanParams({
            q,
            academic_year_id: academicYearId ?? undefined,
            status: 'active',
            limit: 10,
          } as ListParams),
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

  list(archived = false): Observable<Hostel[]> {
    return (
      this.demo((d) => d.list(archived)) ??
      this.req<Hostel[]>('GET', '/hostels', undefined, { archived: archived || undefined }).pipe(
        map((l) => l ?? []),
      )
    );
  }

  get(id: string): Observable<Hostel> {
    return this.demo((d) => d.get(id)) ?? this.req('GET', `/hostels/${id}`);
  }

  create(input: HostelInput): Observable<Hostel> {
    return this.demo((d) => d.create(input)) ?? this.req('POST', '/hostels', input);
  }

  update(id: string, input: HostelInput): Observable<Hostel> {
    return this.demo((d) => d.update(id, input)) ?? this.req('PUT', `/hostels/${id}`, input);
  }

  remove(id: string): Observable<void> {
    return this.demo((d) => d.remove(id)) ?? this.req('DELETE', `/hostels/${id}`);
  }

  addRoom(hostelId: string, input: RoomInput): Observable<Room> {
    return (
      this.demo((d) => d.addRoomTo(hostelId, input)) ??
      this.req('POST', `/hostels/${hostelId}/rooms`, input)
    );
  }

  updateRoom(id: string, input: RoomInput): Observable<Room> {
    return (
      this.demo((d) => d.updateRoom(id, input)) ?? this.req('PUT', `/hostels/rooms/${id}`, input)
    );
  }

  removeRoom(id: string): Observable<void> {
    return this.demo((d) => d.removeRoom(id)) ?? this.req('DELETE', `/hostels/rooms/${id}`);
  }

  beds(roomId: string): Observable<Bed[]> {
    return (
      this.demo((d) => d.beds(roomId)) ??
      this.req<Bed[]>('GET', `/hostels/rooms/${roomId}/beds`).pipe(map((l) => l ?? []))
    );
  }

  allocations(f: AllocationFilter, yearId: string | null): Observable<Allocation[]> {
    return (
      this.demo((d) => d.allocations(f)) ??
      this.req<Allocation[]>('GET', '/hostels/allocations', undefined, {
        ...f,
        academic_year_id: f.student_id ? undefined : (yearId ?? undefined),
      }).pipe(map((l) => l ?? []))
    );
  }

  allocate(input: AllocateInput): Observable<Allocation> {
    return this.demo((d) => d.allocate(input)) ?? this.req('POST', '/hostels/allocations', input);
  }

  end(id: string, toDate: string): Observable<Allocation> {
    return (
      this.demo((d) => d.end(id, toDate)) ??
      this.req('POST', `/hostels/allocations/${id}/end`, { to_date: toDate })
    );
  }

  move(id: string, input: MoveInput): Observable<Allocation> {
    return (
      this.demo((d) => d.move(id, input)) ??
      this.req('POST', `/hostels/allocations/${id}/move`, input)
    );
  }

  unallocate(id: string): Observable<void> {
    return this.demo((d) => d.unallocate(id)) ?? this.req('DELETE', `/hostels/allocations/${id}`);
  }

  myChildren(): Observable<Child[]> {
    return (
      this.demo((d) => d.myChildren()) ??
      this.req<Child[]>('GET', '/my/homework/children').pipe(map((c) => c ?? []))
    );
  }

  mine(studentId: string): Observable<MyStay[]> {
    return (
      this.demo((d) => d.mine(studentId)) ??
      this.req<MyStay[]>('GET', '/my/hostel', undefined, { student_id: studentId }).pipe(
        map((l) => l ?? []),
      )
    );
  }

  // ── Hostel life (D071) ──

  menu(hostelId: string): Observable<MenuItem[]> {
    return (
      this.demo((d) => d.menu(hostelId)) ??
      this.req<MenuItem[]>('GET', `/hostels/${hostelId}/menu`).pipe(map((l) => l ?? []))
    );
  }

  setMenu(hostelId: string, items: MenuItem[]): Observable<MenuItem[]> {
    return (
      this.demo((d) => d.setMenu(hostelId, items)) ??
      this.req<MenuItem[]>('PUT', `/hostels/${hostelId}/menu`, { items }).pipe(map((l) => l ?? []))
    );
  }

  myMenu(studentId: string): Observable<MyMenu | null> {
    return (
      this.demo((d) => d.myMenu(studentId)) ??
      this.req<MyMenu | null>('GET', '/my/hostel/menu', undefined, { student_id: studentId })
    );
  }

  visitors(f: VisitorFilter): Observable<Visitor[]> {
    return (
      this.demo((d) => d.visitors(f)) ??
      this.req<Visitor[]>('GET', '/hostels/visitors', undefined, {
        ...f,
        inside: f.inside || undefined,
      }).pipe(map((l) => l ?? []))
    );
  }

  logVisitor(input: VisitorInput): Observable<Visitor> {
    return this.demo((d) => d.logVisitor(input)) ?? this.req('POST', '/hostels/visitors', input);
  }

  visitorOut(id: string): Observable<Visitor> {
    return this.demo((d) => d.visitorOut(id)) ?? this.req('POST', `/hostels/visitors/${id}/out`);
  }

  outpasses(f: OutpassFilter): Observable<Outpass[]> {
    return (
      this.demo((d) => d.outpasses(f)) ??
      this.req<Outpass[]>('GET', '/hostels/outpasses', undefined, f).pipe(map((l) => l ?? []))
    );
  }

  issueOutpass(input: OutpassInput): Observable<Outpass> {
    return (
      this.demo((d) => d.issueOutpass(input, false)) ??
      this.req('POST', '/hostels/outpasses', input)
    );
  }

  decideOutpass(id: string, approve: boolean, note?: string): Observable<Outpass> {
    return (
      this.demo((d) => d.stepOutpass(id, approve ? 'approve' : 'reject', note)) ??
      this.req('POST', `/hostels/outpasses/${id}/decide`, { approve, note: note || undefined })
    );
  }

  outpassLeft(id: string): Observable<Outpass> {
    return (
      this.demo((d) => d.stepOutpass(id, 'out')) ?? this.req('POST', `/hostels/outpasses/${id}/out`)
    );
  }

  outpassBack(id: string): Observable<Outpass> {
    return (
      this.demo((d) => d.stepOutpass(id, 'in')) ?? this.req('POST', `/hostels/outpasses/${id}/in`)
    );
  }

  cancelOutpass(id: string, note?: string, mine = false): Observable<Outpass> {
    return (
      this.demo((d) => d.stepOutpass(id, 'cancel', note)) ??
      this.req('POST', `${mine ? '/my/hostel' : '/hostels'}/outpasses/${id}/cancel`, {
        note: note || undefined,
      })
    );
  }

  myOutpasses(studentId: string): Observable<Outpass[]> {
    return (
      this.demo((d) => d.outpasses({ student_id: studentId })) ??
      this.req<Outpass[]>('GET', '/my/hostel/outpasses', undefined, {
        student_id: studentId,
      }).pipe(map((l) => l ?? []))
    );
  }

  requestOutpass(input: OutpassInput): Observable<Outpass> {
    return (
      this.demo((d) => d.issueOutpass(input, true)) ??
      this.req('POST', '/my/hostel/outpasses', input)
    );
  }
}
