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
import { AdmissionsDemoBackend, DEMO_SLUG } from './admissions.demo';
import type {
  AdmissionForm,
  Application,
  ApplicationFilter,
  ApplicationInput,
  ApplicationSummary,
  DecisionInput,
  Enquiry,
  EnquiryFilter,
  EnquiryInput,
  EnquiryStatus,
  EnquirySummary,
  EnrolInput,
  FollowupInput,
  FormInput,
  Lookups,
  Page,
  PublicForm,
  PublicReceipt,
  Seat,
  SectionSeat,
  Summary,
} from './admissions.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

/** Admissions (M05): enquiries, applications, seats, the form builder and the public form. */
@Injectable({ providedIn: 'root' })
export class AdmissionsApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: AdmissionsDemoBackend;

  private demo<T>(fn: (d: AdmissionsDemoBackend) => T, force = false): Observable<T> | null {
    if (!force && !this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new AdmissionsDemoBackend());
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

  private page<T>(path: string, params: ListParams): Observable<Page<T>> {
    return this.http
      .get<ListResponse<T>>(`${this.api}${path}`, {
        params: cleanParams({ limit: 25, ...params }),
        context: silent(),
      })
      .pipe(map((r) => ({ items: r.data, next_cursor: r.meta?.next_cursor ?? null })));
  }

  // ── Branch views ──

  lookups(branchId: string): Observable<Lookups> {
    return (
      this.demo((d) => d.lookups(branchId)) ??
      this.req('GET', '/admissions/lookups', undefined, { branch_id: branchId })
    );
  }

  summary(branchId: string): Observable<Summary> {
    return (
      this.demo((d) => d.summary(branchId)) ??
      this.req('GET', '/admissions/summary', undefined, { branch_id: branchId })
    );
  }

  seats(branchId: string): Observable<Seat[]> {
    return (
      this.demo((d) => d.seats(branchId)) ??
      this.req('GET', '/admissions/seats', undefined, { branch_id: branchId })
    );
  }

  // ── Enquiries ──

  enquiries(f: EnquiryFilter): Observable<Page<EnquirySummary>> {
    return (
      this.demo((d) => d.enquiryList(f)) ??
      this.page<EnquirySummary>('/admissions/enquiries', { ...f, due: f.due || undefined })
    );
  }

  enquiry(id: string): Observable<Enquiry> {
    return this.demo((d) => d.enquiry(id)) ?? this.req('GET', `/admissions/enquiries/${id}`);
  }

  saveEnquiry(id: string | null, input: EnquiryInput): Observable<Enquiry> {
    return (
      this.demo((d) => d.saveEnquiry(id, input)) ??
      (id
        ? this.req('PUT', `/admissions/enquiries/${id}`, input)
        : this.req('POST', '/admissions/enquiries', input))
    );
  }

  setEnquiryStatus(
    id: string,
    status: EnquiryStatus,
    lostReason: string | null,
  ): Observable<Enquiry> {
    return (
      this.demo((d) => d.setEnquiryStatus(id, status, lostReason)) ??
      this.req('POST', `/admissions/enquiries/${id}/status`, { status, lost_reason: lostReason })
    );
  }

  deleteEnquiry(id: string): Observable<void> {
    return (
      this.demo((d) => d.deleteEnquiry(id)) ??
      this.req<void>('DELETE', `/admissions/enquiries/${id}`)
    );
  }

  addFollowup(id: string, input: FollowupInput): Observable<Enquiry> {
    return (
      this.demo((d) => d.addFollowup(id, input)) ??
      this.req('POST', `/admissions/enquiries/${id}/followups`, input)
    );
  }

  // ── Applications ──

  applications(f: ApplicationFilter): Observable<Page<ApplicationSummary>> {
    return (
      this.demo((d) => d.appList(f)) ??
      this.page<ApplicationSummary>('/admissions/applications', { ...f })
    );
  }

  application(id: string): Observable<Application> {
    return this.demo((d) => d.app(id)) ?? this.req('GET', `/admissions/applications/${id}`);
  }

  saveApplication(id: string | null, input: ApplicationInput): Observable<Application> {
    return (
      this.demo((d) => (id ? d.updateApp(id, input) : d.createApp(input))) ??
      (id
        ? this.req('PUT', `/admissions/applications/${id}`, input)
        : this.req('POST', '/admissions/applications', input))
    );
  }

  scheduleTest(id: string, testAt: string, venue: string | null): Observable<Application> {
    return (
      this.demo((d) => d.scheduleTest(id, testAt, venue)) ??
      this.req('POST', `/admissions/applications/${id}/test`, { test_at: testAt, venue })
    );
  }

  recordScore(
    id: string,
    score: number | null,
    max: number | null,
    remarks: string | null,
  ): Observable<Application> {
    return (
      this.demo((d) => d.recordScore(id, score, max, remarks)) ??
      this.req('POST', `/admissions/applications/${id}/score`, { score, max, remarks })
    );
  }

  recordFee(id: string, paid: boolean, reference: string | null): Observable<Application> {
    return (
      this.demo((d) => d.recordFee(id, paid, reference)) ??
      this.req('POST', `/admissions/applications/${id}/fee`, { paid, reference })
    );
  }

  decide(id: string, input: DecisionInput): Observable<Application> {
    return (
      this.demo((d) => d.decide(id, input)) ??
      this.req('POST', `/admissions/applications/${id}/decision`, input)
    );
  }

  withdraw(id: string, reason: string | null): Observable<Application> {
    return (
      this.demo((d) => d.withdraw(id, reason)) ??
      this.req('POST', `/admissions/applications/${id}/withdraw`, { reason })
    );
  }

  sections(id: string): Observable<SectionSeat[]> {
    return (
      this.demo((d) => d.sections(id)) ?? this.req('GET', `/admissions/applications/${id}/sections`)
    );
  }

  enrol(id: string, input: EnrolInput): Observable<Application> {
    return (
      this.demo((d) => d.enrol(id, input)) ??
      this.req('POST', `/admissions/applications/${id}/enrol`, input)
    );
  }

  // ── Form builder ──

  form(branchId: string): Observable<AdmissionForm> {
    return (
      this.demo((d) => d.form(branchId)) ??
      this.req('GET', '/admissions/form', undefined, { branch_id: branchId })
    );
  }

  saveForm(branchId: string, input: FormInput): Observable<AdmissionForm> {
    return (
      this.demo((d) => d.saveForm(branchId, input)) ??
      this.req('PUT', '/admissions/form', input, { branch_id: branchId })
    );
  }

  // ── Public (no session). Dev builds serve the demo school's form from memory. ──

  private publicDemo(slug: string): boolean {
    return this.auth.isDemo() || (environment.demoMode && slug === DEMO_SLUG);
  }

  publicForm(slug: string, branch: string): Observable<PublicForm> {
    return (
      this.demo((d) => d.publicForm(slug, branch), this.publicDemo(slug)) ??
      this.req(
        'GET',
        `/public/admissions/${encodeURIComponent(slug)}/${encodeURIComponent(branch)}`,
      )
    );
  }

  publicApply(slug: string, branch: string, input: ApplicationInput): Observable<PublicReceipt> {
    return (
      this.demo((d) => d.publicApply(slug, branch, input), this.publicDemo(slug)) ??
      this.req(
        'POST',
        `/public/admissions/${encodeURIComponent(slug)}/${encodeURIComponent(branch)}/applications`,
        input,
      )
    );
  }
}
