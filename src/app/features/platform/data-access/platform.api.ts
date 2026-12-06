import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { toProblem, type ItemResponse } from '../../../core/http/api.models';
import {
  demoAnnouncements,
  demoArchiveAnnouncement,
  demoSaveAnnouncement,
} from './announcements.demo';
import type { Announcement, AnnouncementInput } from './announcements.models';
import {
  demoSupportInbox,
  demoSupportReply,
  demoSupportTicket,
  demoTriage,
} from '../../../shared/support/support.demo';
import type {
  SupportInbox,
  TicketThread,
  TriageInput,
} from '../../../shared/support/support.models';
import {
  DEMO_PLANS,
  demoAnalytics,
  demoChangePlan,
  demoImpersonate,
  demoMembers,
  demoSetModule,
  demoChangeStatus,
  demoTenant,
  demoTenants,
} from './platform.demo';
import type {
  BillingCycle,
  ImpersonateCode,
  Plan,
  PlatformAnalytics,
  PlatformTenant,
  PlatformTenantDetail,
  SchoolMember,
  TenantStatus,
} from './platform.models';

const pause = (ms = 300) => new Promise((r) => setTimeout(r, ms));

/** The platform console API (`/platform/*`), or the in-memory demo console. */
@Injectable({ providedIn: 'root' })
export class PlatformApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly base = `${environment.apiUrl}/platform`;

  private async get<T>(path: string, params?: Record<string, string>): Promise<T> {
    const res = await firstValueFrom(this.http.get<ItemResponse<T>>(this.base + path, { params }));
    return res.data;
  }

  async analytics(): Promise<PlatformAnalytics> {
    if (this.auth.isDemo()) return pause().then(() => demoAnalytics());
    return this.get('/analytics');
  }

  async tenants(): Promise<PlatformTenant[]> {
    if (this.auth.isDemo()) return pause().then(() => demoTenants());
    return this.get('/tenants');
  }

  async tenant(id: string): Promise<PlatformTenantDetail> {
    if (this.auth.isDemo()) {
      await pause(250);
      const t = demoTenant(id);
      if (!t) throw new Error('This school does not exist.');
      return t;
    }
    return this.get(`/tenants/${id}`);
  }

  async plans(): Promise<Plan[]> {
    if (this.auth.isDemo()) return pause(150).then(() => structuredClone(DEMO_PLANS));
    return this.get('/plans');
  }

  async changeStatus(
    id: string,
    status: TenantStatus,
    reason: string,
  ): Promise<PlatformTenantDetail> {
    if (this.auth.isDemo()) return pause().then(() => demoChangeStatus(id, status, reason));
    const res = await firstValueFrom(
      this.http.post<ItemResponse<PlatformTenantDetail>>(`${this.base}/tenants/${id}/status`, {
        status,
        reason,
      }),
    );
    return res.data;
  }

  async changePlan(
    id: string,
    plan_code: string,
    billing_cycle: BillingCycle,
  ): Promise<PlatformTenantDetail> {
    if (this.auth.isDemo()) return pause().then(() => demoChangePlan(id, plan_code, billing_cycle));
    const res = await firstValueFrom(
      this.http.put<ItemResponse<PlatformTenantDetail>>(`${this.base}/tenants/${id}/plan`, {
        plan_code,
        billing_cycle,
      }),
    );
    return res.data;
  }

  /** Switches a module on/off for one school; null hands it back to the plan (5.8). */
  async setModule(
    id: string,
    code: string,
    enabled: boolean | null,
    reason = '',
  ): Promise<PlatformTenantDetail> {
    if (this.auth.isDemo()) return pause(300).then(() => demoSetModule(id, code, enabled, reason));
    const res = await firstValueFrom(
      this.http.put<ItemResponse<PlatformTenantDetail>>(
        `${this.base}/tenants/${id}/modules/${code}`,
        {
          enabled,
          reason,
        },
      ),
    );
    return res.data;
  }
  // ── Announcements (5.9) ───────────────────────────────────────────────

  async announcements(): Promise<Announcement[]> {
    if (this.auth.isDemo()) return pause().then(() => demoAnnouncements());
    return this.get('/announcements');
  }

  async saveAnnouncement(id: string | null, body: AnnouncementInput): Promise<Announcement> {
    if (this.auth.isDemo()) return pause(300).then(() => demoSaveAnnouncement(id, body));
    const req = id
      ? this.http.put<ItemResponse<Announcement>>(`${this.base}/announcements/${id}`, body)
      : this.http.post<ItemResponse<Announcement>>(`${this.base}/announcements`, body);
    return (await firstValueFrom(req)).data;
  }

  async archiveAnnouncement(id: string): Promise<Announcement> {
    if (this.auth.isDemo()) return pause(250).then(() => demoArchiveAnnouncement(id));
    const res = await firstValueFrom(
      this.http.post<ItemResponse<Announcement>>(`${this.base}/announcements/${id}/archive`, {}),
    );
    return res.data;
  }

  // ── Impersonation (5.10) ──────────────────────────────────────────────

  async members(id: string): Promise<SchoolMember[]> {
    if (this.auth.isDemo()) return pause(200).then(() => demoMembers(id));
    return this.get(`/tenants/${id}/members`);
  }

  async impersonate(
    id: string,
    body: { membership_id: string | null; reason: string; minutes: number },
  ): Promise<ImpersonateCode> {
    if (this.auth.isDemo()) {
      return pause(300).then(() =>
        demoImpersonate(id, body.membership_id, body.reason, body.minutes),
      );
    }
    const res = await firstValueFrom(
      this.http.post<ItemResponse<ImpersonateCode>>(`${this.base}/tenants/${id}/impersonate`, body),
    );
    return res.data;
  }

  // ── Support tickets (5.11) ────────────────────────────────────────────

  async supportInbox(): Promise<SupportInbox> {
    if (this.auth.isDemo()) return pause().then(() => demoSupportInbox());
    return this.get('/support/tickets', { status: 'all' });
  }

  async supportTicket(id: string): Promise<TicketThread> {
    if (this.auth.isDemo()) return pause().then(() => demoSupportTicket(id));
    return this.get(`/support/tickets/${id}`);
  }

  async supportReply(id: string, body: string): Promise<TicketThread> {
    if (this.auth.isDemo()) return pause(300).then(() => demoSupportReply(id, body));
    const res = await firstValueFrom(
      this.http.post<ItemResponse<TicketThread>>(`${this.base}/support/tickets/${id}/messages`, {
        body,
      }),
    );
    return res.data;
  }

  async triage(id: string, body: TriageInput): Promise<TicketThread> {
    if (this.auth.isDemo()) return pause(250).then(() => demoTriage(id, body));
    const res = await firstValueFrom(
      this.http.put<ItemResponse<TicketThread>>(`${this.base}/support/tickets/${id}`, body),
    );
    return res.data;
  }
}

/** A readable message from an API problem or a demo error. */
export function errorText(e: unknown, fallback: string): string {
  if (e instanceof Error && !('status' in e)) return e.message || fallback;
  return toProblem(e).detail ?? fallback;
}
