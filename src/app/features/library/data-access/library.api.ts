import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, map, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import {
  cleanParams,
  type ItemResponse,
  type ListMeta,
  type ListParams,
  type ListResponse,
} from '../../../core/http/api.models';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import { LibraryDemoBackend } from './library.demo';
import type {
  Book,
  BookInput,
  BookSummary,
  Borrower,
  BorrowerCard,
  Child,
  CopiesInput,
  Copy,
  CopyInput,
  CopyWithBook,
  Issue,
  IssueInput,
  LibrarySummary,
  LoanTab,
  MyLibrary,
  Popular,
  Reservation,
  ReservationInput,
  ReturnInput,
} from './library.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

export interface Paged<T> {
  items: T[];
  meta: ListMeta;
}

/** Library catalog and circulation (M16, D059/D060). */
@Injectable({ providedIn: 'root' })
export class LibraryApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: LibraryDemoBackend;

  private demo<T>(fn: (d: LibraryDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new LibraryDemoBackend());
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

  private list<T>(path: string, params: object): Observable<Paged<T>> {
    return this.http
      .get<ListResponse<T>>(`${this.api}${path}`, {
        params: cleanParams(params as ListParams),
        context: silent(),
      })
      .pipe(map((r) => ({ items: r.data, meta: r.meta })));
  }

  // ── Catalog ──

  books(q = '', category = '', cursor?: string): Observable<Paged<BookSummary>> {
    return (
      this.demo((d) => ({ items: d.listBooks(q, category), meta: { has_more: false } })) ??
      this.list<BookSummary>('/library/books', { q, category, cursor, limit: 50 })
    );
  }

  categories(): Observable<string[]> {
    return this.demo((d) => d.categories()) ?? this.req('GET', '/library/categories');
  }

  book(id: string): Observable<Book> {
    return this.demo((d) => d.book(id)) ?? this.req('GET', `/library/books/${id}`);
  }

  createBook(input: BookInput): Observable<Book> {
    return this.demo((d) => d.createBook(input)) ?? this.req('POST', '/library/books', input);
  }

  updateBook(id: string, input: BookInput): Observable<Book> {
    return (
      this.demo((d) => d.updateBook(id, input)) ?? this.req('PUT', `/library/books/${id}`, input)
    );
  }

  deleteBook(id: string): Observable<void> {
    return this.demo((d) => d.deleteBook(id)) ?? this.req('DELETE', `/library/books/${id}`);
  }

  addCopies(bookId: string, input: CopiesInput): Observable<Book> {
    return (
      this.demo((d) => d.addCopies(bookId, input)) ??
      this.req('POST', `/library/books/${bookId}/copies`, input)
    );
  }

  updateCopy(id: string, input: CopyInput): Observable<Copy> {
    return (
      this.demo((d) => d.updateCopy(id, input)) ?? this.req('PUT', `/library/copies/${id}`, input)
    );
  }

  lookup(code: string): Observable<CopyWithBook> {
    return (
      this.demo((d) => d.lookup(code)) ??
      this.req('GET', '/library/copies/lookup', undefined, { code })
    );
  }

  // ── Circulation ──

  issues(status: LoanTab | '' = '', cursor?: string): Observable<Paged<Issue>> {
    return (
      this.demo((d) => ({ items: d.listIssues(status), meta: { has_more: false } })) ??
      this.list<Issue>('/library/issues', { status, cursor, limit: 50 })
    );
  }

  borrowers(q: string): Observable<Borrower[]> {
    return (
      this.demo((d) => d.borrowers(q)) ?? this.req('GET', '/library/borrowers', undefined, { q })
    );
  }

  card(type: string, id: string): Observable<BorrowerCard> {
    return (
      this.demo((d) => d.card(type, id)) ?? this.req('GET', `/library/borrowers/${type}/${id}`)
    );
  }

  issue(input: IssueInput): Observable<Issue> {
    return this.demo((d) => d.issue(input)) ?? this.req('POST', '/library/issues', input);
  }

  returnBook(input: ReturnInput): Observable<Issue> {
    return this.demo((d) => d.returnBook(input)) ?? this.req('POST', '/library/returns', input);
  }

  renew(id: string): Observable<Issue> {
    return this.demo((d) => d.renew(id)) ?? this.req('POST', `/library/issues/${id}/renew`);
  }

  settleFine(id: string, action: 'collect' | 'waive'): Observable<Issue> {
    return (
      this.demo((d) => d.settleFine(id, action)) ??
      this.req('POST', `/library/issues/${id}/fine`, { action })
    );
  }

  reservations(): Observable<Reservation[]> {
    return this.demo((d) => d.reservations()) ?? this.req('GET', '/library/reservations');
  }

  reserve(input: ReservationInput): Observable<Reservation> {
    return this.demo((d) => d.reserve(input)) ?? this.req('POST', '/library/reservations', input);
  }

  cancelReservation(id: string): Observable<void> {
    return (
      this.demo((d) => d.cancelReservation(id)) ?? this.req('DELETE', `/library/reservations/${id}`)
    );
  }

  summary(): Observable<LibrarySummary> {
    return this.demo((d) => d.summary()) ?? this.req('GET', '/library/summary');
  }

  popular(): Observable<Popular[]> {
    return this.demo((d) => d.popular()) ?? this.req('GET', '/library/reports/popular');
  }

  // ── Families ──

  myChildren(): Observable<Child[]> {
    return (
      this.demo((d) => d.myChildren()) ??
      this.req<Child[]>('GET', '/my/homework/children').pipe(map((c) => c ?? []))
    );
  }

  myLibrary(studentId: string): Observable<MyLibrary> {
    return (
      this.demo((d) => d.myLibrary(studentId)) ??
      this.req('GET', '/my/library', undefined, { student_id: studentId })
    );
  }
}
