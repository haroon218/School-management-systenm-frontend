import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { NotificationsService } from '../../../core/notifications/notifications.service';
import {
  type TabItem,
  ToastService,
  UiButton,
  UiCard,
  UiEmptyState,
  UiIcon,
  UiPageHeader,
  UiSkeleton,
  UiTabs,
} from '../../../shared/ui';
import { CommsApi } from '../data-access/comms.api';
import { COMMS_ERRORS, type FeedItem, formatBytes } from '../data-access/comms.models';

/** `/notices` and `/notices/:id` — the notices sent to me: list on the left, the open one on the right. */
@Component({
  selector: 'app-my-notices-page',
  imports: [
    DatePipe,
    RouterLink,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiPageHeader,
    UiSkeleton,
    UiTabs,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header title="My notices" description="Notices the school has sent you." />

    <div class="grid gap-5 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <ui-card flush [class.max-lg:hidden]="!!id()">
        <div class="px-3 pt-2">
          <ui-tabs [tabs]="tabs" [active]="tab()" (activeChange)="setTab($event)" />
        </div>
        @if (listError(); as err) {
          <ui-empty-state icon="circle-alert" title="Couldn't load notices" [description]="err">
            <button uiButton variant="outline" (click)="loadList()">Try again</button>
          </ui-empty-state>
        } @else if (!items()) {
          <div class="flex flex-col gap-3 p-4">
            @for (i of [1, 2, 3, 4]; track i) {
              <ui-skeleton class="h-14 w-full" />
            }
          </div>
        } @else if (!items()!.length) {
          <ui-empty-state
            icon="inbox"
            [title]="tab() === 'unread' ? 'All caught up' : 'No notices'"
            [description]="
              tab() === 'unread'
                ? 'You have read every notice.'
                : 'Nothing has been sent to you yet.'
            "
          />
        } @else {
          <ul class="divide-y divide-border">
            @for (n of items(); track n.id) {
              <li>
                <a
                  [routerLink]="['/notices', n.id]"
                  class="flex gap-3 px-4 py-3 transition-colors hover:bg-surface-2"
                  [class.bg-primary-50]="n.id === id()"
                  [attr.aria-current]="n.id === id() ? 'page' : null"
                >
                  <span
                    class="mt-1.5 size-2 shrink-0 rounded-full"
                    [class]="n.read_at ? 'bg-transparent' : 'bg-primary-600'"
                  >
                    @if (!n.read_at) {
                      <span class="sr-only">Unread</span>
                    }
                  </span>
                  <span class="min-w-0 flex-1">
                    <span
                      class="block truncate text-sm"
                      [class]="n.read_at ? 'text-fg' : 'font-semibold text-fg'"
                      >{{ n.title }}</span
                    >
                    <span class="line-clamp-1 text-xs text-fg-muted">{{ n.body }}</span>
                    <span class="mt-0.5 flex items-center gap-2 text-[11px] text-fg-subtle">
                      {{ n.published_at | date: 'MMM d' }}
                      @if (n.requires_ack && !n.acknowledged_at) {
                        <span class="font-medium text-warning">Needs your acknowledgement</span>
                      }
                    </span>
                  </span>
                </a>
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
        }
      </ui-card>

      <div [class.max-lg:hidden]="!id()">
        @if (!id()) {
          <ui-card>
            <ui-empty-state
              icon="megaphone"
              title="Pick a notice"
              description="Choose a notice on the left to read it."
            />
          </ui-card>
        } @else if (itemError(); as err) {
          <ui-card>
            <ui-empty-state
              icon="circle-alert"
              title="Couldn't open the notice"
              [description]="err"
            >
              <a uiButton variant="outline" routerLink="/notices">Back to notices</a>
            </ui-empty-state>
          </ui-card>
        } @else if (!item()) {
          <ui-card><ui-skeleton class="h-64 w-full" /></ui-card>
        } @else {
          @let n = item()!;
          <ui-card>
            <a
              routerLink="/notices"
              class="mb-3 inline-flex items-center gap-1 text-sm text-fg-muted hover:text-fg lg:hidden"
            >
              <ui-icon name="arrow-left" [size]="15" /> All notices
            </a>
            <h2 class="text-lg font-semibold text-fg">{{ n.title }}</h2>
            <p class="mt-1 text-xs text-fg-muted">
              {{ n.created_by_name }} · {{ n.published_at | date: 'EEE d MMM y, h:mm a' }}
            </p>
            <p class="mt-5 text-sm leading-relaxed whitespace-pre-line text-fg">{{ n.body }}</p>
            @if (n.attachments.length) {
              <ul class="mt-5 flex flex-wrap gap-2">
                @for (a of n.attachments; track a.id) {
                  <li>
                    <button
                      type="button"
                      class="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-left text-sm hover:bg-surface-2"
                      (click)="download(n, a.id)"
                    >
                      <ui-icon name="paperclip" [size]="15" class="text-fg-subtle" />
                      <span class="text-fg">{{ a.file_name }}</span>
                      <span class="text-xs text-fg-muted">{{ size(a.size_bytes) }}</span>
                    </button>
                  </li>
                }
              </ul>
            }
            @if (n.requires_ack) {
              <div
                class="mt-6 flex flex-wrap items-center gap-3 rounded-md border border-border bg-surface-2 px-4 py-3"
              >
                @if (n.acknowledged_at) {
                  <ui-icon name="circle-check" [size]="18" class="text-success" />
                  <p class="text-sm text-fg">
                    You acknowledged this on {{ n.acknowledged_at | date: 'MMM d, h:mm a' }}.
                  </p>
                } @else {
                  <p class="flex-1 text-sm text-fg">
                    The school asks you to confirm you've read this.
                  </p>
                  <button uiButton icon="check" [loading]="acking()" (click)="acknowledge(n)">
                    I've read this
                  </button>
                }
              </div>
            }
          </ui-card>
        }
      </div>
    </div>
  `,
})
export class MyNoticesPage {
  readonly id = input<string>();
  private readonly api = inject(CommsApi);
  private readonly bell = inject(NotificationsService);
  private readonly toast = inject(ToastService);
  protected readonly size = formatBytes;
  protected readonly tabs: TabItem[] = [
    { id: 'all', label: 'All' },
    { id: 'unread', label: 'Unread' },
  ];
  protected readonly tab = signal<'all' | 'unread'>('all');
  protected readonly items = signal<FeedItem[] | null>(null);
  protected readonly cursor = signal<string | null>(null);
  protected readonly listError = signal<string | null>(null);
  protected readonly more = signal(false);
  protected readonly item = signal<FeedItem | null>(null);
  protected readonly itemError = signal<string | null>(null);
  protected readonly acking = signal(false);
  private listSeq = 0;
  private itemSeq = 0;

  constructor() {
    void this.loadList();
    effect(() => {
      const id = this.id();
      untracked(() => void this.open(id));
    });
  }

  protected setTab(t: string): void {
    this.tab.set(t as 'all' | 'unread');
    void this.loadList();
  }

  async loadList(): Promise<void> {
    const mine = ++this.listSeq;
    this.listError.set(null);
    this.items.set(null);
    try {
      const p = await firstValueFrom(this.api.feed(this.tab() === 'unread'));
      if (mine !== this.listSeq) return;
      // The open notice may have just been marked read on the server; keep the local view consistent.
      const open = this.item();
      this.items.set(p.items.map((n) => (open && n.id === open.id ? open : n)));
      this.cursor.set(p.next_cursor);
    } catch (e) {
      if (mine === this.listSeq) this.listError.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async loadMore(): Promise<void> {
    const mine = this.listSeq;
    this.more.set(true);
    try {
      const p = await firstValueFrom(this.api.feed(this.tab() === 'unread', this.cursor()!));
      if (mine !== this.listSeq) return;
      this.items.update((i) => [...(i ?? []), ...p.items]);
      this.cursor.set(p.next_cursor);
    } catch (e) {
      this.toast.error("Couldn't load more", toProblem(e).detail);
    } finally {
      this.more.set(false);
    }
  }

  private async open(id: string | undefined): Promise<void> {
    const mine = ++this.itemSeq;
    this.item.set(null);
    this.itemError.set(null);
    if (!id) return;
    try {
      const n = await firstValueFrom(this.api.feedItem(id));
      if (mine !== this.itemSeq) return;
      this.item.set(n);
      this.replace(n);
      void this.bell.readLink(`/notices/${id}`);
    } catch (e) {
      if (mine !== this.itemSeq) return;
      const p = toProblem(e);
      this.itemError.set(
        p.status === 404
          ? "This notice wasn't sent to you, or it has been removed."
          : (p.detail ?? 'Something went wrong.'),
      );
    }
  }

  private replace(n: FeedItem): void {
    this.items.update((list) => list?.map((x) => (x.id === n.id ? n : x)) ?? null);
  }

  protected async acknowledge(n: FeedItem): Promise<void> {
    this.acking.set(true);
    try {
      const out = await firstValueFrom(this.api.acknowledge(n.id));
      this.item.set(out);
      this.replace(out);
      this.toast.success('Thanks — acknowledged');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't acknowledge", COMMS_ERRORS[p.code] ?? p.detail);
    } finally {
      this.acking.set(false);
    }
  }

  protected async download(n: FeedItem, fileId: string): Promise<void> {
    try {
      window.open(await firstValueFrom(this.api.attachmentUrl(n.id, fileId)), '_blank', 'noopener');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't open the file", COMMS_ERRORS[p.code] ?? p.detail);
    }
  }
}
