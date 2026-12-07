import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
  effect,
  untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  DialogService,
  DrawerService,
  type TabItem,
  type TableColumn,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiEmptyState,
  UiIcon,
  UiPageHeader,
  UiSkeleton,
  UiStatCard,
  UiTabs,
} from '../../../shared/ui';
import { LOGS, MANAGE } from '../data-access/comms.perms';
import { CommsApi } from '../data-access/comms.api';
import {
  COMMS_ERRORS,
  describeAudience,
  formatBytes,
  type Lookups,
  type Notice,
  NOTICE_STATUS,
  percent,
  type Receipt,
} from '../data-access/comms.models';
import { openComposer, savedMessage } from './notices.page';

const USER_TYPE: Record<string, string> = {
  owner: 'Owner',
  staff: 'Staff',
  guardian: 'Parent',
  student: 'Student',
};

/** `/communication/notices/:id` — a notice, its reach and who has (not) read it. */
@Component({
  selector: 'app-notice-page',
  imports: [
    DatePipe,
    HasPermissionDirective,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiIcon,
    UiPageHeader,
    UiSkeleton,
    UiStatCard,
    UiTabs,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (error(); as err) {
      <ui-page-header
        title="Notice"
        [breadcrumbs]="[{ label: 'Communication', link: '/communication' }, { label: 'Notice' }]"
      />
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the notice" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!notice()) {
      <ui-page-header
        title="Notice"
        [breadcrumbs]="[{ label: 'Communication', link: '/communication' }, { label: 'Notice' }]"
      />
      <ui-skeleton class="mb-4 h-24 w-full" />
      <ui-card><ui-skeleton class="h-64 w-full" /></ui-card>
    } @else {
      @let n = notice()!;
      <ui-page-header
        [title]="n.title"
        [description]="subtitle()"
        [breadcrumbs]="[{ label: 'Communication', link: '/communication' }, { label: n.title }]"
      >
        <ui-badge [tone]="statusMeta[n.status].tone" dot>{{ statusMeta[n.status].label }}</ui-badge>
        @if (n.status === 'draft' || n.status === 'scheduled') {
          <span class="flex gap-2" *hasPermission="manage">
            <button uiButton variant="ghost" icon="trash" [disabled]="!!busy()" (click)="remove()">
              Delete
            </button>
            <button
              uiButton
              variant="outline"
              icon="pencil"
              [loading]="busy() === 'edit'"
              [disabled]="!!busy()"
              (click)="edit()"
            >
              Edit
            </button>
            @if (n.status === 'draft') {
              <button
                uiButton
                [icon]="scheduledLater() ? 'clock' : 'send'"
                [loading]="busy() === 'publish'"
                [disabled]="!!busy()"
                (click)="publish()"
              >
                {{ scheduledLater() ? 'Schedule' : 'Publish' }}
              </button>
            }
          </span>
        }
        @if (n.status === 'published') {
          <button
            *hasPermission="manage"
            uiButton
            variant="outline"
            icon="archive"
            [loading]="busy() === 'archive'"
            [disabled]="!!busy()"
            (click)="archive()"
          >
            Archive
          </button>
        }
      </ui-page-header>

      @if (sent()) {
        <div class="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <ui-stat-card
            label="Reached"
            icon="users"
            [value]="n.recipients"
            hint="In the app, by email or SMS"
          />
          <ui-stat-card
            label="Read"
            icon="eye"
            tone="info"
            [value]="pc(n.read_count, n.readers) + '%'"
            [hint]="n.read_count + ' of ' + n.readers + ' with an account'"
          />
          @if (n.requires_ack) {
            <ui-stat-card
              label="Acknowledged"
              icon="circle-check"
              tone="success"
              [value]="pc(n.ack_count, n.readers) + '%'"
              [hint]="n.ack_count + ' of ' + n.readers"
            />
          }
          <ui-stat-card
            label="Waiting"
            icon="clock"
            tone="warning"
            [value]="n.readers - (n.requires_ack ? n.ack_count : n.read_count)"
            [hint]="n.requires_ack ? 'Not acknowledged yet' : 'Not read yet'"
          />
        </div>
      }

      <div class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <ui-card>
          <p class="text-sm whitespace-pre-line text-fg">{{ n.body }}</p>
          @if (n.attachments.length) {
            <ul class="mt-5 flex flex-wrap gap-2">
              @for (a of n.attachments; track a.id) {
                <li>
                  <button
                    type="button"
                    class="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-left text-sm hover:bg-surface-2"
                    (click)="openFile(a.id)"
                  >
                    <ui-icon name="paperclip" [size]="15" class="text-fg-subtle" />
                    <span class="text-fg">{{ a.file_name }}</span>
                    <span class="text-xs text-fg-muted">{{ size(a.size_bytes) }}</span>
                  </button>
                </li>
              }
            </ul>
          }
        </ui-card>
        <ui-card>
          <dl class="flex flex-col gap-3 text-sm">
            <div>
              <dt class="text-xs text-fg-muted">Audience</dt>
              <dd class="text-fg">{{ audience() }}</dd>
            </div>
            <div>
              <dt class="text-xs text-fg-muted">Channels</dt>
              <dd class="text-fg">{{ channels() }}</dd>
            </div>
            @if (n.status === 'scheduled' && n.publish_at) {
              <div>
                <dt class="text-xs text-fg-muted">Goes out</dt>
                <dd class="text-fg">{{ n.publish_at | date: 'EEE d MMM y, h:mm a' }}</dd>
              </div>
            }
            @if (n.published_at) {
              <div>
                <dt class="text-xs text-fg-muted">Sent</dt>
                <dd class="text-fg">{{ n.published_at | date: 'EEE d MMM y, h:mm a' }}</dd>
              </div>
            }
            @if (n.expires_at) {
              <div>
                <dt class="text-xs text-fg-muted">Leaves feeds</dt>
                <dd class="text-fg">{{ n.expires_at | date: 'EEE d MMM y' }}</dd>
              </div>
            }
            <div>
              <dt class="text-xs text-fg-muted">Written by</dt>
              <dd class="text-fg">{{ n.created_by_name }}</dd>
            </div>
          </dl>
          @if (sent() && n.channels.length) {
            <a
              *hasPermission="logs"
              [routerLink]="['/communication/deliveries']"
              [queryParams]="{ announcement_id: n.id }"
              class="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-primary-600 hover:underline"
            >
              <ui-icon name="mail-check" [size]="15" /> Email & SMS deliveries
            </a>
          }
        </ui-card>
      </div>

      @if (sent()) {
        <ui-card flush class="mt-5">
          <div class="px-4 pt-3 sm:px-5">
            <h2 class="mb-2 text-sm font-semibold text-fg">Read receipts</h2>
            <ui-tabs [tabs]="tabs()" [active]="tab()" (activeChange)="setTab($event)" />
          </div>
          @if (receiptsError(); as err) {
            <ui-empty-state icon="circle-alert" title="Couldn't load receipts" [description]="err">
              <button uiButton variant="outline" (click)="loadReceipts()">Try again</button>
            </ui-empty-state>
          } @else {
            <ui-data-table
              [columns]="columns()"
              [rows]="receipts() ?? []"
              [loading]="!receipts()"
              trackBy="user_id"
            >
              <ng-template uiCell="user_type" let-row>{{ userType(row.user_type) }}</ng-template>
              <ng-template uiCell="read_at" let-row>
                @if (row.read_at) {
                  {{ row.read_at | date: 'MMM d, h:mm a' }}
                } @else {
                  <span class="text-fg-subtle">Not yet</span>
                }
              </ng-template>
              <ng-template uiCell="acknowledged_at" let-row>
                @if (row.acknowledged_at) {
                  <span class="inline-flex items-center gap-1 text-success">
                    <ui-icon name="circle-check" [size]="14" />
                    {{ row.acknowledged_at | date: 'MMM d, h:mm a' }}
                  </span>
                } @else {
                  <span class="text-fg-subtle">Not yet</span>
                }
              </ng-template>
              <ui-empty-state
                empty
                icon="circle-check"
                [title]="tab() === 'pending' ? 'Everyone is done' : 'Nobody to show'"
                [description]="
                  tab() === 'pending'
                    ? 'Every recipient with an account has ' +
                      (n.requires_ack ? 'acknowledged' : 'read') +
                      ' this notice.'
                    : 'Nobody in the audience has a portal account.'
                "
              />
            </ui-data-table>
          }
        </ui-card>
      }
    }
  `,
})
export class NoticePage {
  readonly id = input.required<string>();
  private readonly api = inject(CommsApi);
  private readonly ctx = inject(TenantContext);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  protected readonly manage = MANAGE;
  protected readonly logs = LOGS;
  protected readonly statusMeta = NOTICE_STATUS;
  protected readonly pc = percent;
  protected readonly size = formatBytes;
  protected readonly notice = signal<Notice | null>(null);
  protected readonly lookups = signal<Lookups | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal<'edit' | 'publish' | 'archive' | null>(null);
  protected readonly tab = signal<'pending' | 'all'>('pending');
  protected readonly receipts = signal<Receipt[] | null>(null);
  protected readonly receiptsError = signal<string | null>(null);
  private seq = 0;

  protected readonly sent = computed(() => {
    const s = this.notice()?.status;
    return s === 'published' || s === 'archived';
  });
  protected readonly scheduledLater = computed(() => {
    const at = this.notice()?.publish_at;
    return !!at && new Date(at) > new Date();
  });
  protected readonly subtitle = computed(() => {
    const n = this.notice()!;
    return n.branch_id ? n.branch_name : 'All branches';
  });
  protected readonly audience = computed(() =>
    describeAudience(this.notice()!.audience, this.lookups()),
  );
  protected readonly channels = computed(() =>
    ['In the app', ...this.notice()!.channels.map((c) => (c === 'sms' ? 'SMS' : 'Email'))].join(
      ', ',
    ),
  );
  protected readonly tabs = computed<TabItem[]>(() => {
    const n = this.notice()!;
    const done = n.requires_ack ? n.ack_count : n.read_count;
    return [
      {
        id: 'pending',
        label: n.requires_ack ? 'Not acknowledged' : 'Not read',
        count: n.readers - done,
      },
      { id: 'all', label: 'Everyone', count: n.readers },
    ];
  });
  protected readonly columns = computed<TableColumn<Receipt>[]>(() => [
    { key: 'full_name', header: 'Name' },
    { key: 'user_type', header: 'Type', class: 'hidden sm:table-cell' },
    { key: 'read_at', header: 'Read' },
    ...(this.notice()?.requires_ack
      ? [{ key: 'acknowledged_at' as const, header: 'Acknowledged' }]
      : []),
  ]);

  constructor() {
    effect(() => {
      this.id();
      untracked(() => void this.load());
    });
  }

  protected userType(t: string): string {
    return USER_TYPE[t] ?? t;
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.notice.set(null);
    try {
      const n = await firstValueFrom(this.api.get(this.id()));
      if (mine !== this.seq) return;
      this.notice.set(n);
      if (n.status === 'published' || n.status === 'archived') void this.loadReceipts();
      if (this.auth.can('comms.announcement.manage') && !this.lookups())
        this.api.lookups(n.branch_id).subscribe({
          next: (l) => this.lookups.set(l),
          error: () => undefined,
        });
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  async loadReceipts(): Promise<void> {
    const mine = this.seq;
    this.receipts.set(null);
    this.receiptsError.set(null);
    try {
      const r = await firstValueFrom(this.api.receipts(this.id(), this.tab() === 'pending'));
      if (mine === this.seq) this.receipts.set(r);
    } catch (e) {
      if (mine === this.seq) this.receiptsError.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected setTab(t: string): void {
    this.tab.set(t as 'pending' | 'all');
    void this.loadReceipts();
  }

  protected async edit(): Promise<void> {
    this.busy.set('edit');
    try {
      const done = openComposer(
        { api: this.api, drawer: this.drawer, ctx: this.ctx },
        this.notice(),
      );
      const n = await done;
      if (n) {
        this.toast.success(savedMessage(n));
        await this.load();
      }
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't open the composer", COMMS_ERRORS[p.code] ?? p.detail);
    } finally {
      this.busy.set(null);
    }
  }

  protected async publish(): Promise<void> {
    const n = this.notice()!;
    const later = this.scheduledLater();
    const ok = await this.dialogs.confirm({
      title: later ? 'Schedule this notice?' : 'Publish this notice?',
      message: later
        ? 'It goes out automatically at the scheduled time. You can still edit it until then.'
        : `It goes out now${n.channels.length ? ', including ' + n.channels.map((c) => (c === 'sms' ? 'SMS' : 'email')).join(' and ') : ''}. Published notices can't be edited.`,
      confirmText: later ? 'Schedule' : 'Publish',
    });
    if (!ok) return;
    this.busy.set('publish');
    try {
      const out = await firstValueFrom(this.api.publish(n.id));
      this.toast.success(savedMessage(out));
      await this.load();
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't publish", COMMS_ERRORS[p.code] ?? p.detail);
    } finally {
      this.busy.set(null);
    }
  }

  protected async archive(): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: 'Archive this notice?',
      message: "It leaves everyone's feed. Read receipts are kept.",
      confirmText: 'Archive',
    });
    if (!ok) return;
    this.busy.set('archive');
    try {
      await firstValueFrom(this.api.archive(this.id()));
      this.toast.success('Notice archived');
      await this.load();
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't archive", COMMS_ERRORS[p.code] ?? p.detail);
    } finally {
      this.busy.set(null);
    }
  }

  protected async remove(): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: 'Delete this notice?',
      message: 'It has not been sent, so nobody will notice.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.remove(this.id()));
      this.toast.success('Notice deleted');
      void this.router.navigate(['/communication']);
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't delete", COMMS_ERRORS[p.code] ?? p.detail);
    }
  }

  protected async openFile(fileId: string): Promise<void> {
    try {
      window.open(await firstValueFrom(this.api.fileUrl(fileId)), '_blank', 'noopener');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't open the file", COMMS_ERRORS[p.code] ?? p.detail);
    }
  }
}
