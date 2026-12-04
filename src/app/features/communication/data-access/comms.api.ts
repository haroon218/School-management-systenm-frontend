import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, map, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import {
  cleanParams,
  type ItemResponse,
  type ListParams,
  type ListResponse,
} from '../../../core/http/api.models';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import { CommsDemoBackend, fail } from './comms.demo';
import type {
  Audience,
  AudienceCount,
  Delivery,
  DeliveryFilter,
  DeliveryStat,
  FeedItem,
  Lookups,
  Notice,
  NoticeFilter,
  NoticeInput,
  NoticeSummary,
  Page,
  Receipt,
  TemplateInput,
  TemplateList,
} from './comms.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

/** Notices, my notices, templates and the delivery log (M12). */
@Injectable({ providedIn: 'root' })
export class CommsApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: CommsDemoBackend;

  private demo<T>(fn: (d: CommsDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new CommsDemoBackend());
    return defer(() => of(structuredClone(fn(d)) as T)).pipe(delay(300));
  }

  private req<T>(method: string, path: string, body?: unknown, params?: ListParams): Observable<T> {
    return this.http
      .request<ItemResponse<T>>(method, `${this.api}${path}`, {
        body,
        params: params ? cleanParams(params) : undefined,
        context: silent(),
      })
      .pipe(map((r) => r?.data as T));
  }

  private page<T>(path: string, params: ListParams): Observable<Page<T>> {
    return this.http
      .get<ListResponse<T>>(`${this.api}${path}`, {
        params: cleanParams({ limit: 25, ...params }),
        context: silent(),
      })
      .pipe(map((r) => ({ items: r.data, next_cursor: r.meta?.next_cursor ?? null })));
  }

  // ── Notices ──

  list(f: NoticeFilter): Observable<Page<NoticeSummary>> {
    return this.demo((d) => d.list(f)) ?? this.page<NoticeSummary>('/announcements', { ...f });
  }

  get(id: string): Observable<Notice> {
    return this.demo((d) => d.get(id)) ?? this.req<Notice>('GET', `/announcements/${id}`);
  }

  save(id: string | null, input: NoticeInput): Observable<Notice> {
    return (
      this.demo((d) => d.save(id, input)) ??
      (id
        ? this.req<Notice>('PUT', `/announcements/${id}`, input)
        : this.req<Notice>('POST', '/announcements', input))
    );
  }

  remove(id: string): Observable<void> {
    return this.demo((d) => d.remove(id)) ?? this.req<void>('DELETE', `/announcements/${id}`);
  }

  publish(id: string): Observable<Notice> {
    return (
      this.demo((d) => d.publish(id)) ?? this.req<Notice>('POST', `/announcements/${id}/publish`)
    );
  }

  archive(id: string): Observable<Notice> {
    return (
      this.demo((d) => d.archive(id)) ?? this.req<Notice>('POST', `/announcements/${id}/archive`)
    );
  }

  receipts(id: string, pending: boolean): Observable<Receipt[]> {
    return (
      this.demo((d) => d.receipts(id, pending)) ??
      this.req<Receipt[]>('GET', `/announcements/${id}/receipts`, undefined, {
        pending: pending || undefined,
      })
    );
  }

  lookups(branchId: string | null): Observable<Lookups> {
    return (
      this.demo((d) => d.lookups()) ??
      this.req<Lookups>('GET', '/announcements/lookups', undefined, {
        branch_id: branchId ?? undefined,
      })
    );
  }

  countAudience(branchId: string | null, audience: Audience): Observable<AudienceCount> {
    return (
      this.demo((d) => d.countAudience(branchId, audience)) ??
      this.req<AudienceCount>('POST', '/announcements/audience-count', {
        branch_id: branchId,
        audience,
      })
    );
  }

  /** Admins open attachments through the files API (comms.announcement.view). */
  fileUrl(fileId: string): Observable<string> {
    if (this.auth.isDemo())
      return defer(() => {
        throw fail(503, 'storage_unavailable', 'Files are not available in the demo.');
      });
    return this.req<{ download: { url: string } }>('GET', `/files/${fileId}`).pipe(
      map((r) => r.download.url),
    );
  }

  // ── My notices ──

  feed(unread: boolean, cursor?: string): Observable<Page<FeedItem>> {
    return (
      this.demo((d) => d.feed(unread)) ??
      this.page<FeedItem>('/my/notices', { unread: unread || undefined, cursor })
    );
  }

  feedItem(id: string): Observable<FeedItem> {
    return this.demo((d) => d.feedItem(id)) ?? this.req<FeedItem>('GET', `/my/notices/${id}`);
  }

  acknowledge(id: string): Observable<FeedItem> {
    return (
      this.demo((d) => d.feedItem(id, true)) ??
      this.req<FeedItem>('POST', `/my/notices/${id}/acknowledge`)
    );
  }

  attachmentUrl(noticeId: string, fileId: string): Observable<string> {
    if (this.auth.isDemo())
      return defer(() => {
        throw fail(503, 'storage_unavailable', 'Files are not available in the demo.');
      });
    return this.req<{ url: string }>('GET', `/my/notices/${noticeId}/attachments/${fileId}`).pipe(
      map((r) => r.url),
    );
  }

  // ── Templates ──

  templates(): Observable<TemplateList> {
    return (
      this.demo((d) => d.templates()) ?? this.req<TemplateList>('GET', '/notification-templates')
    );
  }

  saveTemplate(input: TemplateInput): Observable<TemplateList> {
    return (
      this.demo((d) => d.saveTemplate(input)) ??
      this.req<TemplateList>('PUT', '/notification-templates', input)
    );
  }

  resetTemplate(eventKey: string, channel: string): Observable<TemplateList> {
    return (
      this.demo((d) => d.resetTemplate(eventKey, channel)) ??
      this.req<TemplateList>('DELETE', '/notification-templates', undefined, {
        event_key: eventKey,
        channel,
      })
    );
  }

  // ── Delivery log ──

  deliveries(f: DeliveryFilter): Observable<Page<Delivery>> {
    return (
      this.demo((d) => d.deliveries(f)) ?? this.page<Delivery>('/notification-deliveries', { ...f })
    );
  }

  deliveryStats(): Observable<DeliveryStat[]> {
    return (
      this.demo((d) => d.deliveryStats()) ??
      this.req<DeliveryStat[]>('GET', '/notification-deliveries/stats')
    );
  }
}
