import { HttpClient, HttpContext } from '@angular/common/http';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import type { ItemResponse, ListResponse } from '../http/api.models';
import { SILENT_ERRORS } from '../http/error.interceptor';

/** An entry in the signed-in user's in-app inbox (backend `/my/notifications`). */
export interface AppNotification {
  id: string;
  event_key: string;
  title: string;
  body: string;
  link: string;
  read_at: string | null;
  created_at: string;
}

export interface UnreadCounts {
  notifications: number;
  notices: number;
  /** Conversations with unread messages. */
  messages?: number;
}

const POLL_MS = 60_000;
const silent = () => new HttpContext().set(SILENT_ERRORS, true);

function demoInbox(now = Date.now()): AppNotification[] {
  const ago = (m: number) => new Date(now - m * 60_000).toISOString();
  return [
    {
      id: 'n-1',
      event_key: 'announcement.published',
      title: 'Staff meeting — mid-term review',
      body: 'All teaching staff: mid-term review meeting in the staff room on Thursday at 1:30 pm…',
      link: '/notices/ann-3',
      read_at: null,
      created_at: ago(180),
    },
    {
      id: 'n-2',
      event_key: 'announcement.published',
      title: 'Sports day on Friday',
      body: 'Our annual sports day is on Friday 11 December. Students should come in their house…',
      link: '/notices/ann-2',
      read_at: null,
      created_at: ago(26 * 60),
    },
    {
      id: 'n-3',
      event_key: 'exams.results_published',
      title: 'Unit Test — August results are out',
      body: 'Results for Class 3 B are published.',
      link: '',
      read_at: ago(3 * 24 * 60),
      created_at: ago(4 * 24 * 60),
    },
  ];
}

/**
 * The topbar bell: unread counts (polled every minute while the tab is visible) and the latest
 * notifications. Lives in core because the shell shows it on every page.
 */
@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demo: AppNotification[] | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  readonly items = signal<AppNotification[] | null>(null);
  readonly error = signal(false);
  readonly counts = signal<UnreadCounts>({ notifications: 0, notices: 0 });
  readonly unread = computed(() => this.counts().notifications);

  /** Starts polling; stops when `destroyRef` (the shell) is destroyed. */
  start(destroyRef: DestroyRef): void {
    void this.refreshCounts();
    const tick = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible')
        void this.refreshCounts();
    };
    this.timer = setInterval(tick, POLL_MS);
    destroyRef.onDestroy(() => {
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
    });
  }

  private demoList(): AppNotification[] {
    return (this.demo ??= demoInbox());
  }

  private demoCounts(): UnreadCounts {
    const unread = this.demoList().filter((n) => !n.read_at);
    return {
      notifications: unread.length,
      notices: unread.filter((n) => n.event_key === 'announcement.published').length,
    };
  }

  async refreshCounts(): Promise<void> {
    if (this.auth.isDemo()) {
      this.counts.set(this.demoCounts());
      return;
    }
    try {
      const r = await firstValueFrom(
        this.http.get<ItemResponse<UnreadCounts>>(`${this.api}/my/notifications/unread`, {
          context: silent(),
        }),
      );
      this.counts.set(r.data);
    } catch {
      // The badge is best effort; the next poll retries.
    }
  }

  /** Loads the latest notifications (the bell's panel). */
  async load(): Promise<void> {
    this.error.set(false);
    if (this.auth.isDemo()) {
      this.items.set(structuredClone(this.demoList()));
      this.counts.set(this.demoCounts());
      return;
    }
    try {
      const r = await firstValueFrom(
        this.http.get<ListResponse<AppNotification>>(`${this.api}/my/notifications`, {
          params: { limit: 10 },
          context: silent(),
        }),
      );
      this.items.set(r.data);
      void this.refreshCounts();
    } catch {
      this.error.set(true);
    }
  }

  async read(n: AppNotification): Promise<void> {
    if (n.read_at) return;
    const at = new Date().toISOString();
    this.items.update(
      (list) => list?.map((x) => (x.id === n.id ? { ...x, read_at: at } : x)) ?? null,
    );
    if (this.auth.isDemo()) {
      const d = this.demoList().find((x) => x.id === n.id);
      if (d) d.read_at = at;
      this.counts.set(this.demoCounts());
      return;
    }
    try {
      await firstValueFrom(
        this.http.post(`${this.api}/my/notifications/${n.id}/read`, {}, { context: silent() }),
      );
    } finally {
      void this.refreshCounts();
    }
  }

  async readAll(): Promise<void> {
    const at = new Date().toISOString();
    this.items.update((list) => list?.map((x) => ({ ...x, read_at: x.read_at ?? at })) ?? null);
    if (this.auth.isDemo()) {
      for (const d of this.demoList()) d.read_at ??= at;
      this.counts.set(this.demoCounts());
      return;
    }
    try {
      await firstValueFrom(
        this.http.post(`${this.api}/my/notifications/read-all`, {}, { context: silent() }),
      );
    } finally {
      void this.refreshCounts();
    }
  }

  /** Opening a notice also clears its bell entry. */
  async readLink(link: string): Promise<void> {
    if (!this.items() && !this.auth.isDemo()) await this.load();
    const list = this.auth.isDemo() ? this.demoList() : (this.items() ?? []);
    const n = list.find((x) => x.link === link && !x.read_at);
    if (n) await this.read(n);
    else void this.refreshCounts();
  }
}
