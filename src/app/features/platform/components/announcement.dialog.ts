import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { UiButton, UiDialogShell, UiFormField, UiIcon, UiInput } from '../../../shared/ui';
import {
  AUDIENCE_META,
  TONE_META,
  draftError,
  fromLocalInput,
  toLocalInput,
  type Announcement,
  type AnnouncementAudience,
  type AnnouncementTone,
} from '../data-access/announcements.models';
import { PlatformApi, errorText } from '../data-access/platform.api';

export interface AnnouncementDialogData {
  /** Edit this one; omit to compose a new announcement. */
  announcement?: Announcement;
}

const TONES: AnnouncementTone[] = ['info', 'warning', 'critical'];
const AUDIENCES: AnnouncementAudience[] = ['staff', 'admins'];

/** Compose or edit a platform announcement, with a live preview. Closes with the saved one. */
@Component({
  selector: 'app-announcement-dialog',
  imports: [UiButton, UiDialogShell, UiFormField, UiIcon, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: '--dialog-w: 40rem' },
  template: `
    <ui-dialog-shell
      [title]="editing ? 'Edit announcement' : 'New announcement'"
      description="Shown above every page for school staff, at every school."
    >
      <div class="flex flex-col gap-4">
        <ui-form-field label="Title" for="ann-title" required [hint]="title().length + ' / 120'">
          <input
            id="ann-title"
            uiInput
            maxlength="120"
            placeholder="e.g. Scheduled maintenance on Sunday night"
            [value]="title()"
            (input)="title.set($any($event.target).value)"
          />
        </ui-form-field>
        <ui-form-field label="Message" for="ann-body" required [hint]="body().length + ' / 2000'">
          <textarea
            id="ann-body"
            uiInput
            rows="3"
            maxlength="2000"
            placeholder="What's happening, when, and what schools should do."
            [value]="body()"
            (input)="body.set($any($event.target).value)"
          ></textarea>
        </ui-form-field>

        <fieldset>
          <legend class="mb-2 text-sm font-medium text-fg">Tone</legend>
          <div class="grid gap-2 sm:grid-cols-3" role="radiogroup">
            @for (t of tones; track t) {
              <label
                class="flex cursor-pointer flex-col gap-1 rounded-lg border px-3 py-2.5 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-primary-500/30"
                [class]="tone() === t ? toneBorder[t] : 'border-border hover:bg-surface-2'"
              >
                <input
                  type="radio"
                  name="tone"
                  class="sr-only"
                  [checked]="tone() === t"
                  (change)="tone.set(t)"
                />
                <span class="flex items-center gap-2 text-sm font-medium text-fg">
                  <ui-icon [name]="toneMeta[t].icon" [size]="15" [class]="toneText[t]" />
                  {{ toneMeta[t].label }}
                </span>
                <span class="text-xs text-fg-muted">{{ toneMeta[t].hint }}</span>
              </label>
            }
          </div>
        </fieldset>

        <fieldset>
          <legend class="mb-2 text-sm font-medium text-fg">Who sees it</legend>
          <div class="grid gap-2 sm:grid-cols-2" role="radiogroup">
            @for (a of audiences; track a) {
              <label
                class="flex cursor-pointer flex-col gap-0.5 rounded-lg border px-3 py-2.5 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-primary-500/30"
                [class]="
                  audience() === a
                    ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/30'
                    : 'border-border hover:bg-surface-2'
                "
              >
                <input
                  type="radio"
                  name="audience"
                  class="sr-only"
                  [checked]="audience() === a"
                  (change)="audience.set(a)"
                />
                <span class="text-sm font-medium text-fg">{{ audienceMeta[a].label }}</span>
                <span class="text-xs text-fg-muted">{{ audienceMeta[a].hint }}</span>
              </label>
            }
          </div>
        </fieldset>

        <div class="grid gap-4 sm:grid-cols-2">
          <ui-form-field label="Starts" for="ann-start" hint="Leave empty to start now.">
            <input
              id="ann-start"
              uiInput
              type="datetime-local"
              [value]="start()"
              (input)="start.set($any($event.target).value)"
            />
          </ui-form-field>
          <ui-form-field label="Ends" for="ann-end" hint="Optional. Leave empty to keep it up.">
            <input
              id="ann-end"
              uiInput
              type="datetime-local"
              [value]="end()"
              (input)="end.set($any($event.target).value)"
            />
          </ui-form-field>
        </div>

        <div>
          <p class="mb-2 text-xs font-medium tracking-wide text-fg-subtle uppercase">Preview</p>
          <div
            class="flex items-start gap-3 rounded-lg border px-4 py-3 text-sm"
            [class]="banner[tone()]"
            data-testid="ann-preview"
          >
            <ui-icon [name]="toneMeta[tone()].icon" [size]="18" class="mt-0.5 shrink-0" />
            <p class="min-w-0 flex-1">
              <span class="font-semibold">{{ title().trim() || 'Your title' }}</span>
              <span class="opacity-90"> · {{ body().trim() || 'Your message appears here.' }}</span>
            </p>
            @if (tone() !== 'critical') {
              <ui-icon name="x" [size]="16" class="mt-0.5 shrink-0 opacity-60" />
            }
          </div>
        </div>
      </div>

      @if (error()) {
        <p class="mt-3 flex items-center gap-2 text-sm text-danger" role="alert">
          <ui-icon name="circle-alert" [size]="16" /> {{ error() }}
        </p>
      }

      <div dialog-footer>
        <button uiButton variant="ghost" (click)="ref.close()">Cancel</button>
        <button uiButton [disabled]="!!problem()" [loading]="saving()" (click)="save()">
          {{ editing ? 'Save changes' : start() ? 'Schedule' : 'Post now' }}
        </button>
      </div>
    </ui-dialog-shell>
  `,
})
export class AnnouncementDialog {
  protected readonly data = inject<AnnouncementDialogData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Announcement>>(DialogRef);
  private readonly api = inject(PlatformApi);
  protected readonly tones = TONES;
  protected readonly audiences = AUDIENCES;
  protected readonly toneMeta = TONE_META;
  protected readonly audienceMeta = AUDIENCE_META;
  protected readonly toneBorder: Record<AnnouncementTone, string> = {
    info: 'border-info bg-info-soft',
    warning: 'border-warning bg-warning-soft',
    critical: 'border-danger bg-danger-soft',
  };
  protected readonly toneText: Record<AnnouncementTone, string> = {
    info: 'text-info',
    warning: 'text-warning',
    critical: 'text-danger',
  };
  protected readonly banner: Record<AnnouncementTone, string> = {
    info: 'border-info/30 bg-info-soft text-info',
    warning: 'border-warning/30 bg-warning-soft text-warning',
    critical: 'border-danger/30 bg-danger-soft text-danger',
  };

  private readonly a = this.data.announcement;
  protected readonly editing = !!this.a;
  protected readonly title = signal(this.a?.title ?? '');
  protected readonly body = signal(this.a?.body ?? '');
  protected readonly tone = signal<AnnouncementTone>(this.a?.tone ?? 'info');
  protected readonly audience = signal<AnnouncementAudience>(this.a?.audience ?? 'staff');
  protected readonly start = signal(this.a ? toLocalInput(this.a.starts_at) : '');
  protected readonly end = signal(this.a ? toLocalInput(this.a.ends_at) : '');
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  private readonly draft = computed(() => ({
    title: this.title(),
    body: this.body(),
    tone: this.tone(),
    audience: this.audience(),
    starts_at: fromLocalInput(this.start()),
    ends_at: fromLocalInput(this.end()),
  }));
  protected readonly problem = computed(() => draftError(this.draft()));

  protected async save(): Promise<void> {
    if (this.problem()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      this.ref.close(await this.api.saveAnnouncement(this.a?.id ?? null, this.draft()));
    } catch (e) {
      this.error.set(errorText(e, 'Could not save the announcement'));
    } finally {
      this.saving.set(false);
    }
  }
}
