import type { AggKind, CumulativeList, Transcript } from './cumulative.models';
import type {
  Recheck,
  RecheckList,
  RecheckQuery,
  RecheckResolveInput,
  RecheckWindow,
} from './recheck.models';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, defer, delay, map, of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { cleanParams, type ItemResponse, type ListParams } from '../../../core/http/api.models';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import { ExamsDemoBackend } from './exams.demo';
import { markTemplateCsv } from './exams.models';
import type { AdmitCards, AdmitFilter, AdmitVerification } from './admit.models';
import type { CandidateInput, CandidateList } from './reexam.models';
import type { Analysis, AnalysisFilter } from './analysis.models';
import type {
  DateSheetCheck,
  Roster,
  Seating,
  SeatingOptions,
  SeatingRoomInput,
} from './seating.models';
import type {
  AssessmentType,
  ExamDetail,
  ExamInput,
  ExamStatus,
  ExamSummary,
  GradingScale,
  ImportPreview,
  Lookups,
  MarkEntry,
  MarkSheet,
  Moderation,
  ModerationInput,
  ModerationResult,
  PaperInput,
  ScaleInput,
  SheetProgress,
  TypeInput,
} from './exams.models';
import type {
  Aggregation,
  AggregationInput,
  AggregationList,
  CoRecord,
  CoSheet,
  PromotionSuggestion,
  RemarksInput,
  ReportCard,
  ResultAction,
  ResultSheet,
  StudentResult,
} from './results.models';
import type { IdName, RuleSet, RuleSetInput } from './rules.models';
import {
  type ChapterCount,
  type Generated,
  type GenerateInput,
  type QPaper,
  type QPaperInput,
  type QPaperSummary,
  type Question,
  type QuestionFilter,
  type QuestionInput,
  type QuestionList,
  questionPayload,
} from './questions.models';
import {
  type BankRemark,
  type BankRemarkInput,
  type BulkRemarkRow,
  type Layout,
  type LayoutInput,
  layoutPayload,
} from './cards.models';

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

  ruleSets(): Observable<RuleSet[]> {
    return this.demo((d) => d.listRuleSets()) ?? this.req<RuleSet[]>('GET', '/exams/result-rules');
  }

  saveRuleSet(id: string | null, input: RuleSetInput): Observable<RuleSet> {
    return (
      this.demo((d) => d.saveRuleSet(id, input)) ??
      (id
        ? this.req<RuleSet>('PUT', `/exams/result-rules/${id}`, input)
        : this.req<RuleSet>('POST', '/exams/result-rules', input))
    );
  }

  deleteRuleSet(id: string): Observable<void> {
    return (
      this.demo((d) => d.deleteRuleSet(id)) ?? this.req<void>('DELETE', `/exams/result-rules/${id}`)
    );
  }

  /** Class levels and subjects for the rule set picker (school-wide). */
  // ── Report card designer (E7) ──

  layouts(): Observable<Layout[]> {
    return (
      this.demo((d) => d.listLayouts()) ?? this.req<Layout[]>('GET', '/exams/report-card-layouts')
    );
  }

  saveLayout(id: string | null, input: LayoutInput): Observable<Layout> {
    const body = layoutPayload(input);
    return (
      this.demo((d) => d.saveLayout(id, body)) ??
      (id
        ? this.req<Layout>('PUT', `/exams/report-card-layouts/${id}`, body)
        : this.req<Layout>('POST', '/exams/report-card-layouts', body))
    );
  }

  deleteLayout(id: string): Observable<void> {
    return (
      this.demo((d) => d.deleteLayout(id)) ??
      this.req<void>('DELETE', `/exams/report-card-layouts/${id}`)
    );
  }

  remarkBank(): Observable<BankRemark[]> {
    return this.demo((d) => d.remarkBank()) ?? this.req<BankRemark[]>('GET', '/exams/remark-bank');
  }

  saveBankRemark(id: string | null, input: BankRemarkInput): Observable<BankRemark> {
    const body = { ...input, body: input.body.trim() };
    return (
      this.demo((d) => d.saveBankRemark(id, body)) ??
      (id
        ? this.req<BankRemark>('PUT', `/exams/remark-bank/${id}`, body)
        : this.req<BankRemark>('POST', '/exams/remark-bank', body))
    );
  }

  deleteBankRemark(id: string): Observable<void> {
    return (
      this.demo((d) => d.deleteBankRemark(id)) ??
      this.req<void>('DELETE', `/exams/remark-bank/${id}`)
    );
  }

  /** Many results' remarks at once (all or none). */
  bulkRemarks(items: BulkRemarkRow[]): Observable<{ updated: number }> {
    return (
      this.demo((d) => d.bulkRemarks(items)) ??
      this.req<{ updated: number }>('PUT', '/exams/results/remarks', { items })
    );
  }

  /** The date printed on an exam's or aggregation's report cards (null = the publish date). */
  setIssueDate(
    source: 'exam' | 'aggregation',
    id: string,
    date: string | null,
  ): Observable<{ issue_date: string | null }> {
    const path =
      source === 'exam'
        ? `/exams/${id}/report-cards/issue-date`
        : `/exams/aggregations/${id}/report-cards/issue-date`;
    return (
      this.demo((d) => d.setIssueDate(id, date)) ??
      this.req<{ issue_date: string | null }>('PUT', path, { issue_date: date })
    );
  }

  // ── Recheck requests (E9) ──

  /** Opens, moves or closes (until = null) an exam's recheck window. */
  setRecheckWindow(
    examId: string,
    until: string | null,
    feeMinor: number,
  ): Observable<RecheckWindow> {
    return (
      this.demo((d) => d.setRecheckWindow(examId, until, feeMinor)) ??
      this.req<RecheckWindow>('PUT', `/exams/${examId}/recheck-settings`, {
        recheck_until: until,
        fee_minor: feeMinor,
      })
    );
  }

  rechecks(q: RecheckQuery = {}): Observable<RecheckList> {
    return (
      this.demo((d) => d.rc.list(q)) ??
      this.req<RecheckList>('GET', '/exams/rechecks', undefined, { ...q })
    );
  }

  reviewRecheck(id: string): Observable<Recheck> {
    return (
      this.demo((d) => d.rc.review(id)) ?? this.req<Recheck>('POST', `/exams/rechecks/${id}/review`)
    );
  }

  resolveRecheck(id: string, body: RecheckResolveInput): Observable<Recheck> {
    return (
      this.demo((d) => d.rc.resolve(id, body)) ??
      this.req<Recheck>('POST', `/exams/rechecks/${id}/resolve`, body)
    );
  }

  // ── Question bank and papers (E8) ──

  questions(f: QuestionFilter = {}): Observable<QuestionList> {
    return (
      this.demo((d) => d.qb.list(f)) ??
      this.req<QuestionList>('GET', '/exams/questions', undefined, { ...f })
    );
  }

  chapters(subjectId: string, levelId: string | null = null): Observable<ChapterCount[]> {
    return (
      this.demo((d) => d.qb.chapters(subjectId, levelId)) ??
      this.req<ChapterCount[]>('GET', '/exams/questions/chapters', undefined, {
        subject_id: subjectId,
        class_level_id: levelId ?? undefined,
      })
    );
  }

  saveQuestion(id: string | null, input: QuestionInput): Observable<Question> {
    const body = questionPayload(input);
    return (
      this.demo((d) => d.qb.save(id, body)) ??
      (id
        ? this.req<Question>('PUT', `/exams/questions/${id}`, body)
        : this.req<Question>('POST', '/exams/questions', body))
    );
  }

  /** Deletes a question, or archives it when a saved paper uses it. */
  deleteQuestion(id: string): Observable<{ outcome: 'deleted' | 'archived' }> {
    return (
      this.demo((d) => d.qb.remove(id)) ??
      this.req<{ outcome: 'deleted' | 'archived' }>('DELETE', `/exams/questions/${id}`)
    );
  }

  questionPapers(subjectId?: string): Observable<QPaperSummary[]> {
    return (
      this.demo((d) => d.qb.listPapers(subjectId)) ??
      this.req<QPaperSummary[]>('GET', '/exams/question-papers', undefined, {
        subject_id: subjectId,
      })
    );
  }

  /** Draws a paper from the bank by blueprint; nothing is saved. */
  generatePaper(input: GenerateInput): Observable<Generated> {
    return (
      this.demo((d) => d.qb.generate(input)) ??
      this.req<Generated>('POST', '/exams/question-papers/generate', input)
    );
  }

  questionPaper(id: string): Observable<QPaper> {
    return (
      this.demo((d) => d.qb.paper(id)) ?? this.req<QPaper>('GET', `/exams/question-papers/${id}`)
    );
  }

  saveQuestionPaper(id: string | null, input: QPaperInput): Observable<QPaper> {
    return (
      this.demo((d) => d.qb.savePaper(id, input)) ??
      (id
        ? this.req<QPaper>('PUT', `/exams/question-papers/${id}`, input)
        : this.req<QPaper>('POST', '/exams/question-papers', input))
    );
  }

  deleteQuestionPaper(id: string): Observable<void> {
    return (
      this.demo((d) => d.qb.deletePaper(id)) ??
      this.req<void>('DELETE', `/exams/question-papers/${id}`)
    );
  }

  /** The paper or its answer key as PDF. */
  questionPaperPdf(id: string, answers: boolean): Observable<Blob> {
    if (this.auth.isDemo()) {
      const detail = 'PDF downloads aren’t set up on this server — use Print instead.';
      return throwError(
        () =>
          new HttpErrorResponse({
            status: 503,
            error: { type: '', title: detail, status: 503, code: 'pdf_unavailable', detail },
          }),
      ).pipe(delay(300));
    }
    return this.http
      .get(`${this.api}/exams/question-papers/${id}/paper.pdf`, {
        params: answers ? { answers: 'true' } : {},
        responseType: 'blob',
        context: silent(),
      })
      .pipe(catchError(blobProblem));
  }

  classLevels(): Observable<IdName[]> {
    return this.demo((d) => d.classLevels()) ?? this.req<IdName[]>('GET', '/class-levels');
  }

  subjects(): Observable<IdName[]> {
    return this.demo((d) => d.subjectList()) ?? this.req<IdName[]>('GET', '/subjects');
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

  // ── Date sheet checks, seating and invigilation (E3) ──

  dateSheetChecks(id: string): Observable<DateSheetCheck[]> {
    return (
      this.demo((d) => d.dateSheetChecks(id)) ??
      this.req<DateSheetCheck[]>('GET', `/exams/${id}/date-sheet/checks`)
    );
  }

  /** Re-sends the date sheet to families (once a day). */
  notifyDateSheet(id: string): Observable<{ students: number }> {
    return (
      this.demo((d) => d.notifyDateSheet(id)) ??
      this.req<{ students: number }>('POST', `/exams/${id}/date-sheet/notify`)
    );
  }

  seating(id: string): Observable<Seating> {
    return this.demo((d) => d.seating(id)) ?? this.req<Seating>('GET', `/exams/${id}/seating`);
  }

  saveSeatingRooms(id: string, rooms: SeatingRoomInput[]): Observable<Seating> {
    return (
      this.demo((d) => d.saveSeatingRooms(id, rooms)) ??
      this.req<Seating>('PUT', `/exams/${id}/seating/rooms`, { rooms })
    );
  }

  generateSeating(id: string, options: SeatingOptions): Observable<Seating> {
    return (
      this.demo((d) => d.generateSeating(id, options)) ??
      this.req<Seating>('POST', `/exams/${id}/seating/generate`, options)
    );
  }

  clearSeating(id: string): Observable<Seating> {
    return (
      this.demo((d) => d.clearSeating(id)) ?? this.req<Seating>('DELETE', `/exams/${id}/seating`)
    );
  }

  invigilation(id: string): Observable<Roster> {
    return (
      this.demo((d) => d.invigilation(id)) ?? this.req<Roster>('GET', `/exams/${id}/invigilation`)
    );
  }

  autoInvigilate(id: string, staffIds: string[], perRoom: number): Observable<Roster> {
    return (
      this.demo((d) => d.autoInvigilate(id, staffIds, perRoom)) ??
      this.req<Roster>('POST', `/exams/${id}/invigilation/auto`, {
        staff_ids: staffIds,
        per_room: perRoom,
      })
    );
  }

  // ── Mark entry controls (E2) ──

  requestUnlock(paperId: string, sectionId: string, reason: string): Observable<MarkSheet> {
    return (
      this.demo((d) => d.requestUnlock(paperId, sectionId, reason)) ??
      this.req<MarkSheet>('POST', `/exams/papers/${paperId}/sections/${sectionId}/unlock-request`, {
        reason,
      })
    );
  }

  declineUnlock(paperId: string, sectionId: string, note: string): Observable<MarkSheet> {
    return (
      this.demo((d) => d.declineUnlock(paperId, sectionId, note)) ??
      this.req<MarkSheet>(
        'POST',
        `/exams/papers/${paperId}/sections/${sectionId}/unlock-request/decline`,
        { note },
      )
    );
  }

  /** Nudges every teacher whose sheets for this exam are still open. */
  remind(examId: string): Observable<{ reminded: number }> {
    return (
      this.demo((d) => d.remind(examId)) ??
      this.req<{ reminded: number }>('POST', `/exams/${examId}/marks-reminders`)
    );
  }

  moderations(paperId: string): Observable<Moderation[]> {
    return (
      this.demo((d) => d.moderations(paperId)) ??
      this.req<Moderation[]>('GET', `/exams/papers/${paperId}/moderations`)
    );
  }

  /** preview=true only reports what would change. */
  moderate(
    paperId: string,
    input: ModerationInput,
    preview: boolean,
  ): Observable<ModerationResult> {
    return (
      this.demo((d) => d.moderate(paperId, input, !preview)) ??
      this.req<ModerationResult>(
        'POST',
        `/exams/papers/${paperId}/moderations${preview ? '?preview=true' : ''}`,
        input,
      )
    );
  }

  undoModeration(paperId: string): Observable<ModerationResult> {
    return (
      this.demo((d) => d.undoModeration(paperId)) ??
      this.req<ModerationResult>('POST', `/exams/papers/${paperId}/moderations/undo`)
    );
  }

  /** Reads a CSV/.xlsx file into entries; nothing is saved. The demo reads CSV only. */
  importMarks(paperId: string, sectionId: string, file: File): Observable<ImportPreview> {
    if (this.auth.isDemo()) {
      const d = (this.demoBackend ??= new ExamsDemoBackend());
      return defer(async () => {
        if (/\.xlsx$/i.test(file.name)) {
          throw new HttpErrorResponse({
            status: 422,
            error: {
              detail: 'The demo reads CSV files only. Save the sheet as CSV and try again.',
            },
          });
        }
        return structuredClone(d.importMarks(paperId, sectionId, await file.text()));
      });
    }
    const type = /\.xlsx$/i.test(file.name)
      ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      : 'text/csv';
    return this.http
      .post<ItemResponse<ImportPreview>>(
        `${this.api}/exams/papers/${paperId}/sections/${sectionId}/import`,
        file,
        { headers: { 'Content-Type': type }, context: silent() },
      )
      .pipe(map((r) => r.data));
  }

  /** The sheet's roster as a file to fill in. */
  markTemplate(sheet: MarkSheet, format: 'csv' | 'xlsx'): Observable<Blob> {
    if (this.auth.isDemo()) {
      return of(new Blob([markTemplateCsv(sheet)], { type: 'text/csv' }));
    }
    return this.http.get(
      `${this.api}/exams/papers/${sheet.paper.id}/sections/${sheet.section.id}/template.${format}`,
      { responseType: 'blob', context: silent() },
    );
  }

  // ── Results (2.4) ──

  analysis(id: string, f: AnalysisFilter = {}): Observable<Analysis> {
    return (
      this.demo((d) => d.analysis(id, f)) ??
      this.req<Analysis>('GET', `/exams/${id}/analysis`, undefined, { ...f })
    );
  }

  examResults(id: string, classId?: string, sectionId?: string): Observable<ResultSheet> {
    return (
      this.demo((d) => d.examResults(id, classId, sectionId)) ??
      this.req<ResultSheet>('GET', `/exams/${id}/results`, undefined, {
        class_id: classId,
        section_id: sectionId,
      })
    );
  }

  examAction(id: string, action: ResultAction): Observable<ResultSheet> {
    return (
      this.demo((d) => (action === 'compute' ? d.computeExam(id) : d.examAction(id, action))) ??
      this.req<ResultSheet>('POST', `/exams/${id}/results/${action}`)
    );
  }

  result(id: string): Observable<StudentResult> {
    return this.demo((d) => d.result(id)) ?? this.req<StudentResult>('GET', `/exams/results/${id}`);
  }

  setRemarks(id: string, input: RemarksInput): Observable<StudentResult> {
    return (
      this.demo((d) => d.setRemarks(id, input)) ??
      this.req<StudentResult>('PUT', `/exams/results/${id}/remarks`, input)
    );
  }

  aggregations(branchId: string, yearId: string): Observable<AggregationList> {
    return (
      this.demo((d) => d.aggregations(branchId, yearId)) ??
      this.req<AggregationList>('GET', '/exams/aggregations', undefined, {
        branch_id: branchId,
        academic_year_id: yearId,
      })
    );
  }

  saveAggregation(id: string | null, input: AggregationInput): Observable<Aggregation> {
    return (
      this.demo((d) => d.saveAggregation(id, input)) ??
      (id
        ? this.req<Aggregation>('PUT', `/exams/aggregations/${id}`, input)
        : this.req<Aggregation>('POST', '/exams/aggregations', input))
    );
  }

  deleteAggregation(id: string): Observable<void> {
    return (
      this.demo((d) => d.deleteAggregation(id)) ??
      this.req<void>('DELETE', `/exams/aggregations/${id}`)
    );
  }

  /** Mark a combined result as a term, year or other result (E10); allowed in any status. */
  setAggregationKind(id: string, kind: AggKind): Observable<Aggregation> {
    return (
      this.demo((d) => d.setAggregationKind(id, kind)) ??
      this.req<Aggregation>('PUT', `/exams/aggregations/${id}/kind`, { kind })
    );
  }

  /** A student's results across years with year figures, cumulative % and CGPA (E10). */
  transcript(studentId: string): Observable<Transcript> {
    return (
      this.demo((d) => d.transcript(studentId)) ??
      this.req<Transcript>('GET', `/exams/students/${studentId}/transcript`)
    );
  }

  /** The transcript as PDF (the demo answers like a server without a PDF renderer). */
  transcriptPdf(studentId: string): Observable<Blob> {
    if (this.auth.isDemo()) {
      const detail = 'PDF downloads aren’t set up on this server — use Print instead.';
      return throwError(
        () =>
          new HttpErrorResponse({
            status: 503,
            error: { type: '', title: detail, status: 503, code: 'pdf_unavailable', detail },
          }),
      ).pipe(delay(300));
    }
    return this.http
      .get(`${this.api}/exams/students/${studentId}/transcript.pdf`, {
        responseType: 'blob',
        context: silent(),
      })
      .pipe(catchError(blobProblem));
  }

  /** A section's students ranked by CGPA (or cumulative %) with each year's figure (E10). */
  cumulative(sectionId: string): Observable<CumulativeList> {
    return (
      this.demo((d) => d.cumulative(sectionId)) ??
      this.req<CumulativeList>('GET', '/exams/cumulative', undefined, { section_id: sectionId })
    );
  }

  aggregationResults(id: string, classId?: string, sectionId?: string): Observable<ResultSheet> {
    return (
      this.demo((d) => d.aggregationResults(id, classId, sectionId)) ??
      this.req<ResultSheet>('GET', `/exams/aggregations/${id}/results`, undefined, {
        class_id: classId,
        section_id: sectionId,
      })
    );
  }

  aggregationAction(id: string, action: ResultAction): Observable<ResultSheet> {
    return (
      this.demo((d) =>
        action === 'compute' ? d.computeAggregation(id) : d.aggregationAction(id, action),
      ) ?? this.req<ResultSheet>('POST', `/exams/aggregations/${id}/${action}`)
    );
  }

  promotion(aggregationId: string): Observable<PromotionSuggestion[]> {
    return (
      this.demo((d) => d.promotion(aggregationId)) ??
      this.req<PromotionSuggestion[]>('GET', `/exams/aggregations/${aggregationId}/promotion`)
    );
  }

  coScholastic(sectionId: string, termId: string | null): Observable<CoSheet> {
    return (
      this.demo((d) => d.coScholastic(sectionId, termId)) ??
      this.req<CoSheet>('GET', '/exams/co-scholastic', undefined, {
        section_id: sectionId,
        term_id: termId ?? undefined,
      })
    );
  }

  saveCoScholastic(
    sectionId: string,
    termId: string | null,
    records: CoRecord[],
  ): Observable<CoSheet> {
    return (
      this.demo((d) => d.saveCoScholastic(sectionId, termId, records)) ??
      this.req<CoSheet>('PUT', '/exams/co-scholastic', {
        section_id: sectionId,
        term_id: termId,
        records,
      })
    );
  }

  reportCard(resultId: string): Observable<ReportCard> {
    return (
      this.demo((d) => d.reportCard(resultId)) ??
      this.req<ReportCard>('GET', `/exams/results/${resultId}/report-card`)
    );
  }

  /**
   * Report card PDF(s): one result, or a whole section of an exam / aggregation.
   * The demo has no PDF renderer, so it answers like a server without one (use Print).
   */
  reportCardPdf(
    target:
      | { result: string }
      | { exam: string; section: string }
      | { aggregation: string; section: string },
  ): Observable<Blob> {
    if (this.auth.isDemo()) {
      const detail = 'PDF downloads aren’t set up on this server — use Print instead.';
      return throwError(
        () =>
          new HttpErrorResponse({
            status: 503,
            error: { type: '', title: detail, status: 503, code: 'pdf_unavailable', detail },
          }),
      ).pipe(delay(300));
    }
    const path =
      'result' in target
        ? `/exams/results/${target.result}/report-card.pdf`
        : 'exam' in target
          ? `/exams/${target.exam}/report-cards.pdf`
          : `/exams/aggregations/${target.aggregation}/report-cards.pdf`;
    const params = 'section' in target ? { section_id: target.section } : undefined;
    return this.http.get(`${this.api}${path}`, { params, responseType: 'blob', context: silent() });
  }

  // ── Admit cards (E4) ──

  candidates(id: string): Observable<CandidateList> {
    return (
      this.demo((d) => d.candidates(id)) ??
      this.req<CandidateList>('GET', `/exams/${id}/candidates`)
    );
  }

  saveCandidates(id: string, candidates: CandidateInput[]): Observable<CandidateList> {
    return (
      this.demo((d) => d.saveCandidates(id, candidates)) ??
      this.req<CandidateList>('PUT', `/exams/${id}/candidates`, { candidates })
    );
  }

  /** Supplementary only: enter every compartment student for their failed subjects. */
  candidatesFromParent(id: string): Observable<CandidateList> {
    return (
      this.demo((d) => d.candidatesFromParent(id)) ??
      this.req<CandidateList>('POST', `/exams/${id}/candidates/from-parent`)
    );
  }

  admitCards(id: string, filter: AdmitFilter = {}): Observable<AdmitCards> {
    return (
      this.demo((d) => d.admitCards(id, filter)) ??
      this.req<AdmitCards>('GET', `/exams/${id}/admit-cards`, undefined, { ...filter })
    );
  }

  setAdmitInstructions(id: string, instructions: string): Observable<AdmitCards> {
    return (
      this.demo((d) => d.setAdmitInstructions(id, instructions)) ??
      this.req<AdmitCards>('PUT', `/exams/${id}/admit-cards/instructions`, { instructions })
    );
  }

  releaseAdmit(
    id: string,
    ids: string[],
    release: boolean,
    reason = '',
  ): Observable<{ changed: number }> {
    return (
      this.demo((d) => d.releaseAdmit(id, ids, release, reason)) ??
      this.req<{ changed: number }>(
        'POST',
        `/exams/${id}/admit-cards/${release ? 'release' : 'hold'}`,
        release ? { enrollment_ids: ids, reason } : { enrollment_ids: ids },
      )
    );
  }

  /** The cards as PDF (held cards left out). Problem bodies of blob errors are parsed back to JSON. */
  admitCardsPdf(id: string, filter: AdmitFilter = {}): Observable<Blob> {
    if (this.auth.isDemo()) {
      const detail = 'PDF downloads aren’t set up on this server — use Print instead.';
      return throwError(
        () =>
          new HttpErrorResponse({
            status: 503,
            error: { type: '', title: detail, status: 503, code: 'pdf_unavailable', detail },
          }),
      ).pipe(delay(300));
    }
    return this.http
      .get(`${this.api}/exams/${id}/admit-cards.pdf`, {
        params: cleanParams({ ...filter }),
        responseType: 'blob',
        context: silent(),
      })
      .pipe(catchError(blobProblem));
  }

  /** Public: what an admit card's QR shows (no sign-in). */
  verifyAdmit(slug: string, code: string): Observable<AdmitVerification> {
    return this.req<AdmitVerification>(
      'GET',
      `/public/verify-admit/${encodeURIComponent(slug)}/${encodeURIComponent(code)}`,
    );
  }
}

/** Turns a blob error body (problem+json) back into a JSON error so toProblem reads its code. */
async function blobProblem(e: unknown): Promise<never> {
  if (e instanceof HttpErrorResponse && e.error instanceof Blob) {
    try {
      const body = JSON.parse(await e.error.text());
      throw new HttpErrorResponse({ status: e.status, statusText: e.statusText, error: body });
    } catch (inner) {
      if (inner instanceof HttpErrorResponse) throw inner;
    }
  }
  throw e;
}
