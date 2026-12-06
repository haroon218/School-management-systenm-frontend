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
import { TransportDemoBackend } from './transport.demo';
import type {
  Alert,
  AssignInput,
  Assignment,
  AssignmentFilter,
  Boarding,
  BoardingInput,
  ChangeInput,
  Child,
  Crew,
  CrewInput,
  CrewRole,
  MyTransport,
  Person,
  Route,
  RouteInput,
  StopInput,
  TripDirection,
  Vehicle,
  VehicleInput,
} from './transport.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

interface StudentRow {
  id: string;
  branch_id: string;
  full_name: string;
  admission_no: string;
  enrollment: { class_name: string; section_name?: string } | null;
}

interface EmployeeRow {
  id: string;
  branch_id: string;
  full_name: string;
  employee_code: string;
  designation_name?: string;
}

/** Transport setup, assignments and boarding (M17, D061/D062). */
@Injectable({ providedIn: 'root' })
export class TransportApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: TransportDemoBackend;

  private demo<T>(fn: (d: TransportDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new TransportDemoBackend());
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

  // ── People pickers ──

  findStudents(q: string, academicYearId: string): Observable<Person[]> {
    return (
      this.demo((d) => d.students(q)) ??
      this.http
        .get<ListResponse<StudentRow>>(`${this.api}/students`, {
          params: cleanParams({ q, academic_year_id: academicYearId, limit: 10 } as ListParams),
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
              branch_id: s.branch_id,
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
              branch_id: e.branch_id,
            })),
          ),
        )
    );
  }

  // ── Crew ──

  crew(role: CrewRole | '' = ''): Observable<Crew[]> {
    return (
      this.demo((d) => d.crewList(role)) ?? this.req('GET', '/transport/crew', undefined, { role })
    );
  }

  addCrew(input: CrewInput): Observable<Crew> {
    return this.demo((d) => d.addCrew(input)) ?? this.req('POST', '/transport/crew', input);
  }

  updateCrew(id: string, input: CrewInput): Observable<Crew> {
    return (
      this.demo((d) => d.updateCrew(id, input)) ?? this.req('PUT', `/transport/crew/${id}`, input)
    );
  }

  removeCrew(id: string): Observable<void> {
    return this.demo((d) => d.removeCrew(id)) ?? this.req('DELETE', `/transport/crew/${id}`);
  }

  // ── Vehicles ──

  vehicles(): Observable<Vehicle[]> {
    return this.demo((d) => d.vehicleList()) ?? this.req('GET', '/transport/vehicles');
  }

  createVehicle(input: VehicleInput): Observable<Vehicle> {
    return (
      this.demo((d) => d.createVehicle(input)) ?? this.req('POST', '/transport/vehicles', input)
    );
  }

  updateVehicle(id: string, input: VehicleInput): Observable<Vehicle> {
    return (
      this.demo((d) => d.updateVehicle(id, input)) ??
      this.req('PUT', `/transport/vehicles/${id}`, input)
    );
  }

  deleteVehicle(id: string): Observable<void> {
    return this.demo((d) => d.deleteVehicle(id)) ?? this.req('DELETE', `/transport/vehicles/${id}`);
  }

  alerts(days?: number): Observable<Alert[]> {
    return (
      this.demo((d) => d.alerts(days)) ?? this.req('GET', '/transport/alerts', undefined, { days })
    );
  }

  // ── Routes ──

  routes(academicYearId: string): Observable<Route[]> {
    return (
      this.demo((d) => d.routeList(academicYearId)) ??
      this.req('GET', '/transport/routes', undefined, { academic_year_id: academicYearId })
    );
  }

  route(id: string): Observable<Route> {
    return this.demo((d) => d.route(id)) ?? this.req('GET', `/transport/routes/${id}`);
  }

  createRoute(input: RouteInput): Observable<Route> {
    return this.demo((d) => d.createRoute(input)) ?? this.req('POST', '/transport/routes', input);
  }

  updateRoute(id: string, input: RouteInput): Observable<Route> {
    return (
      this.demo((d) => d.updateRoute(id, input)) ??
      this.req('PUT', `/transport/routes/${id}`, input)
    );
  }

  deleteRoute(id: string): Observable<void> {
    return this.demo((d) => d.deleteRoute(id)) ?? this.req('DELETE', `/transport/routes/${id}`);
  }

  copyRoutes(academicYearId: string): Observable<Route[]> {
    return (
      this.demo((d) => d.copyRoutes(academicYearId)) ??
      this.req('POST', '/transport/routes/copy', { academic_year_id: academicYearId })
    );
  }

  addStop(routeId: string, input: StopInput): Observable<Route> {
    return (
      this.demo((d) => d.addStop(routeId, input)) ??
      this.req('POST', `/transport/routes/${routeId}/stops`, input)
    );
  }

  updateStop(id: string, input: StopInput): Observable<Route> {
    return (
      this.demo((d) => d.updateStop(id, input)) ?? this.req('PUT', `/transport/stops/${id}`, input)
    );
  }

  deleteStop(id: string): Observable<Route> {
    return this.demo((d) => d.deleteStop(id)) ?? this.req('DELETE', `/transport/stops/${id}`);
  }

  orderStops(routeId: string, stopIds: string[]): Observable<Route> {
    return (
      this.demo((d) => d.orderStops(routeId, stopIds)) ??
      this.req('PUT', `/transport/routes/${routeId}/stop-order`, { stop_ids: stopIds })
    );
  }

  // ── Assignments ──

  assignments(f: AssignmentFilter): Observable<Assignment[]> {
    return (
      this.demo((d) => d.assignments(f)) ?? this.req('GET', '/transport/assignments', undefined, f)
    );
  }

  assign(input: AssignInput): Observable<Assignment> {
    return this.demo((d) => d.assign(input)) ?? this.req('POST', '/transport/assignments', input);
  }

  end(id: string, toDate: string): Observable<Assignment> {
    return (
      this.demo((d) => d.end(id, toDate)) ??
      this.req('POST', `/transport/assignments/${id}/end`, { to_date: toDate })
    );
  }

  change(id: string, input: ChangeInput): Observable<Assignment> {
    return (
      this.demo((d) => d.change(id, input)) ??
      this.req('POST', `/transport/assignments/${id}/change`, input)
    );
  }

  unassign(id: string): Observable<void> {
    return this.demo((d) => d.unassign(id)) ?? this.req('DELETE', `/transport/assignments/${id}`);
  }

  // ── Boarding ──

  boarding(routeId: string, date: string, direction: TripDirection): Observable<Boarding> {
    return (
      this.demo((d) => d.boarding(routeId, date, direction)) ??
      this.req('GET', `/transport/routes/${routeId}/boarding`, undefined, { date, direction })
    );
  }

  markBoarding(routeId: string, input: BoardingInput): Observable<Boarding> {
    return (
      this.demo((d) => d.markBoarding(routeId, input)) ??
      this.req('PUT', `/transport/routes/${routeId}/boarding`, input)
    );
  }

  // ── Families ──

  myChildren(): Observable<Child[]> {
    return (
      this.demo((d) => d.myChildren()) ??
      this.req<Child[]>('GET', '/my/homework/children').pipe(map((c) => c ?? []))
    );
  }

  myTransport(studentId: string): Observable<MyTransport> {
    return (
      this.demo((d) => d.myTransport(studentId)) ??
      this.req('GET', '/my/transport', undefined, { student_id: studentId })
    );
  }
}
