import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import {
  UiButton,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  UiInput,
  UiSwitch,
} from '../../../shared/ui';
import {
  CHANNEL_LABEL,
  COMMS_ERRORS,
  type EventDef,
  renderTemplate,
  SAMPLE_VARS,
  SMS_MAX,
  smsParts,
  type Template,
  type TemplateInput,
  templateErrors,
} from '../data-access/comms.models';
import { problemMessage } from '../../../core/http/problem';

export interface TemplateDrawerData {
  event: EventDef;
  template: Template;
  save: (input: TemplateInput) => Promise<unknown>;
}

/** Edit one event × channel message with variable chips and a live preview. */
@Component({
  selector: 'app-template-drawer',
  imports: [FormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput, UiSwitch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.event.name + ' · ' + channelLabel"
      [description]="data.event.description"
    >
      @if (tried() && problems().length) {
        <ul
          role="alert"
          class="mb-4 space-y-1 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          @for (e of problems(); track e) {
            <li class="flex gap-2">
              <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ e }}
            </li>
          }
        </ul>
      }
      <form class="flex flex-col gap-5" novalidate (submit)="$event.preventDefault(); submit()">
        <ui-switch
          [checked]="active()"
          (checkedChange)="active.set($event)"
          [description]="
            active() ? 'This message is sent.' : 'Turned off: nothing is sent on this channel.'
          "
          >Send {{ channel === 'sms' ? 'SMS' : channelLabel.toLowerCase() }} messages</ui-switch
        >

        <div>
          <p class="mb-1.5 text-xs font-medium text-fg-muted">Insert a variable</p>
          <div class="flex flex-wrap gap-1.5">
            @for (v of data.event.variables; track v) {
              <button
                type="button"
                class="rounded-full border border-border bg-surface-2 px-2.5 py-0.5 font-mono text-xs text-fg hover:border-primary-500"
                (mousedown)="$event.preventDefault()"
                (click)="insert(v)"
              >
                {{ token(v) }}
              </button>
            }
          </div>
        </div>

        @if (channel !== 'sms') {
          <ui-form-field
            [label]="channel === 'email' ? 'Subject' : 'Title'"
            for="tp-subject"
            required
          >
            <input
              #subjectEl
              uiInput
              id="tp-subject"
              name="subject"
              maxlength="200"
              [ngModel]="subject()"
              (ngModelChange)="subject.set($event)"
              (focus)="focus = 'subject'"
            />
          </ui-form-field>
        }
        <ui-form-field label="Message" for="tp-body" required>
          <textarea
            #bodyEl
            uiInput
            id="tp-body"
            name="body"
            [rows]="channel === 'sms' ? 4 : 8"
            [ngModel]="body()"
            (ngModelChange)="body.set($event)"
            (focus)="focus = 'body'"
          ></textarea>
        </ui-form-field>
        @if (channel === 'sms') {
          <p class="-mt-3 text-xs text-fg-muted tabular-nums">
            Template {{ bodyLength() }} / {{ smsMax }} characters · the sample below is
            {{ previewLength() }} characters, {{ parts() }} SMS
            {{ parts() === 1 ? 'part' : 'parts' }}
          </p>
        }

        <div>
          <p class="mb-1.5 text-xs font-medium text-fg-muted">Preview with sample values</p>
          <div class="rounded-md border border-border bg-surface-2 p-3 text-sm">
            @if (channel !== 'sms') {
              <p class="mb-2 font-medium text-fg">{{ preview().subject }}</p>
            }
            <p class="whitespace-pre-line text-fg">{{ preview().body }}</p>
          </div>
        </div>
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class TemplateDrawer {
  protected readonly data = inject<TemplateDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly channel = this.data.template.channel;
  protected readonly channelLabel = CHANNEL_LABEL[this.channel];
  protected readonly smsMax = SMS_MAX;
  protected readonly subject = signal(this.data.template.subject);
  protected readonly body = signal(this.data.template.body);
  protected readonly active = signal(this.data.template.is_active);
  protected readonly saving = signal(false);
  protected readonly tried = signal(false);
  private readonly serverError = signal<string | null>(null);
  protected focus: 'subject' | 'body' = 'body';
  private readonly subjectEl = viewChild<ElementRef<HTMLInputElement>>('subjectEl');
  private readonly bodyEl = viewChild<ElementRef<HTMLTextAreaElement>>('bodyEl');

  private readonly input = computed<TemplateInput>(() => ({
    event_key: this.data.template.event_key,
    channel: this.channel,
    subject: this.channel === 'sms' ? '' : this.subject(),
    body: this.body(),
    is_active: this.active(),
  }));
  protected readonly problems = computed(() => [
    ...templateErrors(this.input(), this.data.event.variables),
    ...(this.serverError() ? [this.serverError()!] : []),
  ]);
  protected readonly preview = computed(() => ({
    subject: renderTemplate(this.subject(), SAMPLE_VARS),
    body: renderTemplate(this.body(), SAMPLE_VARS),
  }));
  protected readonly bodyLength = computed(() => [...this.body()].length);
  protected readonly previewLength = computed(() => [...this.preview().body].length);
  protected readonly parts = computed(() => smsParts(this.preview().body));

  protected token(v: string): string {
    return '{' + '{' + v + '}' + '}';
  }

  /** Inserts {{v}} at the cursor of the field last focused. */
  protected insert(v: string): void {
    const token = this.token(v);
    const useSubject = this.focus === 'subject' && this.channel !== 'sms';
    const el = (useSubject ? this.subjectEl() : this.bodyEl())?.nativeElement;
    const target = useSubject ? this.subject : this.body;
    const text = target();
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    target.set(text.slice(0, start) + token + text.slice(end));
    this.serverError.set(null);
    queueMicrotask(() => {
      el?.focus();
      el?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  protected async submit(): Promise<void> {
    this.tried.set(true);
    this.serverError.set(null);
    if (this.problems().length) return;
    this.saving.set(true);
    try {
      await this.data.save(this.input());
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.serverError.set(
        problemMessage(p, { codes: COMMS_ERRORS, fallback: 'Something went wrong.' }),
      );
    } finally {
      this.saving.set(false);
    }
  }
}
