import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, map, of, switchMap, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { cleanParams, type ItemResponse, type ListParams } from '../../../core/http/api.models';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import { PayrollDemoBackend } from './payroll.demo';
import type {
  Increment,
  IncrementInput,
  IncrementPreview,
  ContributionReport,
  Scheme,
  SchemeInput,
  SchemeMember,
  AttendanceRules,
  AdjustmentImport,
  AdjustmentInput,
  RunAdjustments,
  EmployeeSalary,
  Loan,
  LoanInput,
  TaxCertificate,
  TaxSlab,
  TaxTable,
  MyPayslip,
  PayAccount,
  Payslip,
  PayMode,
  SlipPaymentInput,
  PayslipOptions,
  EmailResult,
  PayrollRun,
  PayrollRunSummary,
  RunAction,
  RegisterFilter,
  SalaryComponent,
  SalaryComponentInput,
  SalaryRegister,
  SalaryRevisionInput,
  SalaryStructure,
  SalaryStructureInput,
  Claim,
  ClaimDecision,
  ClaimFile,
  ClaimInput,
  ClaimPayment,
  ClaimState,
  ReceiptLink,
} from './payroll.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

/** Payroll setup (M13, D049): components, structures, the salary register and salary revisions. */
@Injectable({ providedIn: 'root' })
export class PayrollApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: PayrollDemoBackend;

  private demo<T>(fn: (d: PayrollDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new PayrollDemoBackend());
    return defer(() => of(structuredClone(fn(d)) as T)).pipe(delay(300));
  }

  private req<T>(method: string, path: string, body?: unknown, params?: ListParams): Observable<T> {
    return this.http
      .request<ItemResponse<T>>(method, `${this.api}${path}`, {
        body,
        params: params ? cleanParams(params) : undefined,
        context: silent(),
      })
      .pipe(map((r) => r.data));
  }

  components(): Observable<SalaryComponent[]> {
    return this.demo((d) => d.listComponents()) ?? this.req('GET', '/payroll/components');
  }

  saveComponent(id: string | null, input: SalaryComponentInput): Observable<SalaryComponent> {
    return (
      this.demo((d) => d.saveComponent(id, input)) ??
      (id
        ? this.req('PUT', `/payroll/components/${id}`, input)
        : this.req('POST', '/payroll/components', input))
    );
  }

  structures(): Observable<SalaryStructure[]> {
    return this.demo((d) => d.listStructures()) ?? this.req('GET', '/payroll/structures');
  }

  saveStructure(id: string | null, input: SalaryStructureInput): Observable<SalaryStructure> {
    return (
      this.demo((d) => d.saveStructure(id, input)) ??
      (id
        ? this.req('PUT', `/payroll/structures/${id}`, input)
        : this.req('POST', '/payroll/structures', input))
    );
  }

  register(f: RegisterFilter): Observable<SalaryRegister> {
    return (
      this.demo((d) => d.register(f)) ??
      this.req('GET', '/payroll/salaries', undefined, {
        q: f.q || undefined,
        missing: f.missing || undefined,
      } as ListParams)
    );
  }

  salary(employeeId: string): Observable<EmployeeSalary> {
    return (
      this.demo((d) => d.salary(employeeId)) ??
      this.req('GET', `/payroll/employees/${employeeId}/salary`)
    );
  }

  revise(employeeId: string, input: SalaryRevisionInput): Observable<EmployeeSalary> {
    return (
      this.demo((d) => d.revise(employeeId, input)) ??
      this.req('POST', `/payroll/employees/${employeeId}/salary`, input)
    );
  }

  deleteRevision(employeeId: string, revisionId: string): Observable<EmployeeSalary> {
    return (
      this.demo((d) => d.deleteRevision(employeeId, revisionId)) ??
      this.req('DELETE', `/payroll/employees/${employeeId}/salary/${revisionId}`)
    );
  }

  account(employeeId: string): Observable<PayAccount> {
    return (
      this.demo((d) => d.account(employeeId)) ??
      this.req('GET', `/payroll/employees/${employeeId}/account`)
    );
  }

  setAccount(employeeId: string, a: PayAccount): Observable<PayAccount> {
    return (
      this.demo((d) => d.setAccount(employeeId, a)) ??
      this.req('PUT', `/payroll/employees/${employeeId}/account`, a)
    );
  }

  runs(year: number): Observable<PayrollRunSummary[]> {
    return (
      this.demo((d) => d.listRuns(year)) ??
      this.req('GET', '/payroll/runs', undefined, { year } as ListParams)
    );
  }

  createRun(branchId: string, period: string, note?: string): Observable<PayrollRun> {
    return (
      this.demo((d) => d.createRun(branchId, period, note)) ??
      this.req('POST', '/payroll/runs', { branch_id: branchId, period, note: note || undefined })
    );
  }

  run(id: string): Observable<PayrollRun> {
    return this.demo((d) => d.getRun(id)) ?? this.req('GET', `/payroll/runs/${id}`);
  }

  recompute(id: string): Observable<PayrollRun> {
    return this.demo((d) => d.recompute(id)) ?? this.req('POST', `/payroll/runs/${id}/compute`);
  }

  transition(id: string, action: RunAction): Observable<PayrollRun> {
    return (
      this.demo((d) => d.transition(id, action)) ??
      this.req('POST', `/payroll/runs/${id}/${action}`)
    );
  }

  pay(id: string, paidOn: string, reference?: string): Observable<PayrollRun> {
    return (
      this.demo((d) => d.pay(id, paidOn, reference)) ??
      this.req('POST', `/payroll/runs/${id}/pay`, {
        paid_on: paidOn,
        reference: reference || undefined,
      })
    );
  }

  deleteRun(id: string): Observable<void> {
    return (
      this.demo((d) => d.deleteRun(id)) ??
      this.http.delete<void>(`${this.api}/payroll/runs/${id}`, { context: silent() })
    );
  }

  payslip(runId: string, id: string): Observable<Payslip> {
    return (
      this.demo((d) => d.payslip(runId, id)) ??
      this.req('GET', `/payroll/runs/${runId}/payslips/${id}`)
    );
  }

  myPayslips(): Observable<MyPayslip[]> {
    return this.demo((d) => d.myPayslips()) ?? this.req('GET', '/my/payslips');
  }

  myPayslip(id: string): Observable<Payslip> {
    return this.demo((d) => d.myPayslip(id)) ?? this.req('GET', `/my/payslips/${id}`);
  }

  // ── Payslips out (P6, API D110) ──

  payslipOptions(): Observable<PayslipOptions> {
    return this.demo((d) => d.payslipOptions()) ?? this.req('GET', '/payroll/payslip-options');
  }

  setPayslipOptions(o: PayslipOptions): Observable<PayslipOptions> {
    return (
      this.demo((d) => d.setPayslipOptions(o)) ?? this.req('PUT', '/payroll/payslip-options', o)
    );
  }

  /** Emails a paid or locked run's payslips — all, or the ones given. */
  emailPayslips(runId: string, payslipIds?: string[]): Observable<EmailResult> {
    return (
      this.demo((d) => d.emailPayslips(runId, payslipIds)) ??
      this.req(
        'POST',
        `/payroll/runs/${runId}/email`,
        payslipIds ? { payslip_ids: payslipIds } : {},
      )
    );
  }

  // ── Holds and part-payments (P5, API D109) ──

  holdPayslip(runId: string, id: string, reason?: string): Observable<Payslip> {
    return (
      this.demo((d) => d.holdPayslip(runId, id, true, reason)) ??
      this.req('POST', `/payroll/runs/${runId}/payslips/${id}/hold`, {
        reason: reason?.trim() || undefined,
      })
    );
  }

  releasePayslip(runId: string, id: string): Observable<Payslip> {
    return (
      this.demo((d) => d.holdPayslip(runId, id, false)) ??
      this.req('POST', `/payroll/runs/${runId}/payslips/${id}/release`, {})
    );
  }

  setPayMode(runId: string, id: string, mode: PayMode): Observable<Payslip> {
    return (
      this.demo((d) => d.setPayMode(runId, id, mode)) ??
      this.req('PUT', `/payroll/runs/${runId}/payslips/${id}/pay-mode`, { pay_mode: mode })
    );
  }

  paySlip(runId: string, id: string, input: SlipPaymentInput): Observable<Payslip> {
    return (
      this.demo((d) => d.paySlip(runId, id, input)) ??
      this.req('POST', `/payroll/runs/${runId}/payslips/${id}/payments`, input)
    );
  }

  /** Bank transfer CSV of an approved, paid or locked run. */
  bankFile(id: string): Observable<Blob> {
    if (this.auth.isDemo()) {
      const d = (this.demoBackend ??= new PayrollDemoBackend());
      return defer(() => of(new Blob([d.bankCsv(id)], { type: 'text/csv' }))).pipe(delay(300));
    }
    return this.http.get(`${this.api}/payroll/runs/${id}/bank-file.csv`, {
      responseType: 'blob',
      context: silent(),
    });
  }

  // ── One-time pay per run (P1, API D105) ──

  adjustments(runId: string): Observable<RunAdjustments> {
    return (
      this.demo((d) => d.runAdjustments(runId)) ??
      this.req('GET', `/payroll/runs/${runId}/adjustments`)
    );
  }

  /** Saves one or many items, all or none. */
  addAdjustments(runId: string, items: AdjustmentInput[]): Observable<RunAdjustments> {
    return (
      this.demo((d) => d.addAdjustments(runId, items)) ??
      this.req('POST', `/payroll/runs/${runId}/adjustments`, { items })
    );
  }

  updateAdjustment(runId: string, id: string, input: AdjustmentInput): Observable<RunAdjustments> {
    return (
      this.demo((d) => d.updateAdjustment(runId, id, input)) ??
      this.req('PUT', `/payroll/runs/${runId}/adjustments/${id}`, input)
    );
  }

  deleteAdjustment(runId: string, id: string): Observable<RunAdjustments> {
    return (
      this.demo((d) => d.deleteAdjustment(runId, id)) ??
      this.req('DELETE', `/payroll/runs/${runId}/adjustments/${id}`)
    );
  }

  /** Reads a CSV/.xlsx file of one-time items; nothing is saved. The demo reads CSV only. */
  importAdjustments(runId: string, file: File): Observable<AdjustmentImport> {
    if (this.auth.isDemo()) {
      const d = (this.demoBackend ??= new PayrollDemoBackend());
      return defer(async () => {
        if (/\.xlsx$/i.test(file.name)) {
          throw new HttpErrorResponse({
            status: 422,
            error: {
              detail: 'The demo reads CSV files only. Save the sheet as CSV and try again.',
            },
          });
        }
        return structuredClone(d.importAdjustments(runId, await file.text()));
      });
    }
    const type = /\.xlsx$/i.test(file.name)
      ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      : 'text/csv';
    return this.http
      .post<ItemResponse<AdjustmentImport>>(
        `${this.api}/payroll/runs/${runId}/adjustments/import`,
        file,
        { headers: { 'Content-Type': type }, context: silent() },
      )
      .pipe(map((r) => r.data));
  }

  /** CSV listing the run's staff, ready to fill. */
  adjustmentTemplate(runId: string): Observable<Blob> {
    if (this.auth.isDemo()) {
      const d = (this.demoBackend ??= new PayrollDemoBackend());
      return defer(() => of(new Blob([d.adjustmentTemplate(runId)], { type: 'text/csv' })));
    }
    return this.http.get(`${this.api}/payroll/runs/${runId}/adjustments/template.csv`, {
      responseType: 'blob',
      context: silent(),
    });
  }

  /** Overrides a loan/advance recovery for the run; null clears it, 0 skips this month. */
  setRecovery(
    runId: string,
    loanId: string,
    amount: number | null,
    note = '',
  ): Observable<RunAdjustments> {
    return (
      this.demo((d) => d.setRecovery(runId, loanId, amount, note)) ??
      this.req('PUT', `/payroll/runs/${runId}/recoveries/${loanId}`, { amount_minor: amount, note })
    );
  }

  // ── Loans and tax (D051) ──

  loans(f: { employee_id?: string; status?: string } = {}): Observable<Loan[]> {
    return (
      this.demo((d) => d.listLoans(f)) ??
      this.req('GET', '/payroll/loans', undefined, {
        employee_id: f.employee_id || undefined,
        status: f.status || undefined,
      } as ListParams)
    );
  }

  loan(id: string): Observable<Loan> {
    return this.demo((d) => d.getLoan(id)) ?? this.req('GET', `/payroll/loans/${id}`);
  }

  createLoan(input: LoanInput): Observable<Loan> {
    return this.demo((d) => d.createLoan(input)) ?? this.req('POST', '/payroll/loans', input);
  }

  cancelLoan(id: string): Observable<Loan> {
    return this.demo((d) => d.cancelLoan(id)) ?? this.req('POST', `/payroll/loans/${id}/cancel`);
  }

  myLoans(): Observable<Loan[]> {
    return this.demo((d) => d.myLoans()) ?? this.req('GET', '/my/loans');
  }

  // ── Reimbursement claims (P7, D111) ──

  claims(f: { state?: ClaimState | ''; employee_id?: string } = {}): Observable<Claim[]> {
    return (
      this.demo((d) => d.claims(f)) ??
      this.req('GET', '/payroll/claims', undefined, {
        state: f.state || undefined,
        employee_id: f.employee_id,
      } as ListParams)
    );
  }

  claim(id: string): Observable<Claim> {
    return this.demo((d) => d.claim(id)) ?? this.req('GET', `/payroll/claims/${id}`);
  }

  decideClaim(id: string, input: ClaimDecision): Observable<Claim> {
    return (
      this.demo((d) => d.decideClaim(id, input)) ??
      this.req('POST', `/payroll/claims/${id}/decide`, input)
    );
  }

  payClaim(id: string, input: ClaimPayment): Observable<Claim> {
    return (
      this.demo((d) => d.payClaim(id, input)) ??
      this.req('POST', `/payroll/claims/${id}/pay`, input)
    );
  }

  receiptLink(id: string, fileId: string, mine = false): Observable<ReceiptLink> {
    const base = mine ? '/my/claims' : '/payroll/claims';
    return (
      this.demo((d) => d.receiptLink(id, fileId, mine)) ??
      this.req('GET', `${base}/${id}/receipts/${fileId}`)
    );
  }

  myClaims(): Observable<Claim[]> {
    return this.demo((d) => d.myClaims()) ?? this.req('GET', '/my/claims');
  }

  myClaim(id: string): Observable<Claim> {
    return this.demo((d) => d.myClaim(id)) ?? this.req('GET', `/my/claims/${id}`);
  }

  submitClaim(input: ClaimInput): Observable<Claim> {
    return this.demo((d) => d.submitClaim(input)) ?? this.req('POST', '/my/claims', input);
  }

  withdrawClaim(id: string): Observable<Claim> {
    return this.demo((d) => d.withdrawClaim(id)) ?? this.req('POST', `/my/claims/${id}/withdraw`);
  }

  /** Uploads a receipt straight to storage; it is attached when the claim is submitted. */
  uploadReceipt(file: File): Observable<ClaimFile> {
    const meta = { file_name: file.name, mime: file.type, size_bytes: file.size };
    const demo = this.demo((d) => d.registerReceipt(meta.file_name, meta.mime, meta.size_bytes));
    if (demo) return demo;
    return this.req<{ file_id: string; url: string; headers?: Record<string, string> }>(
      'POST',
      '/my/claims/receipts',
      meta,
    ).pipe(
      switchMap((t) =>
        this.http
          .put(t.url, file, { headers: t.headers })
          .pipe(map(() => ({ id: t.file_id, ...meta }))),
      ),
    );
  }

  taxSlabs(year?: number): Observable<TaxTable> {
    return (
      this.demo((d) => d.taxSlabs(year)) ??
      this.req('GET', '/payroll/tax-slabs', undefined, { fiscal_year: year } as ListParams)
    );
  }

  // ── Schemes (P3, D107) ──

  schemes(): Observable<Scheme[]> {
    return this.demo((d) => d.schemes()) ?? this.req('GET', '/payroll/schemes');
  }

  /** Adds (id null) or edits a scheme. */
  saveScheme(id: string | null, input: SchemeInput): Observable<Scheme> {
    return (
      this.demo((d) => d.saveScheme(id, input)) ??
      (id
        ? this.req('PUT', `/payroll/schemes/${id}`, input)
        : this.req('POST', '/payroll/schemes', input))
    );
  }

  deleteScheme(id: string): Observable<unknown> {
    return this.demo((d) => d.deleteScheme(id)) ?? this.req('DELETE', `/payroll/schemes/${id}`);
  }

  schemeMembers(id: string): Observable<SchemeMember[]> {
    return (
      this.demo((d) => d.schemeMembers(id)) ?? this.req('GET', `/payroll/schemes/${id}/members`)
    );
  }

  setSchemeMembers(
    id: string,
    members: { employee_id: string; member_number: string }[],
  ): Observable<SchemeMember[]> {
    return (
      this.demo((d) => d.setSchemeMembers(id, members)) ??
      this.req('PUT', `/payroll/schemes/${id}/members`, { members })
    );
  }

  contributions(id: string, from: string, to: string): Observable<ContributionReport> {
    return (
      this.demo((d) => d.contributions(id, from, to)) ??
      this.req('GET', `/payroll/schemes/${id}/contributions`, undefined, {
        from,
        to,
      } as ListParams)
    );
  }

  contributionsCsv(id: string, from: string, to: string): Observable<Blob> {
    if (this.auth.isDemo()) {
      const d = (this.demoBackend ??= new PayrollDemoBackend());
      return defer(() => of(new Blob([d.contributionsCsv(id, from, to)], { type: 'text/csv' })));
    }
    return this.http.get(`${this.api}/payroll/schemes/${id}/contributions.csv`, {
      params: { from, to },
      responseType: 'blob',
      context: silent(),
    });
  }

  /** Departments and designations for increment filters (GET /departments, /designations). */
  departments(): Observable<{ id: string; name: string }[]> {
    return this.demo((d) => d.departments()) ?? this.req('GET', '/departments');
  }

  designations(): Observable<{ id: string; name: string }[]> {
    return this.demo((d) => d.designations()) ?? this.req('GET', '/designations');
  }

  increments(): Observable<Increment[]> {
    return this.demo((d) => d.increments()) ?? this.req('GET', '/payroll/increments');
  }

  previewIncrement(input: IncrementInput): Observable<IncrementPreview> {
    return (
      this.demo((d) => d.previewIncrement(input)) ??
      this.req('POST', '/payroll/increments/preview', input)
    );
  }

  applyIncrement(input: IncrementInput): Observable<Increment> {
    return (
      this.demo((d) => d.applyIncrement(input)) ?? this.req('POST', '/payroll/increments', input)
    );
  }

  attendanceRules(): Observable<AttendanceRules> {
    return this.demo((d) => d.attendanceRules()) ?? this.req('GET', '/payroll/attendance-rules');
  }

  setAttendanceRules(rules: AttendanceRules): Observable<AttendanceRules> {
    return (
      this.demo((d) => d.setAttendanceRules(rules)) ??
      this.req('PUT', '/payroll/attendance-rules', rules)
    );
  }

  setTaxSlabs(year: number, slabs: TaxSlab[]): Observable<TaxTable> {
    return (
      this.demo((d) => d.setTaxSlabs(year, slabs)) ??
      this.req('PUT', '/payroll/tax-slabs', { fiscal_year: year, slabs })
    );
  }

  /** A staff member's certificate, or with `null` your own. */
  taxCertificate(employeeId: string | null, year?: number): Observable<TaxCertificate> {
    return (
      this.demo((d) => d.taxCertificate(employeeId, year)) ??
      this.req(
        'GET',
        employeeId ? `/payroll/employees/${employeeId}/tax-certificate` : '/my/tax-certificate',
        undefined,
        { fiscal_year: year } as ListParams,
      )
    );
  }

  /** Payslip PDF: one of a run's (`run`), all of a run's (`all`), or one of your own (`mine`). */
  pdf(
    target:
      | { run: string; payslip?: string }
      | { mine: string }
      | { certificate: string | null; year: number },
  ): Observable<Blob> {
    if (this.auth.isDemo()) {
      const detail = 'PDF downloads aren’t set up on this server.';
      return throwError(
        () =>
          new HttpErrorResponse({
            status: 503,
            error: { type: '', title: detail, status: 503, code: 'pdf_unavailable', detail },
          }),
      ).pipe(delay(300));
    }
    if ('certificate' in target) {
      const base = target.certificate
        ? `/payroll/employees/${target.certificate}/tax-certificate/pdf`
        : '/my/tax-certificate/pdf';
      return this.http.get(`${this.api}${base}`, {
        params: { fiscal_year: target.year },
        responseType: 'blob',
        context: silent(),
      });
    }
    const path =
      'mine' in target
        ? `/my/payslips/${target.mine}/pdf`
        : target.payslip
          ? `/payroll/runs/${target.run}/payslips/${target.payslip}/pdf`
          : `/payroll/runs/${target.run}/payslips.pdf`;
    return this.http.get(`${this.api}${path}`, { responseType: 'blob', context: silent() });
  }
}
