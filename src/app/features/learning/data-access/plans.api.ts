import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, map, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { cleanParams, type ItemResponse, type ListParams } from '../../../core/http/api.models';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import type { Target } from './homework.models';
import { PlansDemoBackend } from './plans.demo';
import type {
  Coverage,
  LessonPlan,
  LessonPlanInput,
  LessonPlanSummary,
  PlanFilter,
  PlanStatus,
  Syllabus,
  SyllabusUnit,
  UnitInput,
} from './plans.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

/** Syllabus, coverage and lesson plans (M11, D058). */
@Injectable({ providedIn: 'root' })
export class PlansApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: PlansDemoBackend;

  private demo<T>(fn: (d: PlansDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new PlansDemoBackend());
    return defer(() => of(structuredClone(fn(d)) as T)).pipe(delay(250));
  }

  private req<T>(method: string, path: string, body?: unknown, params?: object): Observable<T> {
    return this.http
      .request<ItemResponse<T>>(method, `${this.api}${path}`, {
        body,
        params: params ? cleanParams(params as ListParams) : undefined,
        context: silent(),
      })
      .pipe(map((r) => r.data));
  }

  targets(): Observable<Target[]> {
    return this.demo((d) => d.targets()) ?? this.req('GET', '/lesson-plans/lookups');
  }

  // ---- syllabus ----

  syllabus(classId: string, subjectId: string, sectionId?: string): Observable<Syllabus> {
    return (
      this.demo((d) => d.syllabus(classId, subjectId, sectionId)) ??
      this.req('GET', '/syllabus', undefined, {
        class_id: classId,
        subject_id: subjectId,
        section_id: sectionId,
      })
    );
  }

  coverage(
    f: { class_id?: string; section_id?: string; subject_id?: string } = {},
  ): Observable<Coverage[]> {
    return this.demo((d) => d.coverage(f)) ?? this.req('GET', '/syllabus/coverage', undefined, f);
  }

  addUnit(input: UnitInput): Observable<SyllabusUnit> {
    return this.demo((d) => d.addUnit(input)) ?? this.req('POST', '/syllabus/units', input);
  }

  updateUnit(id: string, title: string, plannedPeriods: number | null): Observable<SyllabusUnit> {
    return (
      this.demo((d) => d.updateUnit(id, title, plannedPeriods)) ??
      this.req('PUT', `/syllabus/units/${id}`, { title, planned_periods: plannedPeriods })
    );
  }

  removeUnit(id: string): Observable<void> {
    return this.demo((d) => d.removeUnit(id)) ?? this.req('DELETE', `/syllabus/units/${id}`);
  }

  /** Moves a unit (or topic) one place up or down among its siblings. */
  moveUnit(s: Syllabus, unit: SyllabusUnit, by: -1 | 1): Observable<unknown> {
    const siblings = unit.parent_id
      ? (s.units.find((u) => u.id === unit.parent_id)?.topics ?? [])
      : s.units;
    const ids = siblings.map((u) => u.id);
    const i = ids.indexOf(unit.id);
    const j = i + by;
    if (i < 0 || j < 0 || j >= ids.length) return of(null);
    [ids[i], ids[j]] = [ids[j], ids[i]];
    return (
      this.demo((d) => d.moveUnit(unit.id, by)) ??
      this.req('PUT', '/syllabus/order', {
        class_id: s.class_id,
        subject_id: s.subject_id,
        parent_id: unit.parent_id ?? undefined,
        ids,
      })
    );
  }

  copy(classId: string, subjectId: string): Observable<Syllabus> {
    return (
      this.demo((d) => d.copy(classId, subjectId)) ??
      this.req('POST', '/syllabus/copy', { class_id: classId, subject_id: subjectId })
    );
  }

  // ---- lesson plans ----

  plans(f: PlanFilter): Observable<LessonPlanSummary[]> {
    return this.demo((d) => d.planList(f)) ?? this.req('GET', '/lesson-plans', undefined, f);
  }

  plan(id: string): Observable<LessonPlan> {
    return this.demo((d) => d.plan(id)) ?? this.req('GET', `/lesson-plans/${id}`);
  }

  savePlan(id: string | null, input: LessonPlanInput): Observable<LessonPlan> {
    return (
      this.demo((d) => d.savePlan(id, input)) ??
      (id
        ? this.req('PUT', `/lesson-plans/${id}`, input)
        : this.req('POST', '/lesson-plans', input))
    );
  }

  setStatus(id: string, status: PlanStatus, reflection?: string): Observable<LessonPlan> {
    return (
      this.demo((d) => d.setStatus(id, status, reflection)) ??
      this.req('PUT', `/lesson-plans/${id}/status`, { status, reflection })
    );
  }

  removePlan(id: string): Observable<void> {
    return this.demo((d) => d.removePlan(id)) ?? this.req('DELETE', `/lesson-plans/${id}`);
  }
}
