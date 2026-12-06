import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, map, of } from 'rxjs';
import { environment } from '../../environments/environment';
import type { Child } from '../core/models';
import { Session } from '../core/session';
import { FamilyDemo } from './demo';
import type { Invoice, MyAttendance, MyFees, Notice, Payment } from './family.models';

/** The family portal API (`/my/...`), with an in-memory stand-in in demo mode. */
@Injectable({ providedIn: 'root' })
export class FamilyApi {
  private readonly http = inject(HttpClient);
  private readonly session = inject(Session);
  private readonly api = environment.apiUrl;
  private demoBackend?: FamilyDemo;

  private demo<T>(fn: (d: FamilyDemo) => T): Observable<T> | null {
    if (!this.session.demo()) return null;
    const d = (this.demoBackend ??= new FamilyDemo());
    return defer(() => of(structuredClone(fn(d)))).pipe(delay(200));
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
}
