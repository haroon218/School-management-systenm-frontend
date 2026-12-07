import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { FileUploadService } from '../../../core/files/file-upload.service';
import { toProblem } from '../../../core/http/api.models';
import {
  todayIso,
  UiButton,
  UiCheckbox,
  UiDatePicker,
  UiDrawerShell,
  UiFileUpload,
  UiFormField,
  UiIcon,
  UiInput,
  UiSelect,
  UiSwitch,
  type UploadItem,
} from '../../../shared/ui';
import { CommsApi } from '../data-access/comms.api';
import {
  type Attachment,
  type Audience,
  type AudienceCount,
  audienceEmpty,
  COMMS_ERRORS,
  emptyAudience,
  formatBytes,
  type Lookups,
  type LookupSection,
  type Notice,
  type NoticeInput,
  noticeErrors,
  TITLE_MAX,
} from '../data-access/comms.models';
import { problemMessage } from '../../../core/http/problem';

export interface NoticeDrawerData {
  notice: Notice | null;
  lookups: Lookups;
  branches: { id: string; name: string }[];
  branchId: string | null;
  /** Saves (and, when `publish`, publishes or schedules) the notice. */
  save: (input: NoticeInput, publish: boolean) => Promise<Notice>;
}

interface ClassGroup {
  id: string;
  name: string;
  sections: LookupSection[];
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Local date + "HH:MM" → ISO instant. */
export function toInstant(date: string, time: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const [h, min] = (time || '00:00').split(':').map(Number);
  return new Date(y, m - 1, d, h, min).toISOString();
}

/** ISO instant → local [date, "HH:MM"]. */
export function fromInstant(iso: string): [string, string] {
  const d = new Date(iso);
  return [
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  ];
}

/** Compose or edit a notice: message, audience, channels, attachments, schedule. */
@Component({
  selector: 'app-notice-drawer',
  imports: [
    FormsModule,
    UiButton,
    UiCheckbox,
    UiDatePicker,
    UiDrawerShell,
    UiFileUpload,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
    UiSwitch,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.notice ? 'Edit notice' : 'New notice'"
      description="Everyone in the audience sees it in the app; email and SMS go out too if you choose them."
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
      <form class="flex flex-col gap-5" novalidate (submit)="$event.preventDefault()">
        <ui-form-field label="Title" for="nt-title" required>
          <input
            uiInput
            id="nt-title"
            name="title"
            [maxlength]="titleMax"
            placeholder="e.g. Sports day on Friday"
            [ngModel]="title()"
            (ngModelChange)="title.set($event)"
          />
        </ui-form-field>
        <ui-form-field
          label="Message"
          for="nt-body"
          required
          hint="Plain text. Line breaks are kept."
        >
          <textarea
            uiInput
            id="nt-body"
            name="body"
            rows="7"
            class="min-h-36"
            [ngModel]="body()"
            (ngModelChange)="body.set($event)"
          ></textarea>
        </ui-form-field>

        @if (data.branches.length > 1) {
          <ui-form-field label="Branch" for="nt-branch">
            <select
              uiSelect
              id="nt-branch"
              name="branch"
              [ngModel]="branchId() ?? ''"
              (ngModelChange)="setBranch($event)"
            >
              <option value="">All branches</option>
              @for (b of data.branches; track b.id) {
                <option [value]="b.id">{{ b.name }}</option>
              }
            </select>
          </ui-form-field>
        }

        <fieldset class="flex flex-col gap-3">
          <legend class="mb-1 text-sm font-medium text-fg">Audience</legend>
          <div class="rounded-md border border-border p-3">
            <ui-switch
              [checked]="audience().all_staff"
              (checkedChange)="patch({ all_staff: $event })"
              description="Everyone with a staff account"
              >All staff</ui-switch
            >
            @if (!audience().all_staff && lookups().roles.length) {
              <div class="mt-3 flex flex-wrap gap-x-4 gap-y-2 border-t border-border pt-3">
                @for (r of lookups().roles; track r.id) {
                  <label class="flex items-center gap-2 text-sm text-fg">
                    <input
                      type="checkbox"
                      uiCheckbox
                      [checked]="audience().role_ids.includes(r.id)"
                      (change)="toggle('role_ids', r.id)"
                    />
                    {{ r.name }}
                  </label>
                }
              </div>
            }
          </div>
          <div class="rounded-md border border-border p-3">
            <ui-switch
              [checked]="audience().all_guardians"
              (checkedChange)="patch({ all_guardians: $event })"
              description="Guardians of every enrolled student"
              >All parents</ui-switch
            >
            @if (!audience().all_guardians) {
              <div class="mt-3 flex flex-col gap-2.5 border-t border-border pt-3">
                @for (c of classes(); track c.id) {
                  @let whole = audience().class_ids.includes(c.id);
                  <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <label class="flex w-36 items-center gap-2 text-sm text-fg">
                      <input
                        type="checkbox"
                        uiCheckbox
                        [checked]="whole"
                        (change)="toggleClass(c)"
                      />
                      <span class="truncate">{{ c.name }}</span>
                    </label>
                    @if (c.sections.length > 1 && !whole) {
                      <span class="flex flex-wrap gap-1.5">
                        @for (s of c.sections; track s.id) {
                          @let on = audience().section_ids.includes(s.id);
                          <button
                            type="button"
                            class="rounded-full border px-2.5 py-0.5 text-xs transition-colors"
                            [class]="
                              on
                                ? 'border-primary-600 bg-primary-50 text-primary-700'
                                : 'border-border text-fg-muted hover:text-fg'
                            "
                            [attr.aria-pressed]="on"
                            [attr.aria-label]="c.name + ' section ' + s.name"
                            (click)="toggle('section_ids', s.id)"
                          >
                            {{ s.name }}
                          </button>
                        }
                      </span>
                    }
                  </div>
                } @empty {
                  <p class="text-sm text-fg-muted">No classes in the active year.</p>
                }
              </div>
            }
          </div>
          <p class="flex items-center gap-2 text-sm" aria-live="polite">
            <ui-icon name="users" [size]="16" class="text-fg-subtle" />
            @if (audienceEmpty(audience())) {
              <span class="text-fg-muted">Choose who the notice is for.</span>
            } @else if (!count()) {
              <span class="text-fg-muted">Counting…</span>
            } @else {
              <span class="text-fg">
                Reaches <strong>{{ count()!.people }}</strong>
                {{ count()!.people === 1 ? 'person' : 'people' }}
                <span class="text-fg-muted">
                  · {{ count()!.in_app }} in the app · {{ count()!.email }} by email
                  @if (lookups().sms_enabled) {
                    · {{ count()!.sms }} by SMS
                  }
                </span>
              </span>
            }
          </p>
        </fieldset>

        <fieldset>
          <legend class="mb-2 text-sm font-medium text-fg">Also send by</legend>
          <div class="flex flex-wrap gap-x-5 gap-y-2">
            <label class="flex items-center gap-2 text-sm text-fg">
              <input
                type="checkbox"
                uiCheckbox
                [checked]="channels().includes('email')"
                (change)="toggleChannel('email')"
              />
              Email
            </label>
            <label
              class="flex items-center gap-2 text-sm"
              [class]="lookups().sms_enabled ? 'text-fg' : 'text-fg-subtle'"
            >
              <input
                type="checkbox"
                uiCheckbox
                [disabled]="!lookups().sms_enabled"
                [checked]="channels().includes('sms')"
                (change)="toggleChannel('sms')"
              />
              SMS
            </label>
          </div>
          <p class="mt-1.5 text-xs text-fg-muted">
            @if (!lookups().sms_enabled) {
              SMS isn't set up for this school.
            } @else if (channels().includes('sms')) {
              SMS sends the title and the start of the message; it uses SMS credits.
            } @else {
              Everyone with a portal account always gets it in the app.
            }
          </p>
        </fieldset>

        <ui-switch
          [checked]="requiresAck()"
          (checkedChange)="requiresAck.set($event)"
          description="Recipients confirm they've read it; you see who hasn't."
          >Ask for acknowledgement</ui-switch
        >

        <div>
          <p class="mb-2 text-sm font-medium text-fg">Attachments</p>
          @if (attachments().length) {
            <ul class="mb-2 divide-y divide-border rounded-md border border-border">
              @for (a of attachments(); track a.id) {
                <li class="flex items-center gap-2 px-3 py-2 text-sm">
                  <ui-icon name="paperclip" [size]="15" class="text-fg-subtle" />
                  <span class="min-w-0 flex-1 truncate text-fg">{{ a.file_name }}</span>
                  <span class="text-xs text-fg-muted">{{ size(a.size_bytes) }}</span>
                  <button
                    uiButton
                    variant="ghost"
                    size="icon"
                    icon="x"
                    type="button"
                    [attr.aria-label]="'Remove ' + a.file_name"
                    (click)="removeAttachment(a.id)"
                  ></button>
                </li>
              }
            </ul>
          }
          @if (attachments().length < 10) {
            <ui-file-upload
              accept=".pdf,image/png,image/jpeg,image/webp"
              multiple
              hint="PDF or images, up to 10 MB each"
              [items]="uploads()"
              (selected)="upload($event)"
              (remove)="dropUpload($event)"
            />
          }
        </div>

        <fieldset class="flex flex-col gap-3">
          <legend class="mb-1 text-sm font-medium text-fg">When</legend>
          <ui-switch
            [checked]="scheduled()"
            (checkedChange)="scheduled.set($event)"
            description="Off: it goes out as soon as you publish."
            >Schedule for later</ui-switch
          >
          @if (scheduled()) {
            <div class="flex flex-wrap gap-3">
              <ui-form-field label="Date" for="nt-pub-date">
                <ui-date-picker
                  id="nt-pub-date"
                  class="w-40"
                  name="pubDate"
                  [min]="today"
                  [ngModel]="pubDate()"
                  (ngModelChange)="pubDate.set($event)"
                />
              </ui-form-field>
              <ui-form-field label="Time" for="nt-pub-time">
                <input
                  uiInput
                  type="time"
                  id="nt-pub-time"
                  name="pubTime"
                  class="w-32"
                  [ngModel]="pubTime()"
                  (ngModelChange)="pubTime.set($event)"
                />
              </ui-form-field>
            </div>
          }
          <ui-form-field
            label="Remove from feeds after"
            for="nt-exp"
            hint="Optional. It stays in the notice list and receipts."
          >
            <ui-date-picker
              id="nt-exp"
              class="w-40"
              name="expires"
              [min]="today"
              [ngModel]="expires()"
              (ngModelChange)="expires.set($event)"
            />
          </ui-form-field>
        </fieldset>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button
          uiButton
          variant="outline"
          type="button"
          [loading]="saving() === 'draft'"
          [disabled]="!!saving() || uploading()"
          (click)="submit(false)"
        >
          Save draft
        </button>
        <button
          uiButton
          type="button"
          [icon]="scheduled() ? 'clock' : 'send'"
          [loading]="saving() === 'publish'"
          [disabled]="!!saving() || uploading()"
          (click)="submit(true)"
        >
          {{ scheduled() ? 'Schedule' : 'Publish' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class NoticeDrawer {
  protected readonly data = inject<NoticeDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Notice>>(DialogRef);
  private readonly api = inject(CommsApi);
  private readonly files = inject(FileUploadService);
  private readonly auth = inject(AuthService);
  private readonly n = this.data.notice;
  protected readonly titleMax = TITLE_MAX;
  protected readonly today = todayIso();
  protected readonly audienceEmpty = audienceEmpty;
  protected readonly size = formatBytes;

  protected readonly title = signal(this.n?.title ?? '');
  protected readonly body = signal(this.n?.body ?? '');
  protected readonly branchId = signal<string | null>(
    this.n ? this.n.branch_id : this.data.branchId,
  );
  protected readonly lookups = signal<Lookups>(this.data.lookups);
  protected readonly audience = signal<Audience>(
    this.n ? structuredClone(this.n.audience) : emptyAudience(),
  );
  protected readonly channels = signal<('email' | 'sms')[]>(
    (this.n?.channels ?? []) as ('email' | 'sms')[],
  );
  protected readonly requiresAck = signal(this.n?.requires_ack ?? false);
  protected readonly attachments = signal<Attachment[]>(this.n?.attachments ?? []);
  protected readonly uploads = signal<UploadItem[]>([]);
  protected readonly uploading = computed(() =>
    this.uploads().some((u) => u.status === 'uploading'),
  );
  private readonly pub = this.n?.publish_at ? fromInstant(this.n.publish_at) : null;
  protected readonly scheduled = signal(!!this.pub);
  protected readonly pubDate = signal<string | null>(this.pub?.[0] ?? this.today);
  protected readonly pubTime = signal(this.pub?.[1] ?? '08:00');
  protected readonly expires = signal<string | null>(
    this.n?.expires_at ? fromInstant(this.n.expires_at)[0] : null,
  );
  protected readonly count = signal<AudienceCount | null>(null);
  protected readonly saving = signal<'draft' | 'publish' | null>(null);
  protected readonly tried = signal(false);
  private readonly serverError = signal<string | null>(null);

  protected readonly classes = computed<ClassGroup[]>(() => {
    const out: ClassGroup[] = [];
    for (const s of this.lookups().sections) {
      let g = out.find((c) => c.id === s.class_id);
      if (!g) out.push((g = { id: s.class_id, name: s.class_name, sections: [] }));
      g.sections.push(s);
    }
    return out;
  });

  protected readonly input = computed<NoticeInput>(() => ({
    branch_id: this.branchId(),
    title: this.title().trim(),
    body: this.body().trim(),
    audience: this.audience(),
    channels: this.channels(),
    attachments: this.attachments().map((a) => a.id),
    requires_ack: this.requiresAck(),
    publish_at:
      this.scheduled() && this.pubDate() ? toInstant(this.pubDate()!, this.pubTime()) : null,
    // "Remove after" a date = the end of that day.
    expires_at: this.expires() ? toInstant(this.expires()!, '23:59') : null,
  }));

  protected readonly problems = computed(() => {
    const out = noticeErrors(this.input());
    if (this.scheduled() && !this.pubDate()) out.push('Pick when to publish it.');
    else if (this.scheduled() && new Date(this.input().publish_at!) <= new Date())
      out.push('The scheduled time has passed; pick a later time or turn scheduling off.');
    if (this.serverError()) out.push(this.serverError()!);
    return out;
  });

  constructor() {
    // Debounced reach preview whenever the audience or branch changes.
    let timer: ReturnType<typeof setTimeout> | undefined;
    let seq = 0;
    effect(() => {
      const a = this.audience();
      const b = this.branchId();
      untracked(() => {
        clearTimeout(timer);
        this.count.set(null);
        if (audienceEmpty(a)) return;
        const mine = ++seq;
        timer = setTimeout(async () => {
          try {
            const c = await firstValueFrom(this.api.countAudience(b, a));
            if (mine === seq) this.count.set(c);
          } catch {
            if (mine === seq) this.count.set(null);
          }
        }, 350);
      });
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(timer));
  }

  protected patch(p: Partial<Audience>): void {
    this.serverError.set(null);
    this.audience.update((a) => ({ ...a, ...p }));
  }

  protected toggle(key: 'role_ids' | 'section_ids' | 'class_ids', id: string): void {
    const list = this.audience()[key];
    this.patch({ [key]: list.includes(id) ? list.filter((x) => x !== id) : [...list, id] });
  }

  /** Ticking a whole class replaces its individual sections. */
  protected toggleClass(c: ClassGroup): void {
    const a = this.audience();
    const on = !a.class_ids.includes(c.id);
    const secIds = new Set(c.sections.map((s) => s.id));
    this.patch({
      class_ids: on ? [...a.class_ids, c.id] : a.class_ids.filter((x) => x !== c.id),
      section_ids: a.section_ids.filter((s) => !secIds.has(s)),
    });
  }

  protected toggleChannel(ch: 'email' | 'sms'): void {
    this.channels.update((cs) => (cs.includes(ch) ? cs.filter((c) => c !== ch) : [...cs, ch]));
  }

  protected async setBranch(id: string): Promise<void> {
    const b = id || null;
    this.branchId.set(b);
    try {
      this.lookups.set(await firstValueFrom(this.api.lookups(b)));
      const valid = new Set(this.lookups().sections.map((s) => s.id));
      const classes = new Set(this.lookups().sections.map((s) => s.class_id));
      this.audience.update((a) => ({
        ...a,
        section_ids: a.section_ids.filter((s) => valid.has(s)),
        class_ids: a.class_ids.filter((c) => classes.has(c)),
      }));
    } catch (e) {
      this.serverError.set(toProblem(e).detail ?? "Couldn't load classes for that branch.");
    }
  }

  protected upload(files: File[]): void {
    for (const file of files.slice(0, 10 - this.attachments().length)) {
      const item: UploadItem = {
        name: file.name,
        size: file.size,
        status: 'uploading',
        progress: 0,
      };
      this.uploads.update((u) => [...u, item]);
      const set = (next: UploadItem | null) =>
        this.uploads.update((u) =>
          next
            ? u.map((x) => (x.name === file.name ? next : x))
            : u.filter((x) => x.name !== file.name),
        );
      if (this.auth.isDemo()) {
        set(null);
        this.attachments.update((a) => [
          ...a,
          {
            id: `f-demo-${Date.now()}`,
            file_name: file.name,
            mime: file.type,
            size_bytes: file.size,
          },
        ]);
        continue;
      }
      this.files.upload(file, 'announcement').subscribe({
        next: (ev) => {
          if (ev.kind === 'progress') set({ ...item, progress: ev.percent });
          else {
            set(null);
            this.attachments.update((a) => [
              ...a,
              {
                id: ev.file.id,
                file_name: ev.file.file_name,
                mime: ev.file.mime,
                size_bytes: ev.file.size_bytes,
              },
            ]);
          }
        },
        error: (e) =>
          set({
            ...item,
            status: 'error',
            error: COMMS_ERRORS[toProblem(e).code] ?? toProblem(e).detail ?? 'Upload failed',
          }),
      });
    }
  }

  protected dropUpload(i: number): void {
    this.uploads.update((u) => u.filter((_, k) => k !== i));
  }

  protected removeAttachment(id: string): void {
    this.attachments.update((a) => a.filter((x) => x.id !== id));
  }

  protected async submit(publish: boolean): Promise<void> {
    this.tried.set(true);
    this.serverError.set(null);
    if (this.problems().length) return;
    this.saving.set(publish ? 'publish' : 'draft');
    try {
      this.ref.close(await this.data.save(this.input(), publish));
    } catch (e) {
      const p = toProblem(e);
      this.serverError.set(
        problemMessage(p, { codes: COMMS_ERRORS, fallback: 'Something went wrong.' }),
      );
    } finally {
      this.saving.set(null);
    }
  }
}
