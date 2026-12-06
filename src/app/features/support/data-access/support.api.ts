import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { toProblem, type ItemResponse } from '../../../core/http/api.models';
import {
  demoOpenTicket,
  demoResolveTicket,
  demoSchoolReply,
  demoSchoolTicket,
  demoSchoolTickets,
} from '../../../shared/support/support.demo';
import type { NewTicket, Ticket, TicketThread } from '../../../shared/support/support.models';

const pause = (ms = 300) => new Promise((r) => setTimeout(r, ms));

/** The school's side of Campus OS support (`/support/tickets`, 5.11), or the demo desk. */
@Injectable({ providedIn: 'root' })
export class SupportApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly base = `${environment.apiUrl}/support/tickets`;

  async tickets(): Promise<Ticket[]> {
    if (this.auth.isDemo()) return pause().then(() => demoSchoolTickets());
    const res = await firstValueFrom(this.http.get<ItemResponse<{ items: Ticket[] }>>(this.base));
    return res.data.items;
  }

  async ticket(id: string): Promise<TicketThread> {
    if (this.auth.isDemo()) return pause().then(() => demoSchoolTicket(id));
    return this.item(this.http.get<ItemResponse<TicketThread>>(`${this.base}/${id}`));
  }

  async open(body: NewTicket): Promise<TicketThread> {
    if (this.auth.isDemo()) return pause(400).then(() => demoOpenTicket(body));
    return this.item(this.http.post<ItemResponse<TicketThread>>(this.base, body));
  }

  async reply(id: string, body: string): Promise<TicketThread> {
    if (this.auth.isDemo()) return pause(300).then(() => demoSchoolReply(id, body));
    return this.item(
      this.http.post<ItemResponse<TicketThread>>(`${this.base}/${id}/messages`, { body }),
    );
  }

  async resolve(id: string): Promise<TicketThread> {
    if (this.auth.isDemo()) return pause(250).then(() => demoResolveTicket(id));
    return this.item(this.http.post<ItemResponse<TicketThread>>(`${this.base}/${id}/resolve`, {}));
  }

  private async item<T>(o: import('rxjs').Observable<ItemResponse<T>>): Promise<T> {
    return (await firstValueFrom(o)).data;
  }
}

export function errorText(e: unknown, fallback: string): string {
  if (e instanceof Error && !('status' in e)) return e.message || fallback;
  return toProblem(e).detail ?? fallback;
}
