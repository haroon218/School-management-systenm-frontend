import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, map, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { cleanParams, type ItemResponse, type ListParams } from '../../../core/http/api.models';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import { ExamsDemoBackend } from './exams.demo';
import type {
  AssessmentType,
  ExamDetail,
  ExamInput,
  ExamStatus,
  ExamSummary,
  GradingScale,
  Lookups,
  MarkEntry,
  MarkSheet,
  PaperInput,
  ScaleInput,
  SheetProgress,
  TypeInput,
} from './exams.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

/** Exams, date sheets, grading setup and marks entry (M10, 2.3). */
@Injectable({ providedIn: 'root' })
export class ExamsApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: ExamsDemoBackend;

  private demo<T>(fn: (d: ExamsDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new ExamsDemoBackend());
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
      this.req<Lookups>('GET', '/exams/lookups', undefined, {
        branch_id: branchId,
        academic_year_id: yearId,
      })
    );
  }

  scales(): Observable<GradingScale[]> {
    return (
      this.demo((d) => d.listScales()) ?? this.req<GradingScale[]>('GET', '/exams/grading-scales')
    );
  }

  saveScale(id: string | null, input: ScaleInput): Observable<GradingScale> {
    return (
      this.demo((d) => d.saveScale(id, input)) ??
      (id
        ? this.req<GradingScale>('PUT', `/exams/grading-scales/${id}`, input)
        : this.req<GradingScale>('POST', '/exams/grading-scales', input))
    );
  }

  deleteScale(id: string): Observable<void> {
    return (
      this.demo((d) => d.deleteScale(id)) ?? this.req<void>('DELETE', `/exams/grading-scales/${id}`)
    );
  }

  types(): Observable<AssessmentType[]> {
    return (
      this.demo((d) => d.listTypes()) ??
      this.req<AssessmentType[]>('GET', '/exams/assessment-types')
    );
  }

  saveType(id: string | null, input: TypeInput): Observable<AssessmentType> {
    return (
      this.demo((d) => d.saveType(id, input)) ??
      (id
        ? this.req<AssessmentType>('PUT', `/exams/assessment-types/${id}`, input)
        : this.req<AssessmentType>('POST', '/exams/assessment-types', input))
    );
  }

  deleteType(id: string): Observable<void> {
    return (
      this.demo((d) => d.deleteType(id)) ??
      this.req<void>('DELETE', `/exams/assessment-types/${id}`)
    );
  }

  list(branchId: string, yearId: string, status?: string): Observable<ExamSummary[]> {
    return (
      this.demo((d) => d.list(branchId, yearId, status)) ??
      this.req<ExamSummary[]>('GET', '/exams', undefined, {
        branch_id: branchId,
        academic_year_id: yearId,
        status,
      })
    );
  }

  get(id: string): Observable<ExamDetail> {
    return this.demo((d) => d.get(id)) ?? this.req<ExamDetail>('GET', `/exams/${id}`);
  }

  create(input: ExamInput): Observable<ExamDetail> {
    return this.demo((d) => d.create(input)) ?? this.req<ExamDetail>('POST', '/exams', input);
  }

  update(id: string, input: ExamInput): Observable<ExamDetail> {
    return (
      this.demo((d) => d.update(id, input)) ?? this.req<ExamDetail>('PUT', `/exams/${id}`, input)
    );
  }

  remove(id: string): Observable<void> {
    return this.demo((d) => d.remove(id)) ?? this.req<void>('DELETE', `/exams/${id}`);
  }

  setStatus(id: string, status: ExamStatus): Observable<ExamDetail> {
    return (
      this.demo((d) => d.setStatus(id, status)) ??
      this.req<ExamDetail>('POST', `/exams/${id}/status`, { status })
    );
  }

  savePapers(id: string, papers: PaperInput[]): Observable<ExamDetail> {
    return (
      this.demo((d) => d.savePapers(id, papers)) ??
      this.req<ExamDetail>('PUT', `/exams/${id}/papers`, { papers })
    );
  }

  approveAll(id: string): Observable<ExamDetail> {
    return (
      this.demo((d) => d.approveAll(id)) ?? this.req<ExamDetail>('POST', `/exams/${id}/approve-all`)
    );
  }

  sheets(branchId: string, yearId: string, mine: boolean): Observable<SheetProgress[]> {
    return (
      this.demo((d) => d.sheets(branchId, yearId, mine)) ??
      this.req<SheetProgress[]>('GET', '/exams/mark-sheets', undefined, {
        branch_id: branchId,
        academic_year_id: yearId,
        mine: mine ? 'true' : undefined,
      })
    );
  }

  sheet(paperId: string, sectionId: string): Observable<MarkSheet> {
    return (
      this.demo((d) => d.sheet(paperId, sectionId)) ??
      this.req<MarkSheet>('GET', `/exams/papers/${paperId}/sections/${sectionId}`)
    );
  }

  saveMarks(
    paperId: string,
    sectionId: string,
    records: MarkEntry[],
    submit = false,
  ): Observable<MarkSheet> {
    return (
      this.demo((d) => d.saveMarks(paperId, sectionId, records, submit)) ??
      this.req<MarkSheet>('PUT', `/exams/papers/${paperId}/sections/${sectionId}`, {
        records,
        submit,
      })
    );
  }

  submit(paperId: string, sectionId: string): Observable<MarkSheet> {
    return (
      this.demo((d) => d.submit(paperId, sectionId)) ??
      this.req<MarkSheet>('POST', `/exams/papers/${paperId}/sections/${sectionId}/submit`)
    );
  }

  approve(paperId: string, sectionId: string): Observable<MarkSheet> {
    return (
      this.demo((d) => d.approve(paperId, sectionId)) ??
      this.req<MarkSheet>('POST', `/exams/papers/${paperId}/sections/${sectionId}/approve`)
    );
  }

  returnSheet(paperId: string, sectionId: string, reason: string): Observable<MarkSheet> {
    return (
      this.demo((d) => d.returnSheet(paperId, sectionId, reason)) ??
      this.req<MarkSheet>('POST', `/exams/papers/${paperId}/sections/${sectionId}/return`, {
        reason,
      })
    );
  }
}
