import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, filter, last, map, of, switchMap } from 'rxjs';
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
import { HomeworkDemoBackend } from './homework.demo';
import type {
  Attachment,
  Child,
  FileLink,
  Homework,
  HomeworkFilter,
  HomeworkInput,
  HomeworkSummary,
  MyHomework,
  MyHomeworkSummary,
  ReviewInput,
  RosterEntry,
  SubmitInput,
  Target,
  UploadTicket,
} from './homework.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

/** Homework (M11, D056): staff side under /homework, the family side under /my/homework. */
@Injectable({ providedIn: 'root' })
export class HomeworkApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly uploads = inject(FileUploadService);
  private readonly api = environment.apiUrl;
  private demoBackend?: HomeworkDemoBackend;

  private demo<T>(fn: (d: HomeworkDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new HomeworkDemoBackend());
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
    return this.demo((d) => d.targets()) ?? this.req('GET', '/homework/lookups');
  }

  homeworks(f: HomeworkFilter): Observable<ListResponse<HomeworkSummary>> {
    return (
      (this.demo((d) => d.list(f)) as Observable<ListResponse<HomeworkSummary>> | null) ??
      this.list('/homework', f)
    );
  }

  homework(id: string): Observable<Homework> {
    return this.demo((d) => d.homework(id)) ?? this.req('GET', `/homework/${id}`);
  }

  save(id: string | null, input: HomeworkInput): Observable<Homework> {
    return (
      this.demo((d) => d.save(id, input)) ??
      (id ? this.req('PUT', `/homework/${id}`, input) : this.req('POST', '/homework', input))
    );
  }

  publish(id: string): Observable<Homework> {
    return this.demo((d) => d.publish(id)) ?? this.req('POST', `/homework/${id}/publish`, {});
  }

  remove(id: string): Observable<void> {
    return this.demo((d) => d.remove(id)) ?? this.req('DELETE', `/homework/${id}`);
  }

  roster(id: string): Observable<RosterEntry[]> {
    return this.demo((d) => d.roster(id)) ?? this.req('GET', `/homework/${id}/submissions`);
  }

  review(id: string, studentId: string, input: ReviewInput): Observable<RosterEntry> {
    return (
      this.demo((d) => d.review(id, studentId, input)) ??
      this.req('PUT', `/homework/${id}/submissions/${studentId}`, input)
    );
  }

  fileLink(id: string, fileId: string): Observable<FileLink> {
    return (
      this.demo((d) => d.fileLink(id, fileId)) ?? this.req('GET', `/homework/${id}/files/${fileId}`)
    );
  }

  /** Uploads a handout (owner type `homework`); resolves once the file is ready. */
  uploadHandout(file: File): Observable<Attachment> {
    const meta = { file_name: file.name, mime: file.type, size_bytes: file.size };
    return (
      this.demo((d) => d.registerFile(file.name, file.type, file.size)) ??
      this.uploads.upload(file, 'homework').pipe(
        filter((e) => e.kind === 'done'),
        last(),
        map((e) => ({ id: e.kind === 'done' ? e.file.id : '', ...meta })),
      )
    );
  }

  // ---- families ----

  children(): Observable<Child[]> {
    return this.demo((d) => d.children()) ?? this.req('GET', '/my/homework/children');
  }

  myHomeworks(studentId: string, cursor?: string): Observable<ListResponse<MyHomeworkSummary>> {
    return (
      (this.demo((d) => d.myList(studentId)) as Observable<
        ListResponse<MyHomeworkSummary>
      > | null) ?? this.list('/my/homework', { student_id: studentId, cursor })
    );
  }

  myHomework(id: string, studentId: string): Observable<MyHomework> {
    return (
      this.demo((d) => d.my(id, studentId)) ??
      this.req('GET', `/my/homework/${id}`, undefined, { student_id: studentId } as ListParams)
    );
  }

  /** Uploads work to hand in; the file is completed when the submission is saved. */
  uploadWork(id: string, studentId: string, file: File): Observable<Attachment> {
    const meta = { file_name: file.name, mime: file.type, size_bytes: file.size };
    const demo = this.demo((d) => {
      d.checkOpen(id, studentId);
      return d.registerFile(file.name, file.type, file.size);
    });
    if (demo) return demo;
    return this.req<UploadTicket>('POST', `/my/homework/${id}/uploads`, {
      student_id: studentId,
      ...meta,
    }).pipe(
      switchMap((t) =>
        this.http
          .put(t.url, file, { headers: t.headers })
          .pipe(map(() => ({ id: t.file_id, ...meta }))),
      ),
    );
  }

  submit(id: string, input: SubmitInput): Observable<MyHomework> {
    return (
      this.demo((d) => d.submit(id, input)) ??
      this.req('POST', `/my/homework/${id}/submission`, input)
    );
  }

  myFileLink(id: string, studentId: string, fileId: string): Observable<FileLink> {
    return (
      this.demo((d) => d.myFileLink(id, studentId, fileId)) ??
      this.req('GET', `/my/homework/${id}/files/${fileId}`, undefined, {
        student_id: studentId,
      } as ListParams)
    );
  }
}
