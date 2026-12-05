import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { toProblem } from '../../../core/http/api.models';
import { NotificationsService } from '../../../core/notifications/notifications.service';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  DrawerService,
  ToastService,
  UiAvatar,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiIcon,
  UiInput,
  UiPageHeader,
  UiSkeleton,
} from '../../../shared/ui';
import { NewThreadDrawer, type NewThreadData } from '../components/new-thread.drawer';
import { MessagesApi } from '../data-access/messages.api';
import {
  MESSAGE_MAX,
  type Thread,
  type ThreadSummary,
  byDay,
  threadTitle,
} from '../data-access/messages.models';

/** `/messages` and `/messages/:id`: conversations on the left, the open one on the right. */
@Component({
  selector: 'app-messages-page',
  imports: [
    DatePipe,
    FormsModule,
    HasPermissionDirective,
    RouterLink,
    UiAvatar,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiInput,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Messages"
      description="Conversations with guardians about their children."
    >
      <button uiButton icon="plus" *hasPermission="'comms.message.send'" (click)="compose()">
        New conversation
      </button>
    </ui-page-header>

    <div class="grid gap-5 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <ui-card flush [class.max-lg:hidden]="!!id()">
        @if (listError(); as err) {
          <ui-empty-state
            icon="circle-alert"
            title="Couldn't load conversations"
            [description]="err"
          >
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
            icon="message-square"
            title="No conversations yet"
            description="Start one from here or from a student's profile."
          />
        } @else {
          <ul class="divide-y divide-border" aria-label="Conversations">
            @for (t of items(); track t.id) {
              <li>
                <a
                  [routerLink]="['/messages', t.id]"
                  class="flex gap-3 px-4 py-3 transition-colors hover:bg-surface-2"
                  [class.bg-primary-50]="t.id === id()"
                  [attr.aria-current]="t.id === id() ? 'page' : null"
                >
                  <ui-avatar [name]="t.with || '?'" [size]="36" />
                  <span class="min-w-0 flex-1">
                    <span class="flex items-baseline gap-2">
                      <span
                        class="flex-1 truncate text-sm"
                        [class]="t.unread ? 'font-semibold text-fg' : 'text-fg'"
                        >{{ t.with }}</span
                      >
                      <span class="shrink-0 text-[11px] text-fg-subtle">{{
                        t.last_message_at | date: when(t.last_message_at)
                      }}</span>
                    </span>
                    <span class="block truncate text-xs text-fg-muted">{{ title(t) }}</span>
                    <span class="flex items-center gap-2">
                      <span class="line-clamp-1 flex-1 text-xs text-fg-subtle">{{
                        t.last_message
                      }}</span>
                      @if (t.unread) {
                        <ui-badge tone="primary"
                          >{{ t.unread }}<span class="sr-only"> unread</span></ui-badge
                        >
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
              icon="message-square"
              title="Pick a conversation"
              description="Choose a conversation on the left to read and reply."
            />
          </ui-card>
        } @else if (threadError(); as err) {
          <ui-card>
            <ui-empty-state
              icon="circle-alert"
              title="Couldn't open the conversation"
              [description]="err"
            >
              <a uiButton variant="outline" routerLink="/messages">Back to messages</a>
            </ui-empty-state>
          </ui-card>
        } @else if (!thread()) {
          <ui-card><ui-skeleton class="h-96 w-full" /></ui-card>
        } @else {
          @let t = thread()!;
          <ui-card flush class="flex h-[calc(100dvh-14rem)] min-h-96 flex-col">
            <div class="flex items-start gap-3 border-b border-border px-4 py-3">
              <a
                routerLink="/messages"
                class="mt-0.5 text-fg-muted hover:text-fg lg:hidden"
                aria-label="All conversations"
              >
                <ui-icon name="arrow-left" [size]="18" />
              </a>
              <div class="min-w-0 flex-1">
                <h2 class="truncate text-base font-semibold text-fg">{{ title(t) }}</h2>
                <p class="truncate text-xs text-fg-muted">
                  @if (t.student_id) {
                    About
                    @if (canStudents) {
                      <a
                        class="text-primary-600 hover:underline"
                        [routerLink]="['/students', t.student_id]"
                        >{{ t.student_name }}</a
                      >
                    } @else {
                      {{ t.student_name }}
                    }
                    ·
                  }
                  {{ others(t) }}
                </p>
              </div>
              <button
                uiButton
                variant="ghost"
                size="sm"
                icon="rotate-ccw"
                aria-label="Refresh"
                [loading]="refreshing()"
                (click)="refresh()"
              ></button>
            </div>

            <div #scroller class="flex-1 overflow-y-auto px-4 py-3" aria-live="polite">
              @if (t.older_cursor) {
                <div class="mb-3 text-center">
                  <button
                    uiButton
                    variant="ghost"
                    size="sm"
                    [loading]="loadingOlder()"
                    (click)="loadOlder()"
                  >
                    Load earlier messages
                  </button>
                </div>
              }
              @for (g of days(); track g.day) {
                <p class="my-3 text-center text-[11px] font-medium text-fg-subtle">
                  {{ g.messages[0].created_at | date: 'EEE d MMM y' }}
                </p>
                <ol class="flex flex-col gap-2">
                  @for (m of g.messages; track m.id) {
                    <li class="flex" [class.justify-end]="m.mine">
                      <div
                        class="max-w-[80%] rounded-lg px-3 py-2 text-sm"
                        [class]="m.mine ? 'bg-primary-600 text-white' : 'bg-surface-2 text-fg'"
                      >
                        @if (!m.mine) {
                          <p class="mb-0.5 text-xs font-medium text-fg-muted">
                            {{ m.sender_name }}
                          </p>
                        }
                        <p class="whitespace-pre-line break-words">{{ m.body }}</p>
                        <p
                          class="mt-1 text-right text-[10px]"
                          [class]="m.mine ? 'text-primary-100' : 'text-fg-subtle'"
                        >
                          {{ m.created_at | date: 'h:mm a' }}
                        </p>
                      </div>
                    </li>
                  }
                </ol>
              }
            </div>

            <form
              class="flex items-end gap-2 border-t border-border px-4 py-3"
              (submit)="$event.preventDefault(); send()"
            >
              <textarea
                uiInput
                class="max-h-40 min-h-10 flex-1 resize-y"
                rows="2"
                name="draft"
                aria-label="Message"
                placeholder="Write a message…  (Ctrl+Enter to send)"
                [attr.maxlength]="max"
                [(ngModel)]="draft"
                (keydown.control.enter)="send()"
                (keydown.meta.enter)="send()"
              ></textarea>
              <button
                uiButton
                type="submit"
                icon="send"
                [loading]="sending()"
                [disabled]="!draft.trim()"
              >
                Send
              </button>
            </form>
          </ui-card>
        }
      </div>
    </div>
  `,
})
export class MessagesPage {
  readonly id = input<string>();
  /** `?student=<id>&name=<name>` opens "New conversation" for that student (from the student profile). */
  readonly student = input<string>();
  readonly name = input<string>();
  private readonly api = inject(MessagesApi);
  protected readonly canStudents = inject(AuthService).can('students.student.view');
  private readonly bell = inject(NotificationsService);
  private readonly toast = inject(ToastService);
  private readonly drawer = inject(DrawerService);
  private readonly router = inject(Router);
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  protected readonly max = MESSAGE_MAX;
  protected readonly title = threadTitle;
  protected readonly items = signal<ThreadSummary[] | null>(null);
  protected readonly cursor = signal<string | null>(null);
  protected readonly listError = signal<string | null>(null);
  protected readonly more = signal(false);
  protected readonly thread = signal<Thread | null>(null);
  protected readonly threadError = signal<string | null>(null);
  protected readonly refreshing = signal(false);
  protected readonly loadingOlder = signal(false);
  protected readonly sending = signal(false);
  protected readonly days = computed(() => byDay(this.thread()?.messages ?? []));
  protected draft = '';
  private listSeq = 0;
  private threadSeq = 0;

  constructor() {
    void this.loadList();
    effect(() => {
      const id = this.id();
      untracked(() => void this.open(id));
    });
    effect(() => {
      const s = this.student();
      if (s) untracked(() => this.compose({ id: s, full_name: this.name() ?? '' }));
    });
  }

  protected when(iso: string): string {
    const d = new Date(iso);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) return 'h:mm a';
    return d.getFullYear() === now.getFullYear() ? 'MMM d' : 'MMM d, y';
  }

  protected others(t: Thread): string {
    return t.participants
      .filter((p) => p.role !== t.my_role)
      .map((p) => p.full_name)
      .join(', ');
  }

  async loadList(): Promise<void> {
    const mine = ++this.listSeq;
    this.listError.set(null);
    this.items.set(null);
    try {
      const p = await firstValueFrom(this.api.threads());
      if (mine !== this.listSeq) return;
      this.items.set(p.items.map((t) => (t.id === this.id() ? { ...t, unread: 0 } : t)));
      this.cursor.set(p.next_cursor);
    } catch (e) {
      if (mine === this.listSeq) this.listError.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async loadMore(): Promise<void> {
    const mine = this.listSeq;
    this.more.set(true);
    try {
      const p = await firstValueFrom(this.api.threads(undefined, this.cursor()!));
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
    const mine = ++this.threadSeq;
    this.thread.set(null);
    this.threadError.set(null);
    this.draft = '';
    if (!id) return;
    try {
      const t = await firstValueFrom(this.api.thread(id));
      if (mine !== this.threadSeq) return;
      this.thread.set(t);
      this.items.update(
        (list) => list?.map((x) => (x.id === id ? { ...x, unread: 0 } : x)) ?? list,
      );
      void this.bell.refreshCounts();
      this.scrollToEnd();
    } catch (e) {
      if (mine === this.threadSeq)
        this.threadError.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async refresh(): Promise<void> {
    const id = this.id();
    if (!id) return;
    this.refreshing.set(true);
    try {
      const t = await firstValueFrom(this.api.thread(id));
      if (id === this.id()) {
        this.thread.set(t);
        this.scrollToEnd();
      }
    } catch (e) {
      this.toast.error("Couldn't refresh", toProblem(e).detail);
    } finally {
      this.refreshing.set(false);
    }
  }

  protected async loadOlder(): Promise<void> {
    const t = this.thread();
    if (!t?.older_cursor) return;
    this.loadingOlder.set(true);
    try {
      const p = await firstValueFrom(this.api.older(t.id, t.older_cursor));
      this.thread.update((cur) =>
        cur && cur.id === t.id
          ? { ...cur, messages: [...p.items, ...cur.messages], older_cursor: p.next_cursor ?? '' }
          : cur,
      );
    } catch (e) {
      this.toast.error("Couldn't load earlier messages", toProblem(e).detail);
    } finally {
      this.loadingOlder.set(false);
    }
  }

  protected async send(): Promise<void> {
    const t = this.thread();
    const body = this.draft.trim();
    if (!t || !body || this.sending()) return;
    this.sending.set(true);
    try {
      const m = await firstValueFrom(this.api.reply(t.id, body));
      this.draft = '';
      this.thread.update((cur) =>
        cur?.id === t.id ? { ...cur, messages: [...cur.messages, m] } : cur,
      );
      this.items.update((list) => {
        if (!list) return list;
        const row = list.find((x) => x.id === t.id);
        if (!row) return list;
        const moved = {
          ...row,
          last_message: m.body,
          last_sender: m.sender_name,
          last_message_at: m.created_at,
          unread: 0,
        };
        return [moved, ...list.filter((x) => x.id !== t.id)];
      });
      this.scrollToEnd();
    } catch (e) {
      this.toast.error("Couldn't send", toProblem(e).detail);
    } finally {
      this.sending.set(false);
    }
  }

  protected compose(student?: NewThreadData['student']): void {
    this.drawer
      .open<Thread, NewThreadData, NewThreadDrawer>(NewThreadDrawer, { student }, '32rem')
      .closed.subscribe((t) => {
        if (this.student()) void this.router.navigate([], { queryParams: {}, replaceUrl: true });
        if (!t) return;
        this.toast.success('Message sent');
        void this.loadList();
        void this.router.navigate(['/messages', t.id]);
      });
  }

  private scrollToEnd(): void {
    setTimeout(() => {
      const el = this.scroller()?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }
}
