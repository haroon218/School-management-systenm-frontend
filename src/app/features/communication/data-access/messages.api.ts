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
import { MessagesDemoBackend } from './messages.demo';
import type {
  Message,
  Recipients,
  StartThread,
  StudentPick,
  Thread,
  ThreadSummary,
} from './messages.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

export interface MsgPage<T> {
  items: T[];
  next_cursor: string | null;
}

/** `/my/threads`: the caller's conversations (D042). */
@Injectable({ providedIn: 'root' })
export class MessagesApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: MessagesDemoBackend;

  private demo<T>(fn: (d: MessagesDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new MessagesDemoBackend());
    return defer(() => of(structuredClone(fn(d)) as T)).pipe(delay(300));
  }

  private item<T>(method: string, path: string, body?: unknown): Observable<T> {
    return this.http
      .request<ItemResponse<T>>(method, `${this.api}${path}`, { body, context: silent() })
      .pipe(map((r) => r.data));
  }

  private list<T>(path: string, params: ListParams): Observable<MsgPage<T>> {
    return this.http
      .get<ListResponse<T>>(`${this.api}${path}`, {
        params: cleanParams(params),
        context: silent(),
      })
      .pipe(map((r) => ({ items: r.data, next_cursor: r.meta?.next_cursor ?? null })));
  }

  threads(studentId?: string, cursor?: string): Observable<MsgPage<ThreadSummary>> {
    return (
      this.demo((d) => d.list(studentId, 25, cursor)) ??
      this.list<ThreadSummary>('/my/threads', { student_id: studentId, cursor, limit: 25 })
    );
  }

  thread(id: string): Observable<Thread> {
    return this.demo((d) => d.get(id)) ?? this.item<Thread>('GET', `/my/threads/${id}`);
  }

  older(id: string, cursor: string): Observable<MsgPage<Message>> {
    return (
      this.demo((d) => d.older(id, cursor)) ??
      this.list<Message>(`/my/threads/${id}/messages`, { cursor, limit: 50 })
    );
  }

  reply(id: string, body: string): Observable<Message> {
    return (
      this.demo((d) => d.reply(id, body)) ??
      this.item<Message>('POST', `/my/threads/${id}/messages`, { body })
    );
  }

  recipients(studentId: string): Observable<Recipients> {
    return (
      this.demo((d) => d.recipients(studentId)) ??
      this.http
        .get<ItemResponse<Recipients>>(`${this.api}/my/threads/recipients`, {
          params: { student_id: studentId },
          context: silent(),
        })
        .pipe(map((r) => r.data))
    );
  }

  start(r: StartThread): Observable<Thread> {
    return this.demo((d) => d.start(r)) ?? this.item<Thread>('POST', '/my/threads', r);
  }

  /** Active students by name or admission no. (for starting a conversation). */
  students(q: string, branchId?: string): Observable<StudentPick[]> {
    return (
      this.demo((d) => d.students(q)) ??
      this.http
        .get<{
          data: {
            id: string;
            full_name: string;
            admission_no: string;
            enrollment?: { class_name: string; section_name?: string } | null;
          }[];
        }>(`${this.api}/students`, {
          params: cleanParams({ q, branch_id: branchId, status: 'active', limit: 10 }),
          context: silent(),
        })
        .pipe(
          map((r) =>
            r.data.map((s) => ({
              id: s.id,
              full_name: s.full_name,
              admission_no: s.admission_no,
              class_label: s.enrollment
                ? `${s.enrollment.class_name}${s.enrollment.section_name ? ' ' + s.enrollment.section_name : ''}`
                : undefined,
            })),
          ),
        )
    );
  }
}
