import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, filter, last, map, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { FileUploadService } from '../../../core/files/file-upload.service';
import {
  cleanParams,
  type ItemResponse,
  type ListParams,
  type ListResponse,
} from '../../../core/http/api.models';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import { ContentDemoBackend } from './content.demo';
import type {
  Attempt,
  Material,
  MaterialInput,
  MyMaterial,
  MyQuiz,
  MyQuizSummary,
  Quiz,
  QuizInput,
  QuizRosterEntry,
  QuizSummary,
  ResponseValue,
} from './content.models';
import type { Attachment, FileLink, Target } from './homework.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

/** Study materials and quizzes (M11, D057): staff under /materials and /quizzes, families under /my. */
@Injectable({ providedIn: 'root' })
export class ContentApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly uploads = inject(FileUploadService);
  private readonly api = environment.apiUrl;
  private demoBackend?: ContentDemoBackend;

  private demo<T>(fn: (d: ContentDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new ContentDemoBackend());
    return defer(() => of(structuredClone(fn(d)) as T)).pipe(delay(250));
  }

  private req<T>(method: string, path: string, body?: unknown, params?: ListParams): Observable<T> {
    return this.http
      .request<ItemResponse<T>>(method, `${this.api}${path}`, {
        body,
        params: params ? cleanParams(params) : undefined,
        context: silent(),
      })
      .pipe(map((r) => r.data));
  }

  private list<T>(path: string, params: object): Observable<ListResponse<T>> {
    return this.http.get<ListResponse<T>>(`${this.api}${path}`, {
      params: cleanParams(params as ListParams),
      context: silent(),
    });
  }

  targets(): Observable<Target[]> {
    return this.demo((d) => d.targets()) ?? this.req('GET', '/learning/lookups');
  }

  // ---- materials ----

  materials(f: {
    class_id?: string;
    subject_id?: string;
    cursor?: string;
  }): Observable<ListResponse<Material>> {
    return (
      (this.demo((d) => d.materialList(f)) as Observable<ListResponse<Material>> | null) ??
      this.list('/materials', f)
    );
  }

  material(id: string): Observable<Material> {
    return this.demo((d) => d.materialGet(id)) ?? this.req('GET', `/materials/${id}`);
  }

  saveMaterial(id: string | null, input: MaterialInput): Observable<Material> {
    return (
      this.demo((d) => d.saveMaterial(id, input)) ??
      (id ? this.req('PUT', `/materials/${id}`, input) : this.req('POST', '/materials', input))
    );
  }

  removeMaterial(id: string): Observable<void> {
    return this.demo((d) => d.removeMaterial(id)) ?? this.req('DELETE', `/materials/${id}`);
  }

  materialLink(id: string): Observable<FileLink> {
    return this.demo((d) => d.materialLink(id)) ?? this.req('GET', `/materials/${id}/file`);
  }

  uploadMaterial(file: File): Observable<Attachment> {
    const meta = { file_name: file.name, mime: file.type, size_bytes: file.size };
    return (
      this.demo((d) => d.registerFile(file.name, file.type, file.size)) ??
      this.uploads.upload(file, 'study_material').pipe(
        filter((e) => e.kind === 'done'),
        last(),
        map((e) => ({ id: e.kind === 'done' ? e.file.id : '', ...meta })),
      )
    );
  }

  // ---- quizzes ----

  quizzes(f: {
    section_id?: string;
    status?: string;
    cursor?: string;
  }): Observable<ListResponse<QuizSummary>> {
    return (
      (this.demo((d) => d.quizList(f)) as Observable<ListResponse<QuizSummary>> | null) ??
      this.list('/quizzes', f)
    );
  }

  quiz(id: string): Observable<Quiz> {
    return this.demo((d) => d.quiz(id)) ?? this.req('GET', `/quizzes/${id}`);
  }

  saveQuiz(id: string | null, input: QuizInput): Observable<Quiz> {
    return (
      this.demo((d) => d.saveQuiz(id, input)) ??
      (id ? this.req('PUT', `/quizzes/${id}`, input) : this.req('POST', '/quizzes', input))
    );
  }

  publishQuiz(id: string): Observable<Quiz> {
    return this.demo((d) => d.publishQuiz(id)) ?? this.req('POST', `/quizzes/${id}/publish`, {});
  }

  removeQuiz(id: string): Observable<void> {
    return this.demo((d) => d.removeQuiz(id)) ?? this.req('DELETE', `/quizzes/${id}`);
  }

  results(id: string): Observable<QuizRosterEntry[]> {
    return this.demo((d) => d.results(id)) ?? this.req('GET', `/quizzes/${id}/results`);
  }

  studentAttempts(id: string, studentId: string): Observable<Attempt[]> {
    return (
      this.demo((d) => d.studentAttempts(id, studentId)) ??
      this.req('GET', `/quizzes/${id}/results/${studentId}`)
    );
  }

  // ---- families ----

  myMaterials(
    studentId: string,
    subjectId?: string,
    cursor?: string,
  ): Observable<ListResponse<MyMaterial>> {
    return (
      (this.demo((d) => d.myMaterials(studentId, subjectId)) as Observable<
        ListResponse<MyMaterial>
      > | null) ??
      this.list('/my/materials', {
        student_id: studentId,
        subject_id: subjectId,
        cursor,
        limit: 100,
      })
    );
  }

  myMaterialLink(id: string, studentId: string): Observable<FileLink> {
    return (
      this.demo((d) => d.myMaterialLink(id, studentId)) ??
      this.req('GET', `/my/materials/${id}/file`, undefined, { student_id: studentId })
    );
  }

  myQuizzes(studentId: string, cursor?: string): Observable<ListResponse<MyQuizSummary>> {
    return (
      (this.demo((d) => d.myQuizzes(studentId)) as Observable<
        ListResponse<MyQuizSummary>
      > | null) ?? this.list('/my/quizzes', { student_id: studentId, cursor })
    );
  }

  myQuiz(id: string, studentId: string): Observable<MyQuiz> {
    return (
      this.demo((d) => d.myQuiz(id, studentId)) ??
      this.req('GET', `/my/quizzes/${id}`, undefined, { student_id: studentId })
    );
  }

  start(id: string, studentId: string): Observable<MyQuiz> {
    return (
      this.demo((d) => d.start(id, studentId)) ??
      this.req('POST', `/my/quizzes/${id}/attempts`, { student_id: studentId })
    );
  }

  save(
    id: string,
    attemptId: string,
    studentId: string,
    answers: Record<string, ResponseValue>,
    submit: boolean,
  ): Observable<MyQuiz> {
    return (
      this.demo((d) => d.save(id, attemptId, studentId, answers, submit)) ??
      this.req('PUT', `/my/quizzes/${id}/attempts/${attemptId}`, {
        student_id: studentId,
        answers,
        submit,
      })
    );
  }
}
