import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, map, of, switchMap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { cleanParams, type ItemResponse, type ListParams } from '../../../core/http/api.models';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import { EventsDemoBackend } from './events.demo';
import type {
  Consent,
  EventFilter,
  EventInput,
  EventStatus,
  Expense,
  ExpenseInput,
  MyEvent,
  Participant,
  ParticipantsInput,
  Photo,
  SchoolEvent,
  SectionOption,
} from './events.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

interface UploadTicket {
  file_id: string;
  url: string;
  headers?: Record<string, string>;
}

/** School events: participants, consent, budget and gallery (D068). */
@Injectable({ providedIn: 'root' })
export class EventsApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: EventsDemoBackend;

  private demo<T>(fn: (d: EventsDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new EventsDemoBackend());
    return defer(() => of(structuredClone(fn(d)) as T)).pipe(delay(250));
  }

  private req<T>(method: string, path: string, body?: unknown, params?: object): Observable<T> {
    return this.http
      .request<ItemResponse<T>>(method, `${this.api}${path}`, {
        body,
        params: params ? cleanParams(params as ListParams) : undefined,
        context: silent(),
      })
      .pipe(map((r) => r?.data as T));
  }

  sections(yearId: string | null, branchId: string | null): Observable<SectionOption[]> {
    return (
      this.demo((d) => d.sections()) ??
      this.req<{ id: string; class_name: string; name: string }[]>('GET', '/sections', undefined, {
        academic_year_id: yearId ?? undefined,
        branch_id: branchId ?? undefined,
      }).pipe(
        map((list) => (list ?? []).map((s) => ({ id: s.id, name: `${s.class_name} ${s.name}` }))),
      )
    );
  }

  list(f: EventFilter, yearId: string | null): Observable<SchoolEvent[]> {
    const now = new Date().toISOString();
    return (
      this.demo((d) => d.list(f)) ??
      this.req<SchoolEvent[]>('GET', '/events', undefined, {
        academic_year_id: yearId ?? undefined,
        type: f.type,
        status: f.status,
        q: f.q,
        mine: f.mine || undefined,
        from: f.when === 'upcoming' ? now : undefined,
        to: f.when === 'past' ? now : undefined,
      }).pipe(
        map((list) =>
          f.when === 'upcoming'
            ? [...list].sort((a, b) => a.starts_at.localeCompare(b.starts_at))
            : f.when === 'past'
              ? list.filter((e) => e.ends_at < now)
              : list,
        ),
      )
    );
  }

  get(id: string): Observable<SchoolEvent> {
    return this.demo((d) => d.get(id)) ?? this.req('GET', `/events/${id}`);
  }

  create(input: EventInput): Observable<SchoolEvent> {
    return this.demo((d) => d.create(input)) ?? this.req('POST', '/events', input);
  }

  update(id: string, input: EventInput): Observable<SchoolEvent> {
    return this.demo((d) => d.update(id, input)) ?? this.req('PUT', `/events/${id}`, input);
  }

  setStatus(id: string, status: EventStatus): Observable<SchoolEvent> {
    return (
      this.demo((d) => d.setStatus(id, status)) ??
      this.req('POST', `/events/${id}/status`, { status })
    );
  }

  remove(id: string): Observable<void> {
    return this.demo((d) => d.remove(id)) ?? this.req('DELETE', `/events/${id}`);
  }

  participants(id: string): Observable<Participant[]> {
    return this.demo((d) => d.participants(id)) ?? this.req('GET', `/events/${id}/participants`);
  }

  addParticipants(
    id: string,
    input: ParticipantsInput,
  ): Observable<{ added: number; skipped: number }> {
    return (
      this.demo((d) => d.add(id, input)) ?? this.req('POST', `/events/${id}/participants`, input)
    );
  }

  setRole(pid: string, role: string | null): Observable<void> {
    return (
      this.demo((d) => d.setRole(pid, role)) ??
      this.req('PUT', `/events/participants/${pid}`, { role })
    );
  }

  removeParticipant(pid: string): Observable<void> {
    return (
      this.demo((d) => d.removeParticipant(pid)) ??
      this.req('DELETE', `/events/participants/${pid}`)
    );
  }

  recordConsent(pid: string, status: Consent, note: string | null): Observable<void> {
    return (
      this.demo((d) => d.recordConsent(pid, status, note)) ??
      this.req('POST', `/events/participants/${pid}/consent`, { status, note })
    );
  }

  requestConsent(id: string): Observable<{ requested: number }> {
    return (
      this.demo((d) => d.requestConsent(id)) ??
      this.req('POST', `/events/${id}/consent/request`, {})
    );
  }

  expenses(id: string): Observable<Expense[]> {
    return this.demo((d) => d.expenses(id)) ?? this.req('GET', `/events/${id}/expenses`);
  }

  addExpense(id: string, input: ExpenseInput): Observable<SchoolEvent> {
    return (
      this.demo((d) => d.addExpense(id, input)) ?? this.req('POST', `/events/${id}/expenses`, input)
    );
  }

  deleteExpense(xid: string): Observable<void> {
    return this.demo((d) => d.deleteExpense(xid)) ?? this.req('DELETE', `/events/expenses/${xid}`);
  }

  photos(id: string): Observable<Photo[]> {
    return this.demo((d) => d.photos(id)) ?? this.req('GET', `/events/${id}/photos`);
  }

  /** Signs an upload, PUTs the bytes to storage, then attaches the photo to the gallery. */
  addPhoto(id: string, file: File, caption: string | null, shared: boolean): Observable<Photo> {
    const demo = this.demo((d) => d.addPhoto(id, file.name, caption, shared));
    if (demo) return demo;
    return this.req<UploadTicket>('POST', `/events/${id}/photos/upload`, {
      file_name: file.name,
      mime: file.type,
      size_bytes: file.size,
    }).pipe(
      switchMap((t) =>
        this.http.put(t.url, file, { headers: t.headers }).pipe(
          switchMap(() =>
            this.req<Photo>('POST', `/events/${id}/photos`, {
              file_id: t.file_id,
              caption,
              shared,
            }),
          ),
        ),
      ),
    );
  }

  updatePhoto(phid: string, caption: string | null, shared: boolean): Observable<void> {
    return (
      this.demo((d) => d.updatePhoto(phid, caption, shared)) ??
      this.req('PUT', `/events/photos/${phid}`, { caption, shared })
    );
  }

  deletePhoto(phid: string): Observable<void> {
    return this.demo((d) => d.deletePhoto(phid)) ?? this.req('DELETE', `/events/photos/${phid}`);
  }

  myEvents(studentId: string): Observable<MyEvent[]> {
    return (
      this.demo((d) => d.myEvents(studentId)) ??
      this.req('GET', '/my/events', undefined, { student_id: studentId })
    );
  }

  myConsent(
    id: string,
    studentId: string,
    decision: Consent,
    note: string | null,
  ): Observable<void> {
    return (
      this.demo((d) => d.myConsent(id, studentId, decision, note)) ??
      this.req('POST', `/my/events/${id}/consent`, { student_id: studentId, decision, note })
    );
  }

  myPhotos(id: string, studentId: string): Observable<Photo[]> {
    return (
      this.demo((d) => d.myPhotos(id, studentId)) ??
      this.req('GET', `/my/events/${id}/photos`, undefined, { student_id: studentId })
    );
  }
}
