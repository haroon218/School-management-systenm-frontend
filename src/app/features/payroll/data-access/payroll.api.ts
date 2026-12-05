import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, map, of, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { cleanParams, type ItemResponse, type ListParams } from '../../../core/http/api.models';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import { PayrollDemoBackend } from './payroll.demo';
import type {
  EmployeeSalary,
  MyPayslip,
  PayAccount,
  Payslip,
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

  /** Payslip PDF: one of a run's (`run`), all of a run's (`all`), or one of your own (`mine`). */
  pdf(target: { run: string; payslip?: string } | { mine: string }): Observable<Blob> {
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
    const path =
      'mine' in target
        ? `/my/payslips/${target.mine}/pdf`
        : target.payslip
          ? `/payroll/runs/${target.run}/payslips/${target.payslip}/pdf`
          : `/payroll/runs/${target.run}/payslips.pdf`;
    return this.http.get(`${this.api}${path}`, { responseType: 'blob', context: silent() });
  }
}
