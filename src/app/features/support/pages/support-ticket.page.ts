import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { CATEGORY_META, STATUS_META, ticketRef } from '../../../shared/support/support.models';
import { TicketConversation } from '../../../shared/support/ticket-conversation';
import {
  ToastService,
  UiAvatar,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiIcon,
  UiSkeleton,
} from '../../../shared/ui';
import { SupportTicketStore } from '../data-access/support.stores';

/** `/support/:id` — one ticket: the conversation with Campus OS and its details. */
@Component({
  selector: 'app-support-ticket-page',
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
    UiSkeleton,
  ],
  providers: [SupportTicketStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './support-ticket.page.html',
})
export class SupportTicketPage {
  readonly id = input.required<string>();
  protected readonly store = inject(SupportTicketStore);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  protected readonly category = CATEGORY_META;
  protected readonly status = STATUS_META.school;
  protected readonly ref = ticketRef;
  protected readonly draft = signal('');
  protected readonly meName = computed(() => this.auth.me()?.full_name ?? null);
  protected readonly resolving = signal(false);
  private readonly conversation = viewChild(TicketConversation);

  protected readonly notice = computed(() =>
    this.store.ticket()?.status === 'resolved'
      ? 'This ticket is resolved. Replying reopens it.'
      : null,
  );

  constructor() {
    effect(() => void this.store.load(this.id()));
  }

  protected async send(body: string): Promise<void> {
    const reopening = this.store.ticket()?.status === 'resolved';
    const err = await this.store.reply(body);
    if (err) {
      this.toast.error(err);
      return;
    }
    this.draft.set('');
    if (reopening) this.toast.success('Ticket reopened. Support will reply here.');
  }

  protected async resolve(): Promise<void> {
    this.resolving.set(true);
    const err = await this.store.resolve();
    this.resolving.set(false);
    if (err) this.toast.error(err);
    else this.toast.success('Marked as resolved. Thanks for letting us know!');
  }

  protected replyFocus(): void {
    this.conversation()?.focus();
  }
}
