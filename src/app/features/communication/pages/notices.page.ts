import { formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, LOCALE_ID, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  DrawerService,
  type TabItem,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiFilterBar,
  UiIcon,
  UiPageHeader,
  UiSkeleton,
  UiTabs,
} from '../../../shared/ui';
import { CommsNav, MANAGE } from '../components/comms-nav';
import { NoticeDrawer, type NoticeDrawerData } from '../components/notice.drawer';
import { CommsApi } from '../data-access/comms.api';
import {
  COMMS_ERRORS,
  type Notice,
  NOTICE_STATUS,
  type NoticeInput,
  type NoticeStatus,
  type NoticeSummary,
  percent,
} from '../data-access/comms.models';

/** Opens the composer; shared by the list and the detail page. */
export async function openComposer(
  deps: {
    api: CommsApi;
    drawer: DrawerService;
    ctx: TenantContext;
  },
  notice: Notice | null,
): Promise<Notice | undefined> {
  const branchId = notice ? notice.branch_id : deps.ctx.branchId();
  const lookups = await firstValueFrom(deps.api.lookups(branchId));
  let id = notice?.id ?? null;
  const data: NoticeDrawerData = {
    notice,
    lookups,
    branches: deps.ctx.branches().map((b) => ({ id: b.id, name: b.name })),
    branchId,
    save: async (input: NoticeInput, publish: boolean) => {
      // Save first, then publish, remembering the id so a failed publish doesn't create a second draft.
      const saved = await firstValueFrom(deps.api.save(id, input));
      id = saved.id;
      return publish ? firstValueFrom(deps.api.publish(saved.id)) : saved;
    },
  };
  return firstValueFrom(
    deps.drawer.open<Notice, NoticeDrawerData, NoticeDrawer>(NoticeDrawer, data, '38rem').closed,
  );
}

export function savedMessage(n: Notice): string {
  return n.status === 'published'
    ? `Notice sent to ${n.recipients} ${n.recipients === 1 ? 'person' : 'people'}`
    : n.status === 'scheduled'
      ? 'Notice scheduled'
      : 'Draft saved';
}

