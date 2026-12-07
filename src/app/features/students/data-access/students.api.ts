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
import type { DocumentType } from '../../../core/files/document-types';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import type { ImportRequest, StudentImport } from './import.models';
import type {
  AggregationOption,
  PromoOverview,
  PromoRequest,
  PromoResult,
  PromoStudent,
  PromoSuggestion,
} from './promotion.models';
import { phoneQuery } from '../../../shared/utils/phone';
import { StudentsDemoBackend } from './students.demo';
import type {
  ClassOption,
  GuardianFields,
  GuardianSummary,
  HealthAlert,
  StudentAchievement,
  LinkFlags,
  PortalStatus,
  SectionOption,
  Student,
  StudentCreateRequest,
  StudentFilters,
  StudentProfileInput,
  StudentDocument,
  StudentSummary,
} from './students.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

/** Attendance totals shown on the student profile. */
export interface StudentAttendanceSummary {
  counts: {
    present: number;
    absent: number;
    late: number;
    half_day: number;
    leave: number;
    excused: number;
    total: number;
  };
  percentage: number | null;
}

/** The fee balance shown on the student profile (owed; negative = advance). */
export interface StudentFeeBalance {
  balance_minor: number;
  available_credit_minor: number;
  entries: { due_date?: string | null; balance_minor?: number }[];
}

/** One published result shown on the student profile. */
export interface StudentResultSummary {
  id: string;
  kind: 'exam' | 'aggregation';
  title: string;
  year_name: string;
  class_name: string;
  percentage: number | null;
  grade: string;
  result: string;
  section_rank: number | null;
  published_at: string | null;
}

