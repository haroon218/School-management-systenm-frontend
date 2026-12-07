import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, map, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { cleanParams, type ItemResponse } from '../../../core/http/api.models';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import type {
  ReportDefinition,
  ReportEntry,
  ReportResult,
  ReportView,
  Values,
} from './report.models';
import { ReportsDemoBackend } from './reports.demo';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

/** Where a report runs: the campus and academic year picked in the top bar. */
export interface ReportContext {
  branch_id?: string | null;
  academic_year_id?: string | null;
}

/** The report catalog (API D092). */
@Injectable({ providedIn: 'root' })
export class ReportsApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: ReportsDemoBackend;

  private demo<T>(fn: (d: ReportsDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new ReportsDemoBackend());
    return defer(() => of(structuredClone(fn(d)) as T)).pipe(delay(250));
  }

  private params(ctx: ReportContext, v: Values = {}): Record<string, string | number | boolean> {
    return cleanParams({
      ...v,
      branch_id: ctx.branch_id ?? undefined,
      academic_year_id: ctx.academic_year_id ?? undefined,
    });
  }

  catalog(): Observable<ReportEntry[]> {
    return (
      this.demo((d) => d.catalog()) ??
      this.http
        .get<ItemResponse<ReportEntry[]>>(`${this.api}/report-catalog/`, { context: silent() })
        .pipe(map((r) => r.data))
    );
  }

  describe(id: string, ctx: ReportContext): Observable<ReportDefinition> {
    return (
      this.demo((d) => d.describe(id)) ??
      this.http
        .get<ItemResponse<ReportDefinition>>(
          `${this.api}/report-catalog/${encodeURIComponent(id)}`,
          {
            params: this.params(ctx),
            context: silent(),
          },
        )
        .pipe(map((r) => r.data))
    );
  }

  run(id: string, ctx: ReportContext, v: Values): Observable<ReportResult> {
    return (
      this.demo((d) => d.run(id, v)) ??
      this.http
        .get<ItemResponse<ReportResult>>(
          `${this.api}/report-catalog/${encodeURIComponent(id)}/run`,
          {
            params: this.params(ctx, v),
            context: silent(),
          },
        )
        .pipe(map((r) => r.data))
    );
  }

  /** The export file (CSV or Excel) built by the API. Not available in demo mode. */
  export(id: string, ctx: ReportContext, v: Values, format: 'csv' | 'xlsx'): Observable<Blob> {
    return this.http.get(`${this.api}/report-catalog/${encodeURIComponent(id)}/export`, {
      params: this.params(ctx, { ...v, format }),
      responseType: 'blob',
      context: silent(),
    });
  }

  views(id: string): Observable<ReportView[]> {
    return (
      this.demo((d) => d.listViews(id)) ??
      this.http
        .get<ItemResponse<ReportView[]>>(
          `${this.api}/report-catalog/${encodeURIComponent(id)}/views`,
          {
            context: silent(),
          },
        )
        .pipe(map((r) => r.data))
    );
  }

  saveView(id: string, name: string, params: Values, shared: boolean): Observable<ReportView> {
    return (
      this.demo((d) => d.saveView(id, name, params, shared)) ??
      this.http
        .post<ItemResponse<ReportView>>(
          `${this.api}/report-catalog/${encodeURIComponent(id)}/views`,
          { name, params, shared },
          { context: silent() },
        )
        .pipe(map((r) => r.data))
    );
  }

  deleteView(viewId: string): Observable<void> {
    return (
      this.demo((d) => d.deleteView(viewId)) ??
      this.http.delete<void>(`${this.api}/report-views/${encodeURIComponent(viewId)}`, {
        context: silent(),
      })
    );
  }
}
