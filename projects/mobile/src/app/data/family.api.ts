import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, defer, delay, map } from 'rxjs';
import { environment } from '../../environments/environment';
import type { Child } from '../core/models';
import { Session } from '../core/session';
import type { FamilyDemo } from './demo';
import type {
  MyTranscript,
  AppNotification,
  FileLink,
  Invoice,
  Behaviour,
  EventPhoto,
  Health,
  MyAttendance,
  MyEvent,
  MyExam,
  MyLibrary,
  MyTransport,
  StorePurchase,
  MyFees,
  MyHomework,
  MyHomeworkSummary,
  MyMaterial,
  MyResult,
  MyTimetable,
  Notice,
  Message,
  Payment,
  Recipients,
  MyRechecks,
  StudentResult,
  Thread,
  ThreadSummary,
} from './family.models';

/** The family portal API (`/my/...`), with an in-memory stand-in in demo mode. */
@Injectable({ providedIn: 'root' })
export class FamilyApi {
  private readonly http = inject(HttpClient);
  private readonly session = inject(Session);
  private readonly api = environment.apiUrl;
  private demoBackend?: FamilyDemo;

  private demo<T>(fn: (d: FamilyDemo) => T): Observable<T> | null {
    if (!this.session.demo()) return null;
    // The demo backend is loaded only when needed, keeping it out of the start-up bundle.
    return defer(async () => {
      if (!this.demoBackend) this.demoBackend = new (await import('./demo')).FamilyDemo();
      return structuredClone(fn(this.demoBackend));
    }).pipe(delay(200));
  }

  private get<T>(
    path: string,
    params?: Record<string, string | boolean | undefined>,
  ): Observable<T> {
    const clean = Object.fromEntries(
      Object.entries(params ?? {}).filter(([, v]) => v !== undefined && v !== ''),
    ) as Record<string, string | boolean>;
    return this.http
      .get<{ data: T }>(`${this.api}${path}`, { params: clean })
      .pipe(map((r) => r.data));
  }

  private post<T>(path: string, body: unknown = {}): Observable<T> {
    return this.http.post<{ data: T }>(`${this.api}${path}`, body).pipe(map((r) => r?.data));
  }

  children(): Observable<Child[]> {
    return (
      this.demo((d) => d.children()) ??
      this.get<Child[]>('/my/homework/children').pipe(map((c) => c ?? []))
    );
  }

  notices(unread = false): Observable<Notice[]> {
    return (
      this.demo((d) => d.listNotices(unread)) ??
      this.get<Notice[]>('/my/notices', { unread: unread || undefined, limit: '100' }).pipe(
        map((n) => n ?? []),
      )
    );
  }

  notice(id: string): Observable<Notice> {
    return this.demo((d) => d.notice(id)) ?? this.get<Notice>(`/my/notices/${id}`);
  }

  acknowledge(id: string): Observable<Notice> {
    return (
      this.demo((d) => d.acknowledge(id)) ?? this.post<Notice>(`/my/notices/${id}/acknowledge`)
    );
  }

  fees(studentId: string): Observable<MyFees> {
    return (
      this.demo((d) => d.fees(studentId)) ?? this.get<MyFees>('/my/fees', { student_id: studentId })
    );
  }

  invoice(id: string): Observable<Invoice> {
    return this.demo((d) => d.invoice(id)) ?? this.get<Invoice>(`/my/fees/invoices/${id}`);
  }

  payment(id: string): Observable<Payment> {
    return this.demo((d) => d.payment(id)) ?? this.get<Payment>(`/my/fees/payments/${id}`);
  }

  attendance(studentId: string, month?: string): Observable<MyAttendance> {
    return (
      this.demo((d) => d.attendance(studentId, month)) ??
      this.get<MyAttendance>('/my/attendance', { student_id: studentId, month })
    );
  }

  timetable(studentId: string, date?: string): Observable<MyTimetable> {
    return (
      this.demo((d) => d.timetable(studentId, date)) ??
      this.get<MyTimetable>('/my/timetable', { student_id: studentId, date })
    );
  }

  results(studentId: string): Observable<MyResult[]> {
    return (
      this.demo((d) => d.results(studentId)) ??
      this.get<MyResult[]>('/my/results', { student_id: studentId }).pipe(map((r) => r ?? []))
    );
  }

