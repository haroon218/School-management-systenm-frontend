import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, map, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { cleanParams, type ItemResponse, type ListParams } from '../../../core/http/api.models';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import { FeesDemoBackend } from './fees.demo';
import type {
  ClassOption,
  DiscountType,
  DiscountTypeInput,
  FeeHead,
  FeeHeadInput,
  FeeLineInput,
  FeeStructure,
  FeeStructureCreate,
  FeeStructureSummary,
  InstallmentPlan,
  InstallmentPlanInput,
  StudentDiscount,
  StudentDiscountCreate,
  StudentOption,
} from './fees.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

/** Fee setup: heads, structures, installment plans, discount types and student discounts. */
@Injectable({ providedIn: 'root' })
export class FeesApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: FeesDemoBackend;

  /** The shared fee-setup demo state (invoices are computed from it). Null outside demo mode. */
  demoState(): FeesDemoBackend | null {
    return this.auth.isDemo() ? (this.demoBackend ??= new FeesDemoBackend()) : null;
  }

  private demo<T>(fn: (d: FeesDemoBackend) => T): Observable<T> | null {
    const d = this.demoState();
    if (!d) return null;
    return defer(() => of(structuredClone(fn(d)) as T)).pipe(delay(300));
  }

  private fetch<T>(path: string, params: ListParams = {}): Observable<T> {
    return this.http
      .get<ItemResponse<T>>(`${this.api}${path}`, { params: cleanParams(params) })
      .pipe(map((r) => r.data));
  }

  private send<T>(method: string, path: string, body?: unknown): Observable<T> {
    return this.http
      .request<ItemResponse<T> | null>(method, `${this.api}${path}`, { body, context: silent() })
      .pipe(map((r) => r?.data as T));
  }

  // ── Lookups ─────────────────────────────────────────────────────────────
  classes(branchId?: string): Observable<ClassOption[]> {
    return this.demo((d) => d.classes()) ?? this.fetch('/classes', { branch_id: branchId });
  }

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

  // ── Heads ───────────────────────────────────────────────────────────────
  heads(): Observable<FeeHead[]> {
    return this.demo((d) => d.listHeads()) ?? this.fetch('/fee-heads');
  }

  saveHead(id: string | null, input: FeeHeadInput): Observable<FeeHead> {
    return (
      this.demo((d) => d.saveHead(id, input)) ??
      (id ? this.send('PATCH', `/fee-heads/${id}`, input) : this.send('POST', '/fee-heads', input))
    );
  }

  deleteHead(id: string): Observable<void> {
    return this.demo((d) => d.deleteHead(id)) ?? this.send('DELETE', `/fee-heads/${id}`);
  }

  addDefaultHeads(): Observable<FeeHead[]> {
    return this.demo((d) => d.addDefaultHeads()) ?? this.send('POST', '/fee-heads/defaults');
  }

  // ── Structures ──────────────────────────────────────────────────────────
  structures(f: {
    academic_year_id?: string;
    branch_id?: string;
    class_id?: string;
  }): Observable<FeeStructureSummary[]> {
    return this.demo((d) => d.listStructures(f)) ?? this.fetch('/fee-structures', f);
  }

  structure(id: string): Observable<FeeStructure> {
    return this.demo((d) => d.getStructure(id)) ?? this.fetch(`/fee-structures/${id}`);
  }

  createStructure(input: FeeStructureCreate): Observable<FeeStructure> {
    return (
      this.demo((d) => d.createStructure(input)) ?? this.send('POST', '/fee-structures', input)
    );
  }

  updateStructure(
    id: string,
    patch: { name?: string; student_category?: string; is_active?: boolean },
  ): Observable<FeeStructure> {
    return (
      this.demo((d) => d.updateStructure(id, patch)) ??
      this.send('PATCH', `/fee-structures/${id}`, patch)
    );
  }

  replaceLines(id: string, lines: FeeLineInput[]): Observable<FeeStructure> {
    return (
      this.demo((d) => d.replaceLines(id, lines)) ??
      this.send('PUT', `/fee-structures/${id}/lines`, { lines })
    );
  }

  deleteStructure(id: string): Observable<void> {
    return this.demo((d) => d.deleteStructure(id)) ?? this.send('DELETE', `/fee-structures/${id}`);
  }

  savePlan(
    structureId: string,
    planId: string | null,
    input: InstallmentPlanInput,
  ): Observable<InstallmentPlan> {
    return (
      this.demo((d) => d.savePlan(structureId, planId, input)) ??
      (planId
        ? this.send('PATCH', `/installment-plans/${planId}`, input)
        : this.send('POST', `/fee-structures/${structureId}/installment-plans`, input))
    );
  }

  deletePlan(id: string): Observable<void> {
    return this.demo((d) => d.deletePlan(id)) ?? this.send('DELETE', `/installment-plans/${id}`);
  }

  // ── Discounts ───────────────────────────────────────────────────────────
  discountTypes(): Observable<DiscountType[]> {
    return this.demo((d) => d.listTypes()) ?? this.fetch('/discount-types');
  }

  saveDiscountType(id: string | null, input: DiscountTypeInput): Observable<DiscountType> {
    return (
      this.demo((d) => d.saveType(id, input)) ??
      (id
        ? this.send('PATCH', `/discount-types/${id}`, input)
        : this.send('POST', '/discount-types', input))
    );
  }

  deleteDiscountType(id: string): Observable<void> {
    return this.demo((d) => d.deleteType(id)) ?? this.send('DELETE', `/discount-types/${id}`);
  }

  studentDiscounts(f: {
    status?: string;
    academic_year_id?: string;
    student_id?: string;
  }): Observable<StudentDiscount[]> {
    return this.demo((d) => d.listDiscounts(f)) ?? this.fetch('/student-discounts', f);
  }

  grantDiscount(input: StudentDiscountCreate): Observable<StudentDiscount> {
    return (
      this.demo((d) => d.grant(input, this.auth.can('fees.discount.approve'))) ??
      this.send('POST', '/student-discounts', input)
    );
  }

  decideDiscount(
    id: string,
    action: 'approve' | 'reject' | 'revoke',
    note?: string,
  ): Observable<StudentDiscount> {
    return (
      this.demo((d) => d.decide(id, action, note)) ??
      this.send('POST', `/student-discounts/${id}/${action}`, { note: note || undefined })
    );
  }
}
