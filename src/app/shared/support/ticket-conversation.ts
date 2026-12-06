import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  model,
  output,
  viewChild,
} from '@angular/core';
import { UiAvatar } from '../ui/avatar/avatar';
import { UiButton } from '../ui/button/button';
import { UiIcon } from '../ui/icon/icon';
import { threadDays, type SupportSide, type TicketMessage } from './support.models';

/**
 * A support ticket's conversation with its reply box. Messages from the reader's side (their school, or
 * the Campus OS team) sit on the right;
 * Campus OS messages carry a "Support" tag on the school's screen. Ctrl/⌘+Enter sends.
 */
@Component({
  selector: 'app-ticket-conversation',
  imports: [DatePipe, UiAvatar, UiButton, UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col' },
  template: `
    <ol
      class="flex flex-col gap-6 px-4 py-6 sm:px-6"
      aria-label="Conversation"
      data-testid="thread"
    >
      @for (day of days(); track day.key) {
        <li class="flex flex-col gap-5">
          <div class="flex items-center gap-3 text-xs font-medium text-fg-subtle" role="separator">
            <span class="h-px flex-1 bg-border"></span>{{ day.label
            }}<span class="h-px flex-1 bg-border"></span>
          </div>
          @for (m of day.messages; track m.id) {
            @let mine = m.from_platform === (side() === 'platform');
            <article
              class="flex items-end gap-3"
              [style.flex-direction]="mine ? 'row-reverse' : null"
              [attr.data-testid]="mine ? 'msg-mine' : 'msg-theirs'"
            >
              <div class="relative shrink-0">
                <ui-avatar [name]="m.author" [size]="34" />
                @if (m.from_platform) {
                  <span
                    class="absolute flex size-4 items-center justify-center rounded-full bg-primary-600 text-white ring-2 ring-surface"
                    style="right: -4px; bottom: -4px"
                    title="Campus OS support"
                  >
                    <ui-icon name="sparkles" [size]="9" />
                  </span>
                }
              </div>
              <div class="flex max-w-[80%] flex-col gap-1" [class.items-end]="mine">
                <p class="flex items-center gap-2 px-1 text-xs text-fg-subtle">
                  <span class="font-medium text-fg-muted">{{
                    m.author === me() ? 'You' : m.author
                  }}</span>
                  @if (m.from_platform && side() === 'school') {
                    <span
                      class="rounded-full bg-primary-50 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-primary-700 uppercase dark:bg-primary-900/40 dark:text-primary-300"
                    >
                      Support
                    </span>
                  }
                  <time [attr.datetime]="m.created_at">{{ m.created_at | date: 'h:mm a' }}</time>
                </p>
                <div
                  class="rounded-xl px-4 py-2.5 text-sm leading-relaxed break-words whitespace-pre-line shadow-xs"
                  [class]="
                    mine ? 'bg-primary-600 text-white' : 'border border-border bg-surface text-fg'
                  "
                >
                  {{ m.body }}
                </div>
              </div>
            </article>
          }
        </li>
      }
    </ol>

    <div
      class="sticky bottom-0 mt-auto border-t border-border bg-surface/95 px-4 py-4 backdrop-blur sm:px-6"
    >
      @if (notice()) {
        <p class="mb-3 flex items-center gap-2 text-xs text-fg-muted" data-testid="composer-notice">
          <ui-icon name="info" [size]="14" class="text-info" /> {{ notice() }}
        </p>
      }
      <div
        class="rounded-xl border border-border bg-surface transition-shadow focus-within:border-primary-500 focus-within:ring-3 focus-within:ring-primary-500/20"
      >
        <label class="sr-only" for="ticket-reply">Your reply</label>
        <textarea
          #box
          id="ticket-reply"
          rows="3"
          maxlength="5000"
          style="resize: none"
          class="block max-h-64 min-h-20 w-full bg-transparent px-4 pt-3 text-sm text-fg outline-none placeholder:text-fg-subtle"
          [placeholder]="placeholder()"
          [value]="draft()"
          [disabled]="sending()"
          (input)="onInput($event)"
          (keydown)="onKey($event)"
        ></textarea>
        <div class="flex items-center justify-between gap-3 px-3 pb-2.5">
          <span class="hidden items-center gap-1 text-xs text-fg-subtle sm:flex">
            <kbd class="rounded border border-border bg-surface-2 px-1 font-sans">Ctrl</kbd>
            + <kbd class="rounded border border-border bg-surface-2 px-1 font-sans">Enter</kbd> to
            send
          </span>
          <span class="flex items-center gap-3">
            @if (draft().length > 4500) {
              <span class="text-xs text-warning tabular-nums">{{ draft().length }} / 5000</span>
            }
            <button
              uiButton
              size="sm"
              icon="send"
              [disabled]="!canSend()"
              [loading]="sending()"
              (click)="submit()"
            >
              {{ sendLabel() }}
            </button>
          </span>
        </div>
      </div>
    </div>
  `,
})
export class TicketConversation {
  readonly thread = input.required<TicketMessage[]>();
  readonly side = input.required<SupportSide>();
  /** The reader's name: their own messages say "You". */
  readonly me = input<string | null>(null);
  readonly sending = input(false);
  readonly placeholder = input('Write a reply…');
  readonly sendLabel = input('Send reply');
  /** A line above the reply box, e.g. "Replying reopens this ticket." */
  readonly notice = input<string | null>(null);
  readonly draft = model('');
  readonly send = output<string>();

  private readonly box = viewChild<ElementRef<HTMLTextAreaElement>>('box');
  protected readonly days = computed(() => threadDays(this.thread()));
  protected readonly canSend = computed(() => !!this.draft().trim() && !this.sending());

  constructor() {
    // Shrink the box back once a reply has gone.
    effect(() => {
      if (!this.draft()) this.fit();
    });
  }

  protected onInput(e: Event): void {
    this.draft.set((e.target as HTMLTextAreaElement).value);
    this.fit();
  }

  protected onKey(e: KeyboardEvent): void {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      this.submit();
    }
  }

  protected submit(): void {
    if (this.canSend()) this.send.emit(this.draft().trim());
  }

  /** Focus the reply box (e.g. from a "Reply" button). */
  focus(): void {
    this.box()?.nativeElement.focus();
  }

  private fit(): void {
    const el = this.box()?.nativeElement;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 256)}px`;
  }
}
