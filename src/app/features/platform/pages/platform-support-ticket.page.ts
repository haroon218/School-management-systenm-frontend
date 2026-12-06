import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import {
  CATEGORY_META,
  STATUS_META,
  ticketRef,
  waiting,
  type TicketPriority,
  type TicketStatus,
  type TriageInput,
} from '../../../shared/support/support.models';
import { TicketConversation } from '../../../shared/support/ticket-conversation';
import {
  ToastService,
  UiAvatar,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiIcon,
  UiSelect,
  UiSkeleton,
} from '../../../shared/ui';
import { SupportDeskTicketStore } from '../data-access/platform.stores';

const STATUSES: TicketStatus[] = ['open', 'answered', 'resolved'];
const PRIORITIES: TicketPriority[] = ['normal', 'urgent'];

/** Openers for a reply; they go into the box to be finished, never sent as they are. */
const SNIPPETS: { label: string; text: string }[] = [
  {
    label: 'Looking into it',
    text: 'Thanks for the detail. I’m looking into this now and will update you here shortly.',
  },
  {
    label: 'Need more info',
    text: 'Could you tell us which page you were on, and the student, class or invoice number involved?',
  },
  {
    label: 'Fixed',
    text: 'This is fixed now. Could you check on your side and let us know it looks right?',
  },
];

/** `/platform/support/:id` — a ticket's conversation with triage (status, priority, assignee). */
@Component({
  selector: 'app-platform-support-ticket-page',
  imports: [
    DatePipe,
    RouterLink,
    TicketConversation,
    UiAvatar,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiSelect,
    UiSkeleton,
  ],
  providers: [SupportDeskTicketStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './platform-support-ticket.page.html',
})
export class PlatformSupportTicketPage {
  readonly id = input.required<string>();
  protected readonly store = inject(SupportDeskTicketStore);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  protected readonly category = CATEGORY_META;
  protected readonly status = STATUS_META.platform;
  protected readonly statuses = STATUSES;
  protected readonly short: Record<TicketStatus, string> = {
    open: 'Needs reply',
    answered: 'Waiting',
    resolved: 'Resolved',
  };
  protected readonly priorities = PRIORITIES;
  protected readonly snippets = SNIPPETS;
  protected readonly ref = ticketRef;
  protected readonly waiting = waiting;
  protected readonly draft = signal('');
  protected readonly meName = computed(() => this.auth.me()?.full_name ?? null);
  protected readonly meId = computed(() => this.auth.me()?.id ?? null);

  constructor() {
    effect(() => void this.store.load(this.id()));
  }

  protected useSnippet(text: string): void {
    const cur = this.draft().trim();
    this.draft.set(cur ? `${cur}\n\n${text}` : text);
  }

  protected async send(body: string): Promise<void> {
    const err = await this.store.reply(body);
    if (err) {
      this.toast.error(err);
      return;
    }
    this.draft.set('');
    this.toast.success('Reply sent. The school sees it straight away.');
  }

  protected async triage(input: TriageInput, done: string): Promise<void> {
    const err = await this.store.triage(input);
    if (err) this.toast.error(err);
    else this.toast.success(done);
  }

  protected setStatus(s: TicketStatus): void {
    if (s === this.store.ticket()?.status) return;
    void this.triage(
      { status: s },
      s === 'resolved' ? 'Ticket resolved.' : `Moved to “${this.status[s].label}”.`,
    );
  }

  protected setPriority(p: TicketPriority): void {
    if (p === this.store.ticket()?.priority) return;
    void this.triage(
      { priority: p },
      p === 'urgent' ? 'Marked urgent.' : 'Priority set to normal.',
    );
  }

  protected assign(id: string): void {
    if (!id) void this.triage({ unassign: true }, 'Unassigned.');
    else {
      const name = this.store.agents().find((a) => a.id === id)?.name ?? 'them';
      void this.triage(
        { assigned_to: id },
        id === this.meId() ? 'Assigned to you.' : `Assigned to ${name}.`,
      );
    }
  }
}
