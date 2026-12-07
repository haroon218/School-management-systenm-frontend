import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, defer, delay, map, of, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import {
  cleanParams,
  type ItemResponse,
  type ListParams,
  type ListResponse,
} from '../../../core/http/api.models';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import { StaffDemoBackend } from './staff.demo';
import type {
  Contract,
  ContractInput,
  Department,
  Designation,
  Employee,
  EmployeeDocument,
  EmployeeExit,
  EmployeeInput,
  ExitInput,
  SettlementStatus,
  EmployeeStatus,
  EmployeeSummary,
  SectionRef,
  StaffFilters,
  TeacherAssignment,
  StaffRole,
} from './staff.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

/** Employees (M06 basic) plus the lookups the staff screens need. */
@Injectable({ providedIn: 'root' })
export class StaffApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: StaffDemoBackend;

  private demo<T>(fn: (d: StaffDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new StaffDemoBackend());
    return defer(() => of(structuredClone(fn(d)) as T)).pipe(delay(300));
  }

  private fetch<T>(path: string, params: ListParams = {}, quiet = false): Observable<T> {
    return this.http
      .get<ItemResponse<T>>(`${this.api}${path}`, {
        params: cleanParams(params),
        context: quiet ? silent() : undefined,
      })
      .pipe(map((r) => r.data));
  }

  private send<T>(method: string, path: string, body?: unknown): Observable<T> {
    return this.http
      .request<ItemResponse<T>>(method, `${this.api}${path}`, { body, context: silent() })
      .pipe(map((r) => r.data));
  }

  departments(): Observable<Department[]> {
    return this.demo((d) => d.departments()) ?? this.fetch('/departments');
  }

  designations(): Observable<Designation[]> {
    return this.demo((d) => d.designations()) ?? this.fetch('/designations');
  }

  list(
    f: Partial<StaffFilters> & { branch_id?: string },
    page: { limit: number; cursor?: string },
  ): Observable<ListResponse<EmployeeSummary>> {
    return (
      this.demo((d) => d.list(f, page.limit, page.cursor)) ??
      this.http.get<ListResponse<EmployeeSummary>>(`${this.api}/employees`, {
        params: cleanParams({ ...f, ...page } as ListParams),
      })
    );
  }

  /** Silent: the profile page shows its own not-found / error state. */
  get(id: string): Observable<Employee> {
    return this.demo((d) => d.get(id)) ?? this.fetch(`/employees/${id}`, {}, true);
  }

  create(input: EmployeeInput): Observable<Employee> {
    return this.demo((d) => d.create(input)) ?? this.send('POST', '/employees', input);
  }

  update(id: string, patch: EmployeeInput): Observable<Employee> {
    return this.demo((d) => d.update(id, patch)) ?? this.send('PATCH', `/employees/${id}`, patch);
  }

  /** Roles for the “Give login” drawer. */
  roles(): Observable<StaffRole[]> {
    if (this.auth.isDemo()) return of([]);
    return this.fetch('/roles', {}, true);
  }

  /** Invites the employee to sign in with one role and links the login (D089). */
  inviteLogin(id: string, roleId: string): Observable<Employee> {
    return this.send('POST', `/employees/${id}/login`, { role_id: roleId });
  }

  setStatus(id: string, status: EmployeeStatus, exitDate?: string): Observable<Employee> {
    return (
      this.demo((d) => d.setStatus(id, status, exitDate)) ??
      this.send('POST', `/employees/${id}/status`, { status, exit_date: exitDate })
    );
  }

  /** Silent: needs academics.structure.view, which not every HR user has. */
  assignments(employeeId: string, yearId?: string): Observable<TeacherAssignment[]> {
    return (
      this.demo((d) => d.assignments(employeeId, yearId)) ??
      this.fetch(
        '/teacher-assignments',
        { employee_id: employeeId, academic_year_id: yearId },
        true,
      )
    );
  }

  sections(yearId?: string, branchId?: string): Observable<SectionRef[]> {
    return (
      this.demo((d) => d.sections(yearId)) ??
      this.fetch('/sections', { academic_year_id: yearId, branch_id: branchId }, true)
    );
  }

  // ── HR records (D048) ──

  contracts(id: string): Observable<Contract[]> {
    return this.demo((d) => d.contracts(id)) ?? this.fetch(`/employees/${id}/contracts`, {}, true);
  }

  saveContract(id: string, contractId: string | null, input: ContractInput): Observable<Contract> {
    return (
      this.demo((d) => d.saveContract(id, contractId, input)) ??
      (contractId
        ? this.send('PUT', `/employees/${id}/contracts/${contractId}`, input)
        : this.send('POST', `/employees/${id}/contracts`, input))
    );
  }

  deleteContract(id: string, contractId: string): Observable<unknown> {
    return (
      this.demo((d) => d.deleteContract(id, contractId)) ??
      this.http.delete(`${this.api}/employees/${id}/contracts/${contractId}`, { context: silent() })
    );
  }

  documents(id: string): Observable<EmployeeDocument[]> {
    return this.demo((d) => d.documents(id)) ?? this.fetch(`/employees/${id}/documents`, {}, true);
  }

  addDocument(
    id: string,
    type: string,
    fileId: string,
    file: { name: string; size: number; type: string },
  ): Observable<EmployeeDocument> {
    return (
      this.demo((d) => d.addDocument(id, type, fileId, file)) ??
      this.send('POST', `/employees/${id}/documents`, { type, file_id: fileId })
    );
  }

  verifyDocument(id: string, docId: string): Observable<EmployeeDocument> {
    return (
      this.demo((d) => d.verifyDocument(id, docId)) ??
      this.send('POST', `/employees/${id}/documents/${docId}/verify`)
    );
  }

  removeDocument(id: string, docId: string): Observable<unknown> {
    return (
      this.demo((d) => d.removeDocument(id, docId)) ??
      this.http.delete(`${this.api}/employees/${id}/documents/${docId}`, { context: silent() })
    );
  }

  /** Resolves null when no exit is recorded (404). */
  exit(id: string): Observable<EmployeeExit | null> {
    return (
      this.demo((d) => d.exit(id)) ??
      this.http
        .get<ItemResponse<EmployeeExit>>(`${this.api}/employees/${id}/exit`, { context: silent() })
        .pipe(
          map((r) => r.data),
          catchError((e: unknown) =>
            e instanceof HttpErrorResponse && e.status === 404 ? of(null) : throwError(() => e),
          ),
        )
    );
  }

  recordExit(id: string, input: ExitInput): Observable<EmployeeExit> {
    return (
      this.demo((d) => d.recordExit(id, input)) ?? this.send('POST', `/employees/${id}/exit`, input)
    );
  }

  settleExit(id: string, status: SettlementStatus, note?: string): Observable<EmployeeExit> {
    return (
      this.demo((d) => d.settleExit(id, status, note)) ??
      this.send('POST', `/employees/${id}/exit/settlement`, { status, note: note || undefined })
    );
  }

  undoExit(id: string): Observable<Employee> {
    return this.demo((d) => d.undoExit(id)) ?? this.send('DELETE', `/employees/${id}/exit`);
  }
}
