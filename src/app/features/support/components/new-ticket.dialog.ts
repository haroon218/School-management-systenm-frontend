import { DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  CATEGORIES,
  CATEGORY_META,
  ticketError,
  type TicketCategory,
  type TicketThread,
} from '../../../shared/support/support.models';
import {
  UiButton,
  UiDialogShell,
  UiFormField,
  UiIcon,
  UiInput,
  UiSwitch,
} from '../../../shared/ui';
import { SupportApi, errorText } from '../data-access/support.api';

/** Raise a ticket with Campus OS. Closes with the new ticket. */
@Component({
  selector: 'app-new-ticket-dialog',
  imports: [UiButton, UiDialogShell, UiFormField, UiIcon, UiInput, UiSwitch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: '--dialog-w: 42rem' },
  template: `
    <ui-dialog-shell
      title="Contact support"
      description="A real person at Campus OS reads every ticket. You'll see replies here and under Help & support."
    >
      <div class="flex flex-col gap-5">
        <fieldset>
          <legend class="mb-2 text-sm font-medium text-fg">What's this about?</legend>
          <div class="grid gap-2 sm:grid-cols-3" role="radiogroup" data-testid="ticket-categories">
            @for (c of categories; track c) {
              <label
                class="group flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-3 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-primary-500/30"
                [class]="
                  category() === c
                    ? 'border-primary-500 bg-primary-50 shadow-xs dark:bg-primary-900/30'
                    : 'border-border hover:border-border-strong hover:bg-surface-2'
                "
              >
                <input
                  type="radio"
                  name="category"
                  class="sr-only"
                  [checked]="category() === c"
                  (change)="category.set(c)"
                />
                <span
                  class="flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors"
                  [class]="
                    category() === c
                      ? 'bg-primary-600 text-white'
                      : 'bg-surface-2 text-fg-muted group-hover:text-fg'
                  "
                >
                  <ui-icon [name]="meta[c].icon" [size]="16" />
                </span>
                <span class="flex min-w-0 flex-col">
                  <span class="text-sm font-medium text-fg">{{ meta[c].label }}</span>
                  <span class="text-xs leading-snug text-fg-muted">{{ meta[c].hint }}</span>
                </span>
              </label>
            }
          </div>
        </fieldset>

        <ui-form-field
          label="Subject"
          for="ticket-subject"
          required
          [hint]="subject().length + ' / 150'"
        >
          <input
            id="ticket-subject"
            uiInput
            maxlength="150"
            placeholder="e.g. Fee report total doesn't match our cash book"
            [value]="subject()"
            (input)="subject.set($any($event.target).value)"
          />
        </ui-form-field>

        <ui-form-field
          label="Details"
          for="ticket-body"
          required
          hint="What you expected, what happened instead, and where (page, class, student or invoice number)."
        >
          <textarea
            id="ticket-body"
            uiInput
            rows="5"
            maxlength="5000"
            placeholder="The more detail, the faster we can help."
            [value]="body()"
            (input)="body.set($any($event.target).value)"
          ></textarea>
        </ui-form-field>

        <div
          class="rounded-xl border px-4 py-3 transition-colors"
          [class]="urgent() ? 'border-danger/40 bg-danger-soft' : 'border-border bg-surface-2/60'"
        >
          <ui-switch
            [(checked)]="urgent"
            description="Use it when something blocks the school today: fees can't be collected, staff can't sign in."
          >
            <span class="font-medium">This is urgent</span>
          </ui-switch>
        </div>
      </div>

      @if (error()) {
        <p class="mt-3 flex items-center gap-2 text-sm text-danger" role="alert">
          <ui-icon name="circle-alert" [size]="16" /> {{ error() }}
        </p>
      }

      <div dialog-footer>
        <button uiButton variant="ghost" (click)="ref.close()">Cancel</button>
        <button uiButton icon="send" [disabled]="!!problem()" [loading]="saving()" (click)="save()">
          Send to support
        </button>
      </div>
    </ui-dialog-shell>
  `,
})
export class NewTicketDialog {
  protected readonly ref = inject<DialogRef<TicketThread>>(DialogRef);
  private readonly api = inject(SupportApi);
  protected readonly categories = CATEGORIES;
  protected readonly meta = CATEGORY_META;

  protected readonly category = signal<TicketCategory | null>(null);
  protected readonly subject = signal('');
  protected readonly body = signal('');
  protected readonly urgent = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly problem = computed(() =>
    ticketError({
      category: this.category() ?? undefined,
      subject: this.subject(),
      body: this.body(),
    }),
  );

  protected async save(): Promise<void> {
    if (this.problem() || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      const t = await this.api.open({
        category: this.category()!,
        subject: this.subject().trim(),
        body: this.body().trim(),
        priority: this.urgent() ? 'urgent' : 'normal',
      });
      this.ref.close(t);
    } catch (e) {
      this.error.set(errorText(e, 'Could not send the ticket'));
    } finally {
      this.saving.set(false);
    }
  }
}
