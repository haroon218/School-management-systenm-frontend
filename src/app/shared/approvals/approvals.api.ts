import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, map, of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth/auth.service';
import { cleanParams, type ItemResponse, type ListParams } from '../../core/http/api.models';
import { SILENT_ERRORS } from '../../core/http/error.interceptor';
import { ApprovalsDemo } from './approvals.demo';
import type {
  ApprovalRequest,
  ApprovalSetup,
  Delegation,
  DelegationInput,
  Inbox,
  RequestFilter,
  RequestType,
  Workflow,
  WorkflowInput,
} from './approvals.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

/** Approval workflows (H1): workflows, the inbox, request progress and delegations. Shared so item pages
 * (leave, bills, POs…) can show where their approval stands. */
@Injectable({ providedIn: 'root' })
export class ApprovalsApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = `${environment.apiUrl}/approvals`;
  private demoBackend?: ApprovalsDemo;

  private demo<T>(fn: (d: ApprovalsDemo) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new ApprovalsDemo());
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

  setup(): Observable<ApprovalSetup> {
    return this.demo((d) => d.setup()) ?? this.req('GET', '/setup');
  }

  workflows(): Observable<Workflow[]> {
    return this.demo((d) => d.listWorkflows()) ?? this.req('GET', '/workflows');
  }

  saveWorkflow(id: string | null, input: WorkflowInput): Observable<Workflow> {
    return (
      this.demo((d) => d.saveWorkflow(id, input)) ??
      (id ? this.req('PUT', `/workflows/${id}`, input) : this.req('POST', '/workflows', input))
    );
  }

  deleteWorkflow(id: string): Observable<void> {
    return this.demo((d) => d.deleteWorkflow(id)) ?? this.req<void>('DELETE', `/workflows/${id}`);
  }

  inbox(): Observable<Inbox> {
    return this.demo((d) => d.inbox()) ?? this.req('GET', '/inbox');
  }

  requests(f: RequestFilter): Observable<ApprovalRequest[]> {
    return (
      this.demo((d) => d.list(f)) ??
      this.req('GET', '/requests', undefined, {
        status: f.status || undefined,
        type: f.type || undefined,
        mine: f.mine ? 'true' : undefined,
      })
    );
  }

  request(id: string): Observable<ApprovalRequest> {
    return this.demo((d) => d.get(id)) ?? this.req('GET', `/requests/${id}`);
  }

  /** The latest approval of an item, or null when it never went through a workflow. */
  subject(type: RequestType, id: string): Observable<ApprovalRequest | null> {
    return (
      this.demo((d) => d.subject(type, id)) ??
      this.req<{ request: ApprovalRequest | null }>('GET', '/subject', undefined, { type, id })
    ).pipe(map((r) => r.request));
  }

  act(id: string, approve: boolean, note: string): Observable<ApprovalRequest> {
    return (
      this.demo((d) => d.act(id, approve, note)) ??
      this.req('POST', `/requests/${id}/${approve ? 'approve' : 'reject'}`, {
        note: note.trim() || undefined,
      })
    );
  }

  delegations(all = false): Observable<Delegation[]> {
    return (
      this.demo((d) => d.listDelegations()) ??
      this.req('GET', '/delegations', undefined, { all: all ? 'true' : undefined })
    );
  }

  addDelegation(input: DelegationInput): Observable<Delegation> {
    return this.demo((d) => d.addDelegation(input)) ?? this.req('POST', '/delegations', input);
  }

  deleteDelegation(id: string): Observable<void> {
    return (
      this.demo((d) => d.deleteDelegation(id)) ?? this.req<void>('DELETE', `/delegations/${id}`)
    );
  }
}