  /** Tell the school the family has seen a published report card (with an optional note). */
  acknowledgeResult(
    id: string,
    comment: string,
  ): Observable<{ acknowledged_at: string; comment: string }> {
    return (
      this.demo((d) => d.acknowledgeResult(id, comment)) ??
      this.post<{ acknowledged_at: string; comment: string }>(`/my/results/${id}/acknowledge`, {
        comment,
      })
    );
  }

  /** A result's recheck window, papers and requests (E9). 404 for combined term/year results. */
  rechecks(resultId: string): Observable<MyRechecks> {
    return (
      this.demo((d) => d.rechecks(resultId)) ??
      this.get<MyRechecks>(`/my/results/${resultId}/rechecks`)
    );
  }

  requestRechecks(resultId: string, paperIds: string[], reason: string): Observable<MyRechecks> {
    return (
      this.demo((d) => d.requestRechecks(resultId, paperIds, reason)) ??
      this.post<MyRechecks>(`/my/results/${resultId}/rechecks`, { paper_ids: paperIds, reason })
    );
  }

  cancelRecheck(id: string): Observable<MyRechecks> {
    return (
      this.demo((d) => d.cancelRecheck(id)) ?? this.post<MyRechecks>(`/my/rechecks/${id}/cancel`)
    );
  }

  /** The child's results across years with cumulative % and CGPA (E10). */
  transcript(studentId: string): Observable<MyTranscript> {
    return (
      this.demo((d) => d.transcript(studentId)) ??
      this.get<MyTranscript>(`/my/students/${studentId}/transcript`)
    );
  }

  result(id: string): Observable<StudentResult> {
    return this.demo((d) => d.result(id)) ?? this.get<StudentResult>(`/my/results/${id}`);
  }

  /** The child's date sheets, latest first, with their seat. */
  exams(studentId: string): Observable<MyExam[]> {
    return (
      this.demo((d) => d.exams(studentId)) ??
      this.get<MyExam[]>('/my/exams', { student_id: studentId }).pipe(map((r) => r ?? []))
    );
  }

  /** A child's admit card PDF (not in demo mode); a held card's problem body is parsed back from the blob. */
  admitCardPdf(examId: string, studentId: string): Observable<Blob> {
    return this.http
      .get(`${this.api}/my/exams/${examId}/admit-card.pdf`, {
        params: { student_id: studentId },
        responseType: 'blob',
      })
      .pipe(
        catchError(async (e: unknown) => {
          if (e instanceof HttpErrorResponse && e.error instanceof Blob) {
            let body: unknown = null;
            try {
              body = JSON.parse(await e.error.text());
            } catch {
              /* not JSON */
            }
            if (body) throw new HttpErrorResponse({ status: e.status, error: body });
          }
          throw e;
        }),
      );
  }

  /** The report card PDF (not in demo mode). */
  reportCardPdf(id: string): Observable<Blob> {
    return this.http.get(`${this.api}/my/results/${id}/report-card.pdf`, { responseType: 'blob' });
  }

  homework(studentId: string): Observable<MyHomeworkSummary[]> {
    return (
      this.demo((d) => d.homeworkList(studentId)) ??
      this.get<MyHomeworkSummary[]>('/my/homework', { student_id: studentId, limit: '100' }).pipe(
        map((h) => h ?? []),
      )
    );
  }

  homeworkItem(id: string, studentId: string): Observable<MyHomework> {
    return (
      this.demo((d) => d.homework(id, studentId)) ??
      this.get<MyHomework>(`/my/homework/${id}`, { student_id: studentId })
    );
  }

  /** Hands in a written answer, keeping files already handed in (new files are added from the web portal). */
  submitHomework(
    id: string,
    studentId: string,
    content: string,
    attachments: string[],
  ): Observable<MyHomework> {
    return (
      this.demo((d) => d.submit(id, studentId, content)) ??
      this.post<MyHomework>(`/my/homework/${id}/submission`, {
        student_id: studentId,
        content,
        attachments,
      })
    );
  }

  homeworkFile(id: string, studentId: string, fileId: string): Observable<FileLink> {
    return (
      this.demo((d) => d.fileLink(fileId)) ??
      this.get<FileLink>(`/my/homework/${id}/files/${fileId}`, { student_id: studentId })
    );
  }

  materials(studentId: string): Observable<MyMaterial[]> {
    return (
      this.demo((d) => d.materials(studentId)) ??
      this.get<MyMaterial[]>('/my/materials', { student_id: studentId, limit: '100' }).pipe(
        map((m) => m ?? []),
      )
    );
  }

