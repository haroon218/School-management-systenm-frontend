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
import { HealthDemoBackend } from './health.demo';
import type {
  AlertRow,
  Child,
  ClassOption,
  Health,
  Person,
  ProfileInput,
  VaccinationInput,
  Visit,
  VisitFilter,
  VisitInput,
} from './health.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

interface StudentRow {
  id: string;
  full_name: string;
  admission_no: string;
  enrollment: { class_name: string; section_name?: string } | null;
}

/** Student health (M21, D065): records, alerts, the infirmary log and the family view. */
@Injectable({ providedIn: 'root' })
export class HealthApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: HealthDemoBackend;

  private demo<T>(fn: (d: HealthDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new HealthDemoBackend());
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

  classes(): Observable<ClassOption[]> {
    return this.demo((d) => d.classes()) ?? this.req('GET', '/classes');
  }

  health(studentId: string): Observable<Health> {
    return this.demo((d) => d.health(studentId)) ?? this.req('GET', `/welfare/health/${studentId}`);
  }

  saveProfile(studentId: string, input: ProfileInput): Observable<Health> {
    return (
      this.demo((d) => d.saveProfile(studentId, input)) ??
      this.req('PUT', `/welfare/health/${studentId}`, input)
    );
  }

  addVaccination(studentId: string, input: VaccinationInput): Observable<Health> {
    return (
      this.demo((d) => d.addVaccination(studentId, input)) ??
      this.req('POST', `/welfare/health/${studentId}/vaccinations`, input)
    );
  }

  deleteVaccination(id: string): Observable<void> {
    return (
      this.demo((d) => d.deleteVaccination(id)) ?? this.req('DELETE', `/welfare/vaccinations/${id}`)
    );
  }

  alerts(classId: string, q: string): Observable<AlertRow[]> {
    return (
      this.demo((d) => d.alerts(classId, q)) ??
      this.req('GET', '/welfare/alerts', undefined, { class_id: classId, q })
    );
  }

  visits(f: VisitFilter): Observable<Visit[]> {
    return (
      this.demo((d) => d.visitList(f)) ??
      this.req('GET', '/welfare/infirmary', undefined, {
        date: f.date ?? undefined,
        outcome: f.outcome,
        q: f.q,
      })
    );
  }

  recordVisit(input: VisitInput): Observable<Visit> {
    return this.demo((d) => d.recordVisit(input)) ?? this.req('POST', '/welfare/infirmary', input);
  }

  updateVisit(id: string, input: VisitInput): Observable<Visit> {
    return (
      this.demo((d) => d.updateVisit(id, input)) ??
      this.req('PUT', `/welfare/infirmary/${id}`, input)
    );
  }

  deleteVisit(id: string): Observable<void> {
    return this.demo((d) => d.deleteVisit(id)) ?? this.req('DELETE', `/welfare/infirmary/${id}`);
  }

  myChildren(): Observable<Child[]> {
    return (
      this.demo((d) => d.myChildren()) ??
      this.req<Child[]>('GET', '/my/homework/children').pipe(map((c) => c ?? []))
    );
  }

  myHealth(studentId: string): Observable<Health> {
    return (
      this.demo((d) => d.myHealth(studentId)) ??
      this.req('GET', '/my/health', undefined, { student_id: studentId })
    );
  }
}
