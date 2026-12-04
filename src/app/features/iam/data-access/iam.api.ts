import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, map, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { cleanParams, type ItemResponse, type ListResponse } from '../../../core/http/api.models';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import { IamDemoBackend, DEMO_PERMISSIONS } from './iam.demo';
import type {
  Assignment,
  AuditEntry,
  AuditFilters,
  InviteRequest,
  Member,
  MemberStatus,
  PermissionGroup,
  Role,
  RoleInput,
  UserFilters,
} from './iam.models';

/** Forms and the accept page show errors inline, so skip the global error toast. */
const silent = () => new HttpContext().set(SILENT_ERRORS, true);

export interface Page {
  limit?: number;
  cursor?: string;
}

/** Thin client for the backend `iam` admin endpoints (users, roles, permissions, audit log, invites). */
@Injectable({ providedIn: 'root' })
export class IamApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: IamDemoBackend;

  /** Demo mode: answer from memory after a short delay so skeletons show. */
  private demo<T>(fn: (d: IamDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new IamDemoBackend());
    return defer(() => of(structuredClone(fn(d)))).pipe(delay(350));
  }

  private page<T>(items: T[], p: Page): ListResponse<T> {
    const start = Number(p.cursor ?? 0);
    const limit = p.limit ?? 25;
    const data = items.slice(start, start + limit);
    const more = start + limit < items.length;
    return {
      data,
      meta: { has_more: more, next_cursor: more ? String(start + limit) : undefined },
    };
  }

  // ── Users ───────────────────────────────────────────────────────────────
  listUsers(f: UserFilters, p: Page): Observable<ListResponse<Member>> {
    return (
      this.demo((d) => this.page(d.listMembers(f), p)) ??
      this.http.get<ListResponse<Member>>(`${this.api}/users`, {
        params: cleanParams({ ...f, ...p }),
      })
    );
  }

  invite(req: InviteRequest): Observable<Member> {
    return (
      this.demo((d) => d.invite(req)) ??
      this.http
        .post<ItemResponse<Member>>(`${this.api}/users/invite`, req, { context: silent() })
        .pipe(map((r) => r.data))
    );
  }

  setRoles(memberId: string, roles: Assignment[]): Observable<Member> {
    return (
      this.demo((d) => d.setRoles(memberId, roles)) ??
      this.http
        .put<ItemResponse<Member>>(
          `${this.api}/users/${memberId}/roles`,
          { roles },
          {
            context: silent(),
          },
        )
        .pipe(map((r) => r.data))
    );
  }

  setStatus(memberId: string, status: Exclude<MemberStatus, 'invited'>): Observable<Member> {
    return (
      this.demo((d) => d.setStatus(memberId, status)) ??
      this.http
        .patch<ItemResponse<Member>>(
          `${this.api}/users/${memberId}/status`,
          { status },
          { context: silent() },
        )
        .pipe(map((r) => r.data))
    );
  }

  resendInvite(memberId: string): Observable<void> {
    return (
      this.demo(() => undefined) ??
      this.http.post<void>(`${this.api}/users/${memberId}/resend-invite`, {}, { context: silent() })
    );
  }

  cancelInvite(memberId: string): Observable<void> {
    return (
      this.demo((d) => d.cancelInvite(memberId)) ??
      this.http.delete<void>(`${this.api}/users/${memberId}/invite`, { context: silent() })
    );
  }

  // ── Roles ───────────────────────────────────────────────────────────────
  listRoles(): Observable<Role[]> {
    return (
      this.demo((d) => d.roles) ??
      this.http.get<ListResponse<Role>>(`${this.api}/roles`).pipe(map((r) => r.data))
    );
  }

  createRole(input: RoleInput): Observable<Role> {
    return (
      this.demo((d) => d.createRole(input)) ??
      this.http
        .post<ItemResponse<Role>>(`${this.api}/roles`, input, { context: silent() })
        .pipe(map((r) => r.data))
    );
  }

  updateRole(id: string, input: RoleInput): Observable<Role> {
    return (
      this.demo((d) => d.updateRole(id, input)) ??
      this.http
        .patch<ItemResponse<Role>>(`${this.api}/roles/${id}`, input, { context: silent() })
        .pipe(map((r) => r.data))
    );
  }

  deleteRole(id: string): Observable<void> {
    return (
      this.demo((d) => d.deleteRole(id)) ??
      this.http.delete<void>(`${this.api}/roles/${id}`, { context: silent() })
    );
  }

  permissions(): Observable<PermissionGroup[]> {
    return (
      this.demo(() => DEMO_PERMISSIONS) ??
      this.http
        .get<ItemResponse<PermissionGroup[]>>(`${this.api}/permissions`)
        .pipe(map((r) => r.data))
    );
  }

  // ── Audit log ───────────────────────────────────────────────────────────
  listAudit(f: AuditFilters, p: Page): Observable<ListResponse<AuditEntry>> {
    return (
      this.demo((d) => this.page(d.listAudit(f), p)) ??
      this.http.get<ListResponse<AuditEntry>>(`${this.api}/audit-logs`, {
        params: cleanParams({ ...f, ...p }),
      })
    );
  }
}