  materialFile(id: string, studentId: string): Observable<FileLink> {
    return (
      this.demo((d) => d.fileLink(id)) ??
      this.get<FileLink>(`/my/materials/${id}/file`, { student_id: studentId })
    );
  }

  threads(): Observable<ThreadSummary[]> {
    return (
      this.demo((d) => d.threads()) ??
      this.get<ThreadSummary[]>('/my/threads', { limit: '50' }).pipe(map((t) => t ?? []))
    );
  }

  thread(id: string): Observable<Thread> {
    return this.demo((d) => d.thread(id)) ?? this.get<Thread>(`/my/threads/${id}`);
  }

  reply(id: string, body: string): Observable<Message> {
    return (
      this.demo((d) => d.reply(id, body)) ??
      this.post<Message>(`/my/threads/${id}/messages`, { body })
    );
  }

  recipients(studentId: string): Observable<Recipients> {
    return (
      this.demo((d) => d.recipients(studentId)) ??
      this.get<Recipients>('/my/threads/recipients', { student_id: studentId })
    );
  }

  startThread(studentId: string, subject: string, body: string): Observable<Thread> {
    return (
      this.demo((d) => d.startThread(studentId, subject, body)) ??
      this.post<Thread>('/my/threads', {
        student_id: studentId,
        subject: subject || undefined,
        body,
      })
    );
  }

  notifications(): Observable<AppNotification[]> {
    return (
      this.demo((d) => d.notifications()) ??
      this.get<AppNotification[]>('/my/notifications', { limit: '50' }).pipe(map((n) => n ?? []))
    );
  }

  unread(): Observable<{ notifications: number; notices: number }> {
    return this.demo((d) => d.unread()) ?? this.get('/my/notifications/unread');
  }

  readNotification(id: string): Observable<void> {
    return (
      this.demo((d) => d.readNotification(id)) ?? this.post<void>(`/my/notifications/${id}/read`)
    );
  }

  readAllNotifications(): Observable<void> {
    return this.demo((d) => d.readAll()) ?? this.post<void>('/my/notifications/read-all');
  }

  transport(studentId: string): Observable<MyTransport> {
    return (
      this.demo((d) => d.transport(studentId)) ??
      this.get<MyTransport>('/my/transport', { student_id: studentId }).pipe(
        map((t) => ({ rides: t?.rides ?? [], boarding: t?.boarding ?? [] })),
      )
    );
  }

  library(studentId: string): Observable<MyLibrary> {
    return (
      this.demo((d) => d.library(studentId)) ??
      this.get<MyLibrary>('/my/library', { student_id: studentId }).pipe(
        map((l) => ({
          issues: l?.issues ?? [],
          history: l?.history ?? [],
          reservations: l?.reservations ?? [],
        })),
      )
    );
  }

  /** Store purchases for all the family's children. */
  purchases(): Observable<StorePurchase[]> {
    return (
      this.demo((d) => d.purchases()) ??
      this.get<StorePurchase[]>('/my/store-purchases').pipe(map((p) => p ?? []))
    );
  }

  events(studentId: string): Observable<MyEvent[]> {
    return (
      this.demo((d) => d.events(studentId)) ??
      this.get<MyEvent[]>('/my/events', { student_id: studentId }).pipe(map((e) => e ?? []))
    );
  }

  /** Give or decline consent for a child (until the event starts). */
  consent(
    eventId: string,
    studentId: string,
    decision: 'given' | 'declined',
    note = '',
  ): Observable<void> {
    return (
      this.demo((d) => d.consent(eventId, studentId, decision, note)) ??
      this.post<void>(`/my/events/${eventId}/consent`, {
        student_id: studentId,
        decision,
        note: note || undefined,
      })
    );
  }

  eventPhotos(eventId: string, studentId: string): Observable<EventPhoto[]> {
    return (
      this.demo((d) => d.eventPhotos(eventId)) ??
      this.get<EventPhoto[]>(`/my/events/${eventId}/photos`, { student_id: studentId }).pipe(
        map((p) => p ?? []),
      )
    );
  }

  health(studentId: string): Observable<Health> {
    return (
      this.demo((d) => d.health(studentId)) ??
      this.get<Health>('/my/health', { student_id: studentId })
    );
  }

  behaviour(studentId: string): Observable<Behaviour> {
    return (
      this.demo((d) => d.behaviour(studentId)) ??
      this.get<Behaviour>('/my/behaviour', { student_id: studentId }).pipe(
        map((b) => ({ ...b, points: b.points ?? [], incidents: b.incidents ?? [] })),
      )
    );
  }
}