/** Students, guardians and enrollments (M04), plus the class/section lookups the screens need. */
@Injectable({ providedIn: 'root' })
export class StudentsApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: StudentsDemoBackend;

  private demo<T>(fn: (d: StudentsDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new StudentsDemoBackend());
    return defer(() => of(structuredClone(fn(d)) as T)).pipe(delay(300));
  }

  private fetch<T>(path: string, params: ListParams = {}): Observable<T> {
    return this.http
      .get<ItemResponse<T>>(`${this.api}${path}`, { params: cleanParams(params) })
      .pipe(map((r) => r.data));
  }

  private send<T>(method: string, path: string, body?: unknown): Observable<T> {
    return this.http
      .request<ItemResponse<T> | null>(method, `${this.api}${path}`, { body, context: silent() })
      .pipe(map((r) => r?.data as T));
  }

  // ── Lookups ─────────────────────────────────────────────────────────────
  classes(branchId?: string): Observable<ClassOption[]> {
    return this.demo((d) => d.classes(branchId)) ?? this.fetch('/classes', { branch_id: branchId });
  }

  sections(yearId?: string, branchId?: string): Observable<SectionOption[]> {
    return (
      this.demo((d) => d.sections(yearId, branchId)) ??
      this.fetch('/sections', { academic_year_id: yearId, branch_id: branchId })
    );
  }

  // ── Students ────────────────────────────────────────────────────────────
  list(
    f: Partial<StudentFilters> & { branch_id?: string; academic_year_id?: string },
    page: { limit: number; cursor?: string },
  ): Observable<ListResponse<StudentSummary>> {
    return (
      this.demo((d) => d.list(f, page.limit, page.cursor)) ??
      this.http.get<ListResponse<StudentSummary>>(`${this.api}/students`, {
        params: cleanParams({ ...f, ...(f.q ? { q: phoneQuery(f.q) } : {}), ...page }),
      })
    );
  }

  get(id: string): Observable<Student> {
    return this.demo((d) => d.get(id)) ?? this.fetch(`/students/${id}`);
  }

  create(req: StudentCreateRequest): Observable<Student> {
    return this.demo((d) => d.create(req)) ?? this.send('POST', '/students', req);
  }

  update(id: string, patch: Partial<StudentProfileInput>): Observable<Student> {
    return this.demo((d) => d.update(id, patch)) ?? this.send('PATCH', `/students/${id}`, patch);
  }

  archive(id: string): Observable<void> {
    return this.demo((d) => d.archive(id)) ?? this.send('DELETE', `/students/${id}`);
  }

  enroll(
    id: string,
    req: { academic_year_id: string; class_id: string; section_id?: string; roll_no?: string },
  ): Observable<Student> {
    return (
      this.demo((d) => d.enroll(id, req)) ?? this.send('POST', `/students/${id}/enrollments`, req)
    );
  }

  // ── Documents (D045) ────────────────────────────────────────────────────
  /** Allergies and conditions (D065). Silent: staff without health access still get the banner, but a failure just hides it. */
  healthAlert(id: string): Observable<HealthAlert> {
    return (
      this.demo((d) => d.healthAlert(id)) ??
      this.http
        .get<ItemResponse<HealthAlert>>(`${this.api}/welfare/students/${id}/alert`, {
          context: silent(),
        })
        .pipe(map((r) => r.data))
    );
  }

  /** This year's attendance totals for the profile (from Attendance). Null in demo mode. */
  attendanceSummary(
    id: string,
    academicYearId?: string,
  ): Observable<StudentAttendanceSummary | null> {
    if (this.auth.isDemo()) return of(null);
    return this.http
      .get<ItemResponse<StudentAttendanceSummary>>(`${this.api}/attendance/students/${id}`, {
        params: academicYearId ? { academic_year_id: academicYearId } : {},
        context: silent(),
      })
      .pipe(map((r) => r.data));
  }

  /** What the student's family owes (from Fees). Null in demo mode. */
  feeBalance(id: string): Observable<StudentFeeBalance | null> {
    if (this.auth.isDemo()) return of(null);
    return this.http
      .get<ItemResponse<StudentFeeBalance>>(`${this.api}/fee-ledger/students/${id}`, {
        context: silent(),
      })
      .pipe(map((r) => r.data));
  }

  /** Published results, latest first (from Exams). Null in demo mode. */
  results(id: string): Observable<StudentResultSummary[] | null> {
    if (this.auth.isDemo()) return of(null);
    return this.http
      .get<ItemResponse<StudentResultSummary[]>>(`${this.api}/exams/students/${id}/results`, {
        context: silent(),
      })
      .pipe(map((r) => r.data ?? []));
  }

  achievements(id: string): Observable<StudentAchievement[]> {
    return (
      this.demo((d) => d.achievements(id)) ??
      this.http
        .get<ItemResponse<StudentAchievement[]>>(`${this.api}/achievements`, {
          params: { student_id: id },
          context: silent(),
        })
        .pipe(map((r) => r.data ?? []))
    );
  }

  documents(id: string): Observable<StudentDocument[]> {
    return this.demo((d) => d.documents(id)) ?? this.fetch(`/students/${id}/documents`);
  }

  /** Attaches a completed `student_document` upload (in demo mode `file` stands in for the upload). */
  addDocument(
    id: string,
    type: DocumentType,
    fileId: string,
    file?: { name: string; size: number; type: string },
  ): Observable<StudentDocument> {
    return (
      this.demo((d) => d.addDocument(id, type, fileId, file)) ??
      this.send('POST', `/students/${id}/documents`, { type, file_id: fileId })
    );
  }

  verifyDocument(id: string, docId: string): Observable<StudentDocument> {
    return (
      this.demo((d) => d.verifyDocument(id, docId)) ??
      this.send('POST', `/students/${id}/documents/${docId}/verify`)
    );
  }

  removeDocument(id: string, docId: string): Observable<void> {
    return (
      this.demo((d) => d.removeDocument(id, docId)) ??
      this.send('DELETE', `/students/${id}/documents/${docId}`)
    );
  }

  /** Changes section/roll of an active enrollment ("" clears). */
  placement(enrollmentId: string, sectionId: string, rollNo: string): Observable<Student> {
    return (
      this.demo((d) => d.placement(enrollmentId, sectionId || null, rollNo || null)) ??
      this.send('PATCH', `/enrollments/${enrollmentId}`, { section_id: sectionId, roll_no: rollNo })
    );
  }

  // ── Guardians ───────────────────────────────────────────────────────────
  searchGuardians(q: string): Observable<GuardianSummary[]> {
    return (
      this.demo((d) => d.searchGuardians(q)) ??
      this.http
        .get<ItemResponse<GuardianSummary[]>>(`${this.api}/guardians`, {
          params: cleanParams({ q: phoneQuery(q) }),
          context: silent(),
        })
        .pipe(map((r) => r.data))
    );
  }

  createGuardian(f: GuardianFields): Observable<GuardianSummary> {
    return this.demo((d) => d.createGuardian(f)) ?? this.send('POST', '/guardians', f);
  }

  linkGuardian(studentId: string, guardianId: string, flags: LinkFlags): Observable<Student> {
    return (
      this.demo((d) => d.linkGuardian(studentId, guardianId, flags)) ??
      this.send('PUT', `/students/${studentId}/guardians/${guardianId}`, flags)
    );
  }

  unlinkGuardian(studentId: string, guardianId: string): Observable<void> {
    return (
      this.demo((d) => d.unlinkGuardian(studentId, guardianId)) ??
      this.send('DELETE', `/students/${studentId}/guardians/${guardianId}`)
    );
  }

  /** Emails the guardian a parent-portal invite (or re-sends it) → their portal status. */
  invitePortal(guardianId: string): Observable<PortalStatus> {
    return (
      this.demo((d) => d.invitePortal(guardianId)) ??
      this.send<{ portal_status: PortalStatus }>(
        'POST',
        `/guardians/${guardianId}/portal-invite`,
      ).pipe(map((g) => g.portal_status))
    );
  }

  // ── CSV import ───────────────────────────────────────────────────────────
  imports(): Observable<StudentImport[]> {
    return this.demo((d) => d.listImports()) ?? this.fetch('/students/imports');
  }

  startImport(req: ImportRequest): Observable<StudentImport> {
    return this.demo((d) => d.createImport(req)) ?? this.send('POST', '/students/imports', req);
  }

  getImport(id: string): Observable<StudentImport> {
    return (
      this.demo((d) => d.getImport(id)) ??
      this.http
        .get<ItemResponse<StudentImport>>(`${this.api}/students/imports/${id}`, {
          context: silent(),
        })
        .pipe(map((r) => r.data))
    );
  }

  commitImport(id: string, skipInvalid: boolean): Observable<StudentImport> {
    return (
      this.demo((d) => d.commitImport(id, skipInvalid)) ??
      this.send('POST', `/students/imports/${id}/commit`, { skip_invalid: skipInvalid })
    );
  }

  // ── Year-end promotion (M04, D041) ──────────────────────────────────────
  promotionOverview(fromYearId: string, toYearId: string): Observable<PromoOverview> {
    return (
      this.demo((d) => d.promotionOverview(fromYearId, toYearId)) ??
      this.http
        .get<ItemResponse<PromoOverview>>(`${this.api}/promotions`, {
          params: cleanParams({ from_year_id: fromYearId, to_year_id: toYearId }),
          context: silent(),
        })
        .pipe(map((r) => r.data))
    );
  }

  promotionRoster(
    fromYearId: string,
    toYearId: string,
    classId: string,
  ): Observable<PromoStudent[]> {
    return (
      this.demo((d) => d.promotionRoster(fromYearId, toYearId, classId)) ??
      this.http
        .get<ItemResponse<{ items: PromoStudent[] }>>(`${this.api}/promotions/roster`, {
          params: cleanParams({
            from_year_id: fromYearId,
            to_year_id: toYearId,
            class_id: classId,
          }),
          context: silent(),
        })
        .pipe(map((r) => r.data.items))
    );
  }

  applyPromotion(req: PromoRequest): Observable<PromoResult> {
    return this.demo((d) => d.applyPromotion(req)) ?? this.send('POST', '/promotions', req);
  }

  /** Exam aggregations of the year (for result-based suggestions; needs exams results access). */
  aggregations(branchId: string, yearId: string): Observable<AggregationOption[]> {
    return (
      this.demo((d) => d.aggregations(yearId)) ??
      this.http
        .get<ItemResponse<{ items: AggregationOption[] }>>(`${this.api}/exams/aggregations`, {
          params: cleanParams({ branch_id: branchId, academic_year_id: yearId }),
          context: silent(),
        })
        .pipe(map((r) => r.data.items.filter((a) => a.status !== 'draft')))
    );
  }

  promotionSuggestions(aggregationId: string): Observable<PromoSuggestion[]> {
    return (
      this.demo((d) => d.promotionSuggestions(aggregationId)) ??
      this.http
        .get<ItemResponse<PromoSuggestion[]>>(
          `${this.api}/exams/aggregations/${aggregationId}/promotion`,
          {
            context: silent(),
          },
        )
        .pipe(map((r) => r.data))
    );
  }
}