/** `/communication` — notices: drafts, scheduled, sent (with read stats) and archived. */
@Component({
  selector: 'app-notices-page',
  imports: [
    CommsNav,
    HasPermissionDirective,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiFilterBar,
    UiIcon,
    UiPageHeader,
    UiSkeleton,
    UiTabs,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Communication"
      description="Send notices to staff and parents and see who has read them."
    >
      <button
        *hasPermission="manage"
        uiButton
        icon="plus"
        [loading]="opening()"
        (click)="compose()"
      >
        New notice
      </button>
    </ui-page-header>
    <app-comms-nav />

    <ui-tabs [tabs]="tabs" [active]="status()" (activeChange)="setStatus($event)" class="mb-4" />
    <ui-filter-bar
      class="mb-4"
      placeholder="Search notices"
      [search]="q()"
      (searchChange)="setQ($event)"
    />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load notices" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!items()) {
      <ui-card><ui-skeleton class="h-56 w-full" /></ui-card>
    } @else if (!items()!.length) {
      <ui-card>
        <ui-empty-state
          icon="megaphone"
          [title]="q() || status() ? 'No notices match' : 'No notices yet'"
          [description]="
            q() || status()
              ? 'Try another tab or search.'
              : 'Send a notice to staff, a class or every parent — in the app, by email or by SMS.'
          "
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <ul class="divide-y divide-border">
          @for (n of items(); track n.id) {
            <li class="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 sm:px-5">
              <div class="min-w-0 flex-1 basis-64">
                <a
                  [routerLink]="['/communication/notices', n.id]"
                  class="font-medium text-fg hover:underline"
                  >{{ n.title }}</a
                >
                <p class="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-fg-muted">
                  <span>{{ when(n) }}</span>
                  @if (n.branch_name && multiBranch) {
                    <span aria-hidden="true">·</span><span>{{ n.branch_name }}</span>
                  }
                  @for (c of n.channels; track c) {
                    <span class="inline-flex items-center gap-1">
                      <span aria-hidden="true">·</span>
                      <ui-icon [name]="c === 'sms' ? 'phone' : 'mail'" [size]="12" />
                      {{ c === 'sms' ? 'SMS' : 'Email' }}
                    </span>
                  }
                  @if (n.requires_ack) {
                    <span aria-hidden="true">·</span><span>Needs acknowledgement</span>
                  }
                </p>
              </div>
              @if (n.status === 'published' || n.status === 'archived') {
                @let shown = n.requires_ack ? n.ack_count : n.read_count;
                @let pct = pc(shown, n.readers);
                <div class="w-44 max-sm:w-full">
                  <div class="flex justify-between text-xs">
                    <span class="text-fg-muted">{{
                      n.requires_ack ? 'Acknowledged' : 'Read'
                    }}</span>
                    <span class="font-medium text-fg tabular-nums">{{ pct }}%</span>
                  </div>
                  <div
                    class="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-3"
                    role="progressbar"
                    [attr.aria-valuenow]="pct"
                    aria-valuemin="0"
                    aria-valuemax="100"
                    [attr.aria-label]="
                      (n.requires_ack ? 'Acknowledged' : 'Read') + ' by ' + pct + '%'
                    "
                  >
                    <div class="h-full rounded-full bg-primary-600" [style.width.%]="pct"></div>
                  </div>
                  <p class="mt-1 text-[11px] text-fg-subtle tabular-nums">
                    {{ shown }} of {{ n.readers }} in the app · reached {{ n.recipients }}
                  </p>
                </div>
              }
              <ui-badge [tone]="statusMeta[n.status].tone" dot>{{
                statusMeta[n.status].label
              }}</ui-badge>
            </li>
          }
        </ul>
        @if (cursor()) {
          <div class="border-t border-border px-4 py-3 text-center">
            <button uiButton variant="ghost" size="sm" [loading]="more()" (click)="loadMore()">
              Load more
            </button>
          </div>
        }
      </ui-card>
    }
  `,
})
export class NoticesPage {
  private readonly api = inject(CommsApi);
  private readonly ctx = inject(TenantContext);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly locale = inject(LOCALE_ID);
  protected readonly manage = MANAGE;
  protected readonly statusMeta = NOTICE_STATUS;
  protected readonly pc = percent;
  protected readonly multiBranch = inject(AuthService).me()!.branches.length > 1;
  protected readonly tabs: TabItem[] = [
    { id: '', label: 'All' },
    { id: 'draft', label: 'Drafts' },
    { id: 'scheduled', label: 'Scheduled' },
    { id: 'published', label: 'Sent' },
    { id: 'archived', label: 'Archived' },
  ];
  protected readonly status = signal<NoticeStatus | ''>('');
  protected readonly q = signal('');
  protected readonly items = signal<NoticeSummary[] | null>(null);
  protected readonly cursor = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly more = signal(false);
  protected readonly opening = signal(false);
  private seq = 0;

  constructor() {
    void this.load();
  }

  protected when(n: NoticeSummary): string {
    const d = (v: string, f: string) => formatDate(v, f, this.locale);
    if (n.status === 'scheduled' && n.publish_at)
      return `Goes out ${d(n.publish_at, 'MMM d, h:mm a')}`;
    if (n.published_at) return `Sent ${d(n.published_at, 'MMM d, h:mm a')} by ${n.created_by_name}`;
    return `Drafted ${d(n.created_at, 'MMM d')} by ${n.created_by_name}`;
  }

  protected setStatus(s: string): void {
    this.status.set(s as NoticeStatus | '');
    void this.load();
  }

  protected setQ(q: string): void {
    this.q.set(q);
    void this.load();
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.items.set(null);
    try {
      const p = await firstValueFrom(this.api.list({ status: this.status(), q: this.q() }));
      if (mine !== this.seq) return;
      this.items.set(p.items);
      this.cursor.set(p.next_cursor);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async loadMore(): Promise<void> {
    const mine = this.seq;
    this.more.set(true);
    try {
      const p = await firstValueFrom(
        this.api.list({ status: this.status(), q: this.q(), cursor: this.cursor()! }),
      );
      if (mine !== this.seq) return;
      this.items.update((i) => [...(i ?? []), ...p.items]);
      this.cursor.set(p.next_cursor);
    } catch (e) {
      this.toast.error("Couldn't load more", toProblem(e).detail);
    } finally {
      this.more.set(false);
    }
  }

  protected async compose(): Promise<void> {
    this.opening.set(true);
    try {
      const done = openComposer({ api: this.api, drawer: this.drawer, ctx: this.ctx }, null);
      this.opening.set(false);
      const n = await done;
      if (!n) return;
      this.toast.success(savedMessage(n));
      void this.router.navigate(['/communication/notices', n.id]);
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't open the composer", COMMS_ERRORS[p.code] ?? p.detail);
    } finally {
      this.opening.set(false);
    }
  }
}
