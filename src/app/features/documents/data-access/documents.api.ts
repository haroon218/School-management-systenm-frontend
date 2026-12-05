import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, map, of, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import {
  cleanParams,
  type ItemResponse,
  type ListParams,
  type ListResponse,
} from '../../../core/http/api.models';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import { DEMO_SLUG, DocumentsDemoBackend, fail } from './documents.demo';
import type {
  DocTemplate,
  IssueInput,
  Issued,
  IssuedDetail,
  IssuedFilter,
  Page,
  PreviewInput,
  StudentPick,
  TemplateInput,
  Variable,
  Verification,
} from './documents.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

interface StudentRow {
  id: string;
  full_name: string;
  admission_no: string;
  enrollment: { class_name: string; section_name?: string } | null;
}

/** Documents & certificates (M22): templates, issuing, the register and public verification. */
@Injectable({ providedIn: 'root' })
export class DocumentsApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: DocumentsDemoBackend;

  private demo<T>(fn: (d: DocumentsDemoBackend) => T, force = false): Observable<T> | null {
    if (!force && !this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new DocumentsDemoBackend());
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

  // ── Templates ──

  variables(): Observable<Variable[]> {
    return (
      this.demo((d) => d.variables()) ??
      this.req<{ items: Variable[] }>('GET', '/documents/variables')
    ).pipe(map((r) => r.items));
  }

  templates(all = false): Observable<DocTemplate[]> {
    return (
      this.demo((d) => ({ items: d.listTemplates(all) })) ??
      this.req<{ items: DocTemplate[] }>('GET', '/documents/templates', undefined, {
        all: all || undefined,
      })
    ).pipe(map((r) => r.items));
  }

  template(id: string): Observable<DocTemplate> {
    return this.demo((d) => d.template(id)) ?? this.req('GET', `/documents/templates/${id}`);
  }

  saveTemplate(id: string | null, input: TemplateInput): Observable<DocTemplate> {
    return (
      this.demo((d) => d.saveTemplate(id, input)) ??
      this.req(
        id ? 'PUT' : 'POST',
        id ? `/documents/templates/${id}` : '/documents/templates',
        input,
      )
    );
  }

  deleteTemplate(id: string): Observable<void> {
    return (
      this.demo((d) => d.deleteTemplate(id)) ?? this.req('DELETE', `/documents/templates/${id}`)
    );
  }

  installStarters(): Observable<DocTemplate[]> {
    return (
      this.demo((d) => ({ items: d.installStarters() })) ??
      this.req<{ items: DocTemplate[] }>('POST', '/documents/templates/starters')
    ).pipe(map((r) => r.items));
  }

  preview(input: PreviewInput): Observable<string> {
    return (
      this.demo((d) => d.preview(input)) ??
      this.req<{ html: string }>('POST', '/documents/preview', input)
    ).pipe(map((r) => r.html));
  }

  /** Students of a branch to issue to (search by name or admission number). */
  students(branchId: string, q: string): Observable<StudentPick[]> {
    return (
      this.demo((d) => d.students(branchId, q)) ??
      this.http
        .get<ListResponse<StudentRow>>(`${this.api}/students`, {
          params: cleanParams({ branch_id: branchId, q, status: 'active', limit: 50 }),
          context: silent(),
        })
        .pipe(
          map((r) =>
            r.data.map((s) => ({
              id: s.id,
              full_name: s.full_name,
              admission_no: s.admission_no,
              class_name: s.enrollment?.class_name ?? '',
              section_name: s.enrollment?.section_name ?? '',
            })),
          ),
        )
    );
  }

  // ── Issuing and the register ──

  issue(input: IssueInput): Observable<Issued[]> {
    return (
      this.demo((d) => d.issue(input)) ??
      this.req<{ items: Issued[] }>('POST', '/documents/issue', input)
    ).pipe(map((r) => r.items));
  }

  issued(f: IssuedFilter): Observable<Page<Issued>> {
    return (
      this.demo((d) => d.list(f)) ??
      this.http
        .get<ListResponse<Issued>>(`${this.api}/documents/issued`, {
          params: cleanParams({ limit: 25, ...f }),
          context: silent(),
        })
        .pipe(map((r) => ({ items: r.data, next_cursor: r.meta?.next_cursor ?? null })))
    );
  }

  get(id: string): Observable<IssuedDetail> {
    return this.demo((d) => d.get(id)) ?? this.req('GET', `/documents/issued/${id}`);
  }

  revoke(id: string, reason: string): Observable<Issued> {
    return (
      this.demo((d) => d.revoke(id, reason)) ??
      this.req('POST', `/documents/issued/${id}/revoke`, { reason })
    );
  }

  /** Printable HTML of several certificates (demo only; the real API serves a PDF). */
  bulkHtml(ids: string[]): Observable<string> | null {
    return this.demo((d) => d.bulkHtml(ids));
  }

  /** PDF of one certificate, or several in one file. Demo mode has no PDF service (503). */
  pdf(ids: string[]): Observable<Blob> {
    if (this.auth.isDemo()) {
      return throwError(() =>
        fail(
          503,
          'pdf_unavailable',
          'PDF downloads aren’t set up on this server — use Print instead.',
        ),
      ).pipe(delay(300));
    }
    return ids.length === 1
      ? this.http.get(`${this.api}/documents/issued/${ids[0]}/pdf`, {
          responseType: 'blob',
          context: silent(),
        })
      : this.http.post(
          `${this.api}/documents/issued/pdf`,
          { ids },
          { responseType: 'blob', context: silent() },
        );
  }

  // ── Public ──

  verify(slug: string, code: string): Observable<Verification> {
    return (
      this.demo((d) => d.verify(slug, code), environment.demoMode && slug === DEMO_SLUG) ??
      this.req('GET', `/public/verify/${encodeURIComponent(slug)}/${encodeURIComponent(code)}`)
    );
  }
}
