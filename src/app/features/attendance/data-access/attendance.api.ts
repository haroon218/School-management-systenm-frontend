import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, map, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { cleanParams, type ItemResponse, type ListParams } from '../../../core/http/api.models';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import { AttendanceDemoBackend } from './attendance.demo';
import type {
  Daily,
  MarkRequest,
  Register,
  SectionDay,
  StaffDay,
  StaffMarkRequest,
  StudentAttendance,
} from './attendance.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

/** Student registers, summaries and staff attendance (M08). */
@Injectable({ providedIn: 'root' })
export class AttendanceApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: AttendanceDemoBackend;

  private demo<T>(fn: (d: AttendanceDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new AttendanceDemoBackend());
    return defer(() => of(structuredClone(fn(d)) as T)).pipe(delay(300));
  }

  private get<T>(path: string, params?: ListParams): Observable<T> {
    return this.http
      .get<ItemResponse<T>>(`${this.api}${path}`, {
        params: params ? cleanParams(params) : undefined,
        context: silent(),
      })
      .pipe(map((r) => r.data));
  }

  private put<T>(path: string, body: unknown): Observable<T> {
    return this.http
      .put<ItemResponse<T>>(`${this.api}${path}`, body, { context: silent() })
      .pipe(map((r) => r.data));
  }

  /** Every section of a branch on a date (default today) with whether its register is taken. */
  daily(branchId: string, date?: string): Observable<Daily> {
    return (
      this.demo((d) => d.daily(branchId, date)) ??
      this.get<Daily>('/attendance/daily', { branch_id: branchId, date })
    );
  }

  sectionDay(sectionId: string, date?: string, periodId?: string): Observable<SectionDay> {
    return (
      this.demo((d) => d.sectionDay(sectionId, date)) ??
      this.get<SectionDay>(`/attendance/sections/${sectionId}`, { date, period_id: periodId })
    );
  }

  mark(sectionId: string, req: MarkRequest): Observable<SectionDay> {
    return (
      this.demo((d) => d.mark(sectionId, req)) ??
      this.put<SectionDay>(`/attendance/sections/${sectionId}`, req)
    );
  }

  register(sectionId: string, month: string): Observable<Register> {
    return (
      this.demo((d) => d.register(sectionId, month)) ??
      this.get<Register>(`/attendance/sections/${sectionId}/register`, { month })
    );
  }

  student(studentId: string, academicYearId?: string): Observable<StudentAttendance> {
    return (
      this.demo((d) => d.student(studentId, academicYearId)) ??
      this.get<StudentAttendance>(`/attendance/students/${studentId}`, {
        academic_year_id: academicYearId,
      })
    );
  }

  staffDay(branchId: string, date?: string): Observable<StaffDay> {
    return (
      this.demo((d) => d.staffDay(branchId, date)) ??
      this.get<StaffDay>('/staff-attendance', { branch_id: branchId, date })
    );
  }

  markStaff(req: StaffMarkRequest): Observable<StaffDay> {
    return this.demo((d) => d.markStaff(req)) ?? this.put<StaffDay>('/staff-attendance', req);
  }
}
