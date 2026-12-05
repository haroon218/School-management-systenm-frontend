import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, map, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { cleanParams, type ItemResponse, type ListParams } from '../../../core/http/api.models';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import { PayrollDemoBackend } from './payroll.demo';
import type {
  EmployeeSalary,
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
}
