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
import { BehaviourDemoBackend } from './behaviour.demo';
import type {
  ActionInput,
  AwardInput,
  Behaviour,
  BoardRow,
  Child,
  ClassOption,
  Incident,
  IncidentFilter,
  IncidentInput,
  Person,
  PointsEntry,
} from './behaviour.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

interface StudentRow {
  id: string;
  full_name: string;
  admission_no: string;
  enrollment: { class_name: string; section_name?: string } | null;
}

/** Discipline incidents and behaviour points (M21, D066). */
@Injectable({ providedIn: 'root' })
export class BehaviourApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: BehaviourDemoBackend;

  private demo<T>(fn: (d: BehaviourDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new BehaviourDemoBackend());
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

  incidents(f: IncidentFilter): Observable<Incident[]> {
    return (
      this.demo((d) => d.list(f)) ??
      this.req('GET', '/welfare/incidents', undefined, {
        status: f.status,
        severity: f.severity,
        q: f.q,
      })
    );
  }

  incident(id: string): Observable<Incident> {
    return this.demo((d) => d.get(id)) ?? this.req('GET', `/welfare/incidents/${id}`);
  }

  report(input: IncidentInput): Observable<Incident> {
    return this.demo((d) => d.report(input)) ?? this.req('POST', '/welfare/incidents', input);
  }

  update(id: string, input: IncidentInput): Observable<Incident> {
    return (
      this.demo((d) => d.update(id, input)) ?? this.req('PUT', `/welfare/incidents/${id}`, input)
    );
  }

  remove(id: string): Observable<void> {
    return this.demo((d) => d.remove(id)) ?? this.req('DELETE', `/welfare/incidents/${id}`);
  }

  addAction(id: string, input: ActionInput): Observable<Incident> {
    return (
      this.demo((d) => d.addAction(id, input)) ??
      this.req('POST', `/welfare/incidents/${id}/actions`, input)
    );
  }

  removeAction(actionId: string): Observable<Incident> {
    return (
      this.demo((d) => d.removeAction(actionId)) ??
      this.req('DELETE', `/welfare/actions/${actionId}`)
    );
  }

  resolve(id: string, resolution: string): Observable<Incident> {
    return (
      this.demo((d) => d.resolve(id, resolution)) ??
      this.req('POST', `/welfare/incidents/${id}/resolve`, { resolution })
    );
  }

  reopen(id: string): Observable<Incident> {
    return (
      this.demo((d) => d.reopen(id)) ?? this.req('POST', `/welfare/incidents/${id}/reopen`, {})
    );
  }

  notify(id: string): Observable<Incident> {
    return (
      this.demo((d) => d.notify(id)) ?? this.req('POST', `/welfare/incidents/${id}/notify`, {})
    );
  }

  board(classId: string): Observable<BoardRow[]> {
    return (
      this.demo((d) => d.board(classId)) ??
      this.req('GET', '/welfare/points/board', undefined, { class_id: classId })
    );
  }

  points(classId: string): Observable<PointsEntry[]> {
    return (
      this.demo((d) => d.pointsLog(classId)) ??
      this.req('GET', '/welfare/points', undefined, { class_id: classId })
    );
  }

  award(input: AwardInput): Observable<{ students: number; points: number }> {
    return this.demo((d) => d.award(input)) ?? this.req('POST', '/welfare/points', input);
  }

  removePoints(id: string): Observable<void> {
    return this.demo((d) => d.removePoints(id)) ?? this.req('DELETE', `/welfare/points/${id}`);
  }

  myChildren(): Observable<Child[]> {
    return (
      this.demo((d) => d.myChildren()) ??
      this.req<Child[]>('GET', '/my/homework/children').pipe(map((c) => c ?? []))
    );
  }

  myBehaviour(studentId: string): Observable<Behaviour> {
    return (
      this.demo((d) => d.myBehaviour(studentId)) ??
      this.req('GET', '/my/behaviour', undefined, { student_id: studentId })
    );
  }
}
