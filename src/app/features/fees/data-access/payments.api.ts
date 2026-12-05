import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, map, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  cleanParams,
  type ItemResponse,
  type ListParams,
  type ListResponse,
} from '../../../core/http/api.models';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import type { StudentOption } from './fees.models';
import { InvoicesApi } from './invoices.api';
import type { InvoiceSummary } from './invoices.models';
import { PaymentsDemoBackend } from './payments.demo';
import type {
  AccountantDashboard,
  Defaulter,
  ReminderRequest,
  ReminderResult,
  DefaulterFilters,
  Ledger,
  Payment,
  PaymentFilters,
  PaymentRequest,
  PaymentSummary,
  PayerProfile,
} from './payments.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

interface StudentDetail {
  id: string;
  full_name: string;
  admission_no: string;
  guardians: PayerProfile['guardians'];
  siblings: PayerProfile['siblings'];
  enrollments?: { class_name: string; section_name?: string; status: string }[];
}

/** Payments (collect, reverse, receipts), fee ledgers and defaulters. */
@Injectable({ providedIn: 'root' })
export class PaymentsApi {
  private readonly http = inject(HttpClient);
  private readonly invoices = inject(InvoicesApi);
  private readonly api = environment.apiUrl;
  private demoBackend?: PaymentsDemoBackend;

  private demo<T>(fn: (d: PaymentsDemoBackend) => T): Observable<T> | null {
    const state = this.invoices.demoState();
    if (!state) return null;
    const d = (this.demoBackend ??= new PaymentsDemoBackend(state));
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

  // ── Students ────────────────────────────────────────────────────────────
  searchStudents(q: string, branchId?: string): Observable<StudentOption[]> {
    return (
      this.demo((d) => d.searchStudents(q)) ??
      this.http
        .get<{
          data: {
            id: string;
            full_name: string;
            admission_no: string;
            enrollment?: { class_name: string; section_name?: string } | null;
          }[];
        }>(`${this.api}/students`, {
          params: cleanParams({ q, branch_id: branchId, limit: 10 }),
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

  /** The student, their guardians and siblings (from the student 360°). */
  profile(id: string): Observable<PayerProfile> {
    return (
      this.demo((d) => d.profile(id)) ??
      this.get<StudentDetail>(`/students/${id}`).pipe(
        map((s) => {
          const e = s.enrollments?.find((x) => x.status === 'active') ?? s.enrollments?.[0];
          return {
            id: s.id,
            full_name: s.full_name,
            admission_no: s.admission_no,
            class_label: e ? `${e.class_name}${e.section_name ? ' ' + e.section_name : ''}` : null,
            guardians: s.guardians ?? [],
            siblings: s.siblings ?? [],
          };
        }),
      )
    );
  }

  /** A student's unpaid and part-paid invoices across years, oldest due first. */
  openInvoices(studentId: string): Observable<InvoiceSummary[]> {
    return this.invoices
      .list({ student_id: studentId, limit: 100 })
      .pipe(
        map((r) =>
          r.data
            .filter(
              (i) =>
                (i.status === 'issued' || i.status === 'partially_paid') && i.balance_minor > 0,
            )
            .sort(
              (a, b) => a.due_date.localeCompare(b.due_date) || a.number.localeCompare(b.number),
            ),
        ),
      );
  }

  // ── Payments ────────────────────────────────────────────────────────────
  create(r: PaymentRequest): Observable<Payment> {
    return (
      this.demo((d) => d.create(r)) ??
      this.http
        .post<ItemResponse<Payment>>(`${this.api}/payments`, r, {
          headers: { 'Idempotency-Key': r.idempotency_key },
          context: silent(),
        })
        .pipe(map((x) => x.data))
    );
  }

  list(
    f: PaymentFilters & { limit?: number; cursor?: string },
  ): Observable<ListResponse<PaymentSummary>> {
    const { limit, cursor, ...rest } = f;
    return (
      this.demo((d) => d.list(rest, limit ?? 25, cursor)) ??
      this.http.get<ListResponse<PaymentSummary>>(`${this.api}/payments`, {
        params: cleanParams({ ...f }),
        context: silent(),
      })
    );
  }

  payment(id: string): Observable<Payment> {
    return this.demo((d) => d.get(id)) ?? this.get(`/payments/${id}`);
  }

  reverse(id: string, reason: string): Observable<Payment> {
    return (
      this.demo((d) => d.reverse(id, reason)) ??
      this.http
        .post<ItemResponse<Payment>>(
          `${this.api}/payments/${id}/reverse`,
          { reason },
          { context: silent() },
        )
        .pipe(map((x) => x.data))
    );
  }

  // ── Ledgers and defaulters ──────────────────────────────────────────────
  studentLedger(id: string): Observable<Ledger> {
    return this.demo((d) => d.studentLedger(id)) ?? this.get(`/fee-ledger/students/${id}`);
  }

  familyLedger(guardianId: string): Observable<Ledger> {
    return (
      this.demo((d) => d.familyLedger(guardianId)) ?? this.get(`/fee-ledger/families/${guardianId}`)
    );
  }

  defaulters(
    f: DefaulterFilters & { limit?: number; cursor?: string },
  ): Observable<ListResponse<Defaulter>> {
    const { limit, cursor, ...rest } = f;
    return (
      this.demo((d) => d.defaulters(rest, limit ?? 25, cursor)) ??
      this.http.get<ListResponse<Defaulter>>(`${this.api}/fee-defaulters`, {
        params: cleanParams({ ...f }),
        context: silent(),
      })
    );
  }

  /** Reminds guardians of fees due soon or overdue; `dry_run` only counts. */
  sendReminders(r: ReminderRequest): Observable<ReminderResult> {
    return (
      this.demo((d) => d.sendReminders(r)) ??
      this.http
        .post<ItemResponse<ReminderResult>>(`${this.api}/fee-reminders`, r, { context: silent() })
        .pipe(map((x) => x.data))
    );
  }

  /** The fee desk dashboard. */
  dashboard(branchId?: string): Observable<AccountantDashboard> {
    return (
      this.demo((d) => d.accountantDashboard()) ??
      this.get('/dashboard/accountant', { branch_id: branchId })
    );
  }
}
