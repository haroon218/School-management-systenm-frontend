import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, map, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { cleanParams, type ItemResponse, type ListParams } from '../../../core/http/api.models';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import { TimetableDemoBackend } from './timetable.demo';
import type {
  BellSchedule,
  Candidate,
  ConstraintInput,
  GenerateMode,
  GenerateResult,
  TeacherConstraint,
  Lookups,
  ScheduleInput,
  SectionTimetable,
  SlotInput,
  SubstituteRequest,
  SubstitutionDay,
  Week,
} from './timetable.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

/** Bell schedules, section timetables, teacher/room weeks and substitutions (M09). */
@Injectable({ providedIn: 'root' })
export class TimetableApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: TimetableDemoBackend;

  private demo<T>(fn: (d: TimetableDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new TimetableDemoBackend());
    return defer(() => of(structuredClone(fn(d)) as T)).pipe(delay(300));
  }

  private req<T>(method: string, path: string, body?: unknown, params?: ListParams): Observable<T> {
    return this.http
      .request<ItemResponse<T>>(method, `${this.api}${path}`, {
        body,
        params: params ? cleanParams(params) : undefined,
        context: silent(),
      })
      .pipe(map((r) => r?.data as T));
  }

  lookups(branchId: string, yearId: string): Observable<Lookups> {
    return (
      this.demo((d) => d.lookups(branchId, yearId)) ??
      this.req<Lookups>('GET', '/timetable/lookups', undefined, {
        branch_id: branchId,
        academic_year_id: yearId,
      })
    );
  }

  schedules(branchId: string, yearId: string): Observable<BellSchedule[]> {
    return (
      this.demo((d) => d.listSchedules(branchId, yearId)) ??
      this.req<BellSchedule[]>('GET', '/timetable/bell-schedules', undefined, {
        branch_id: branchId,
        academic_year_id: yearId,
      })
    );
  }

  saveSchedule(id: string | null, input: ScheduleInput): Observable<BellSchedule> {
    return (
      this.demo((d) => d.saveSchedule(id, input)) ??
      (id
        ? this.req<BellSchedule>('PUT', `/timetable/bell-schedules/${id}`, input)
        : this.req<BellSchedule>('POST', '/timetable/bell-schedules', input))
    );
  }

  deleteSchedule(id: string): Observable<void> {
    return (
      this.demo((d) => d.deleteSchedule(id)) ??
      this.req<void>('DELETE', `/timetable/bell-schedules/${id}`)
    );
  }

  section(sectionId: string): Observable<SectionTimetable> {
    return (
      this.demo((d) => d.section(sectionId)) ??
      this.req<SectionTimetable>('GET', `/timetable/sections/${sectionId}`)
    );
  }

  saveDraft(sectionId: string, slots: SlotInput[]): Observable<SectionTimetable> {
    return (
      this.demo((d) => d.saveDraft(sectionId, slots)) ??
      this.req<SectionTimetable>('PUT', `/timetable/sections/${sectionId}/draft`, { slots })
    );
  }

  discardDraft(sectionId: string): Observable<SectionTimetable> {
    return (
      this.demo((d) => d.discardDraft(sectionId)) ??
      this.req<SectionTimetable>('DELETE', `/timetable/sections/${sectionId}/draft`)
    );
  }

  publish(sectionId: string, effectiveFrom?: string): Observable<SectionTimetable> {
    return (
      this.demo((d) => d.publish(sectionId, effectiveFrom)) ??
      this.req<SectionTimetable>('POST', `/timetable/sections/${sectionId}/publish`, {
        effective_from: effectiveFrom,
      })
    );
  }

  teacherWeek(employeeId: string, date?: string): Observable<Week> {
    return (
      this.demo((d) => d.teacherWeek(employeeId, date)) ??
      this.req<Week>('GET', `/timetable/teachers/${employeeId}`, undefined, { date })
    );
  }

  roomWeek(roomId: string, date?: string): Observable<Week> {
    return (
      this.demo((d) => d.roomWeek(roomId, date)) ??
      this.req<Week>('GET', `/timetable/rooms/${roomId}`, undefined, { date })
    );
  }

  substitutionDay(branchId: string, date?: string): Observable<SubstitutionDay> {
    return (
      this.demo((d) => d.substitutionDay(branchId, date)) ??
      this.req<SubstitutionDay>('GET', '/timetable/substitutions', undefined, {
        branch_id: branchId,
        date,
      })
    );
  }

  candidates(slotId: string, date: string): Observable<Candidate[]> {
    return (
      this.demo((d) => d.candidates(slotId, date)) ??
      this.req<Candidate[]>('GET', '/timetable/substitutions/candidates', undefined, {
        slot_id: slotId,
        date,
      })
    );
  }

  substitute(req: SubstituteRequest): Observable<SubstitutionDay> {
    return (
      this.demo((d) => d.substitute(req)) ??
      this.req<SubstitutionDay>('POST', '/timetable/substitutions', req)
    );
  }

  removeSubstitution(id: string): Observable<SubstitutionDay> {
    return (
      this.demo((d) => d.removeSubstitution(id)) ??
      this.req<SubstitutionDay>('DELETE', `/timetable/substitutions/${id}`)
    );
  }

  // ── Teacher limits and generation (5.12) ──────────────────────────────

  teacherConstraints(branchId: string, yearId: string): Observable<TeacherConstraint[]> {
    return (
      this.demo((d) => d.teacherConstraints(branchId, yearId)) ??
      this.req<TeacherConstraint[]>('GET', '/timetable/teacher-constraints', undefined, {
        branch_id: branchId,
        academic_year_id: yearId,
      })
    );
  }

  setTeacherConstraint(employeeId: string, input: ConstraintInput): Observable<TeacherConstraint> {
    return (
      this.demo((d) => d.setTeacherConstraint(employeeId, input)) ??
      this.req<TeacherConstraint>('PUT', `/timetable/teacher-constraints/${employeeId}`, input)
    );
  }

  generate(sectionId: string, mode: GenerateMode): Observable<GenerateResult> {
    return (
      this.demo((d) => d.generate(sectionId, mode)) ??
      this.req<GenerateResult>('POST', `/timetable/sections/${sectionId}/generate`, { mode })
    );
  }
}
