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
import { FeesApi } from './fees.api';
import { InvoicesDemoBackend } from './invoices.demo';
import type {
  BatchPreview,
  BatchRequest,
  Invoice,
  InvoiceBatch,
  InvoiceSummary,
  SectionOption,
} from './invoices.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

/** Invoice batches (generation), invoices, void and fine waivers. */
@Injectable({ providedIn: 'root' })
export class InvoicesApi {
  private readonly http = inject(HttpClient);
  private readonly fees = inject(FeesApi);
  private readonly api = environment.apiUrl;
  private demoBackend?: InvoicesDemoBackend;

  /** The shared invoices demo backend (payments build on it); null outside demo mode. */
  demoState(): InvoicesDemoBackend | null {
    const state = this.fees.demoState();
    if (!state) return null;
    return (this.demoBackend ??= new InvoicesDemoBackend(state));
  }

  private demo<T>(fn: (d: InvoicesDemoBackend) => T): Observable<T> | null {
    const d = this.demoState();
    if (!d) return null;
    return defer(() => of(structuredClone(fn(d)) as T)).pipe(delay(300));
  }

  private send<T>(method: string, path: string, body?: unknown): Observable<T> {
    return this.http
      .request<ItemResponse<T>>(method, `${this.api}${path}`, { body, context: silent() })
      .pipe(map((r) => r.data));
  }

  sections(f: { academic_year_id?: string; branch_id?: string }): Observable<SectionOption[]> {
    return (
      this.demo((d) => d.sections()) ??
      this.http
        .get<ItemResponse<SectionOption[]>>(`${this.api}/sections`, {
          params: cleanParams(f),
          context: silent(),
        })
        .pipe(map((r) => r.data))
    );
  }

  previewBatch(r: BatchRequest): Observable<BatchPreview> {
    return this.demo((d) => d.previewBatch(r)) ?? this.send('POST', '/invoice-batches/preview', r);
  }

  createBatch(r: BatchRequest): Observable<InvoiceBatch> {
    return this.demo((d) => d.createBatch(r)) ?? this.send('POST', '/invoice-batches', r);
  }

  batch(id: string): Observable<InvoiceBatch> {
    return (
      this.demo((d) => d.getBatch(id)) ??
      this.http
        .get<ItemResponse<InvoiceBatch>>(`${this.api}/invoice-batches/${id}`, { context: silent() })
        .pipe(map((r) => r.data))
    );
  }

  batches(): Observable<InvoiceBatch[]> {
    return (
      this.demo((d) => d.listBatches()) ??
      this.http
        .get<ItemResponse<InvoiceBatch[]>>(`${this.api}/invoice-batches`)
        .pipe(map((r) => r.data))
    );
  }

  list(params: ListParams): Observable<ListResponse<InvoiceSummary>> {
    const { limit, cursor, ...f } = params;
    return (
      this.demo((d) =>
        d.list(f as Record<string, string>, Number(limit ?? 25), cursor as string | undefined),
      ) ??
      this.http.get<ListResponse<InvoiceSummary>>(`${this.api}/invoices`, {
        params: cleanParams(params),
      })
    );
  }

  get(id: string): Observable<Invoice> {
    return (
      this.demo((d) => d.get(id)) ??
      this.http.get<ItemResponse<Invoice>>(`${this.api}/invoices/${id}`).pipe(map((r) => r.data))
    );
  }

  void(id: string, reason: string): Observable<Invoice> {
    return (
      this.demo((d) => d.void(id, reason)) ?? this.send('POST', `/invoices/${id}/void`, { reason })
    );
  }

  applyLateFees(
    branchId: string,
  ): Observable<{ as_of: string; invoices: number; total_minor: number }> {
    return (
      this.demo((d) => d.applyLateFees()) ??
      this.send('POST', '/invoices/late-fees', { branch_id: branchId })
    );
  }

  waiveFine(id: string, amount_minor: number, reason: string): Observable<Invoice> {
    return (
      this.demo((d) => d.waiveFine(id, amount_minor, reason)) ??
      this.send('POST', `/invoices/${id}/waive-fine`, { amount_minor, reason })
    );
  }
}
