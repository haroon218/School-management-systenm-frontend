import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import {
  DOCUMENT_ACCEPT,
  DOCUMENT_MAX_BYTES,
  DOCUMENT_TYPE_LABEL,
  DOCUMENT_TYPES,
  type DocumentType,
} from '../../../core/files/document-types';
import { toProblem } from '../../../core/http/api.models';
import {
  type RejectedFile,
  type Step,
  type UploadItem,
  UiButton,
  UiCard,
  UiDatePicker,
  UiEmptyState,
  UiFileUpload,
  UiFormField,
  UiIcon,
  UiInput,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
  UiStepper,
  formatDate,
  todayIso,
} from '../../../shared/ui';
import { fromMinor } from '../../../shared/utils/money';
import { AnswerFields, type Answers, compactAnswers } from '../components/answer-fields';
import { AdmProblems } from '../components/problems';
import { AdmissionsApi } from '../data-access/admissions.api';
import {
  ADM_ERRORS,
  answerErrors,
  type ApplicationInput,
  applicationErrors,
  type PublicForm,
  type PublicReceipt,
  type Relationship,
  RELATIONSHIP_LABEL,
} from '../data-access/admissions.models';
import { problemMessage } from '../../../core/http/problem';

/** `/apply/:school/:branch` — the public, mobile-first online application form (no sign-in). */
@Component({
  selector: 'app-apply-page',
  imports: [
    FormsModule,
    AdmProblems,
    AnswerFields,
    UiButton,
    UiCard,
    UiDatePicker,
    UiEmptyState,
    UiFileUpload,
    UiFormField,
    UiIcon,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
    UiStepper,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-h-dvh bg-bg px-4 py-8 sm:py-12' },
  template: `
    <main class="mx-auto w-full max-w-2xl">
      @if (error(); as err) {
        <ui-page-header title="Apply for admission" />
        <ui-card>
          <ui-empty-state icon="circle-alert" title="This form isn't available" [description]="err">
            <button uiButton variant="outline" (click)="load()">Try again</button>
          </ui-empty-state>
        </ui-card>
      } @else if (form(); as f) {
        <ui-page-header
          [title]="f.school.name"
          [description]="'Admissions ' + (f.academic_year?.name ?? '') + ' · ' + f.branch.name"
        />
        @if (receipt(); as r) {
          <ui-card>
            <div class="py-6 text-center">
              <span
                class="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-success-soft text-success"
              >
                <ui-icon name="circle-check" [size]="24" />
              </span>
              <h2 class="text-lg font-semibold text-fg">Application received</h2>
              <p class="mt-1 text-sm text-fg-muted">Your application number is</p>
              <p class="mt-1 font-mono text-2xl font-semibold text-fg">{{ r.application_no }}</p>
              <p class="mx-auto mt-4 max-w-md text-sm text-fg-muted">
                Keep this number. The school will contact you on {{ m().guardian_phone }} to arrange
                the next step.
                @if (r.application_fee_minor) {
                  Please pay the application fee of {{ r.currency }}
                  {{ money(r.application_fee_minor) }} at the school office.
                }
              </p>
              <button uiButton variant="outline" class="mt-6" (click)="again()">
                Apply for another child
              </button>
            </div>
          </ui-card>
        } @else if (!f.open) {
          <ui-card>
            <ui-empty-state
              icon="calendar"
              title="Admissions are closed"
              description="Online applications aren't open right now. Please contact the school office."
            />
          </ui-card>
        } @else {
          @if (f.intro && step() === 0) {
            <p class="mb-4 text-sm whitespace-pre-line text-fg-muted">{{ f.intro }}</p>
          }
          <ui-card>
            <ui-stepper
              class="mb-6"
              [steps]="steps()"
              [(active)]="step"
              navigable
              label="Application steps"
            />
            <app-adm-problems [items]="tried() ? stepProblems() : []" />
            <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); next()">
              @switch (step()) {
                @case (0) {
                  <div class="grid gap-4 sm:grid-cols-2">
                    <ui-form-field
                      label="Class applying for"
                      for="pa-class"
                      required
                      class="sm:col-span-2"
                    >
                      <select
                        uiSelect
                        id="pa-class"
                        name="class_id"
                        [ngModel]="m().class_id"
                        (ngModelChange)="set('class_id', $event)"
                      >
                        <option value="" disabled>Select…</option>
                        @for (c of f.classes; track c.id) {
                          <option [value]="c.id">{{ c.name }}</option>
                        }
                      </select>
                    </ui-form-field>
                    <ui-form-field label="Child's first name" for="pa-first" required>
                      <input
                        uiInput
                        id="pa-first"
                        name="first_name"
                        autocomplete="off"
                        maxlength="80"
                        [ngModel]="m().first_name"
                        (ngModelChange)="set('first_name', $event)"
                      />
                    </ui-form-field>
                    <ui-form-field label="Last name" for="pa-last">
                      <input
                        uiInput
                        id="pa-last"
                        name="last_name"
                        autocomplete="off"
                        maxlength="80"
                        [ngModel]="m().last_name"
                        (ngModelChange)="set('last_name', $event)"
                      />
                    </ui-form-field>
                    <ui-form-field label="Date of birth" for="pa-dob" required>
                      <ui-date-picker
                        id="pa-dob"
                        name="dob"
                        [max]="today"
                        [ngModel]="m().dob || null"
                        (ngModelChange)="set('dob', $event ?? '')"
                      />
                    </ui-form-field>
                    <ui-form-field label="Gender" for="pa-gender" required>
                      <select
                        uiSelect
                        id="pa-gender"
                        name="gender"
                        [ngModel]="m().gender"
                        (ngModelChange)="set('gender', $event)"
                      >
                        <option value="" disabled>Select…</option>
                        <option value="male">Male</option>
                        <option value="female">Female</option>
                        <option value="other">Other</option>
                      </select>
                    </ui-form-field>
                    <ui-form-field label="Previous school" for="pa-prev" class="sm:col-span-2">
                      <input
                        uiInput
                        id="pa-prev"
                        name="previous_school"
                        maxlength="160"
                        [ngModel]="m().previous_school ?? ''"
                        (ngModelChange)="set('previous_school', $event)"
                      />
                    </ui-form-field>
                  </div>
                }
                @case (1) {
                  <div class="grid gap-4 sm:grid-cols-2">
                    <ui-form-field label="Parent or guardian's name" for="pa-gname" required>
                      <input
                        uiInput
                        id="pa-gname"
                        name="guardian_name"
                        autocomplete="name"
                        maxlength="120"
                        [ngModel]="m().guardian_name"
                        (ngModelChange)="set('guardian_name', $event)"
                      />
                    </ui-form-field>
                    <ui-form-field label="Relationship" for="pa-rel">
                      <select
                        uiSelect
                        id="pa-rel"
                        name="guardian_relationship"
                        [ngModel]="m().guardian_relationship"
                        (ngModelChange)="set('guardian_relationship', $event)"
                      >
                        @for (r of relationships; track r) {
                          <option [value]="r">{{ relLabel[r] }}</option>
                        }
                      </select>
                    </ui-form-field>
                    <ui-form-field label="Mobile number" for="pa-phone" required>
                      <input
                        uiInput
                        id="pa-phone"
                        name="guardian_phone"
                        type="tel"
                        autocomplete="tel"
                        maxlength="30"
                        [ngModel]="m().guardian_phone"
                        (ngModelChange)="set('guardian_phone', $event)"
                      />
                    </ui-form-field>
                    <ui-form-field label="Email" for="pa-email">
                      <input
                        uiInput
                        id="pa-email"
                        name="guardian_email"
                        type="email"
                        autocomplete="email"
                        maxlength="254"
                        [ngModel]="m().guardian_email ?? ''"
                        (ngModelChange)="set('guardian_email', $event)"
                      />
                    </ui-form-field>
                    <ui-form-field label="Home address" for="pa-address" class="sm:col-span-2">
                      <input
                        uiInput
                        id="pa-address"
                        name="address"
                        autocomplete="street-address"
                        maxlength="500"
                        [ngModel]="m().address ?? ''"
                        (ngModelChange)="set('address', $event)"
                      />
                    </ui-form-field>
                  </div>
                }
                @case (2) {
                  @if (f.fields.length) {
                    <app-answer-fields
                      prefix="pa-q-"
                      [fields]="f.fields"
                      [answers]="answers()"
                      (answersChange)="answers.set($event)"
                    />
                  }
                  <fieldset class="flex flex-col gap-3">
                    <legend class="mb-1 text-sm font-medium text-fg">
                      Documents <span class="font-normal text-fg-muted">(optional)</span>
                    </legend>
                    <p class="text-xs text-fg-muted">
                      Birth certificate or B-form, last report card, photo. You can also bring them
                      to the school.
                    </p>
                    <ui-file-upload
                      [accept]="docAccept"
                      [maxBytes]="docMax"
                      multiple
                      hint="PDF or photo (JPG, PNG, WebP), up to 10 MB each"
                      [disabled]="sending() || docs().length >= 20"
                      [items]="uploadItems()"
                      (selected)="addFiles($event)"
                      (rejected)="rejectFiles($event)"
                      (remove)="removeDoc($event)"
                    />
                    @for (d of docs(); track d.key; let i = $index) {
                      @if (d.status === 'done') {
                        <ui-form-field [label]="'What is ' + d.name + '?'" [for]="'pa-doc-' + i">
                          <select
                            uiSelect
                            [id]="'pa-doc-' + i"
                            [name]="'doc-' + i"
                            [ngModel]="d.type"
                            (ngModelChange)="setDocType(d.key, $event)"
                          >
                            @for (t of docTypes; track t) {
                              <option [value]="t">{{ docLabel[t] }}</option>
                            }
                          </select>
                        </ui-form-field>
                      }
                    }
                  </fieldset>
                  <div class="rounded-md bg-surface-2 p-3 text-sm">
                    <p class="font-medium text-fg">{{ childName() }} · {{ className() }}</p>
                    <p class="text-fg-muted">
                      Born {{ m().dob ? fmt(m().dob) : '—' }} · {{ m().guardian_name }} ({{
                        m().guardian_phone
                      }})
                    </p>
                    @if (f.application_fee_minor) {
                      <p class="mt-2 text-fg-muted">
                        Application fee: {{ f.school.currency }}
                        {{ money(f.application_fee_minor) }}, paid at the school office.
                      </p>
                    }
                    @if (f.closes_on) {
                      <p class="mt-1 text-fg-muted">
                        Applications close on {{ fmt(f.closes_on) }}.
                      </p>
                    }
                  </div>
                }
              }
              <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
            </form>
            <div class="mt-6 flex justify-between gap-2 border-t border-border pt-4">
              @if (step() > 0) {
                <button uiButton variant="ghost" icon="arrow-left" (click)="step.set(step() - 1)">
                  Back
                </button>
              } @else {
                <span></span>
              }
              @if (step() < 2) {
                <button uiButton iconRight="arrow-right" (click)="next()">Continue</button>
              } @else {
                <button
                  uiButton
                  icon="send"
                  [loading]="sending()"
                  [disabled]="uploading()"
                  (click)="submit()"
                >
                  Submit application
                </button>
              }
            </div>
          </ui-card>
        }
      } @else {
        <ui-skeleton class="mb-6 h-10 w-2/3" />
        <ui-card><ui-skeleton class="h-80 w-full" /></ui-card>
      }
    </main>
  `,
})
export class ApplyPage {
  readonly school = input.required<string>();
  readonly branch = input.required<string>();
  private readonly api = inject(AdmissionsApi);
  protected readonly today = todayIso();
  protected readonly fmt = formatDate;
  protected readonly money = fromMinor;
  protected readonly relLabel = RELATIONSHIP_LABEL;
  protected readonly relationships = Object.keys(RELATIONSHIP_LABEL) as Relationship[];
  protected readonly form = signal<PublicForm | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly receipt = signal<PublicReceipt | null>(null);
  protected readonly step = signal(0);
  protected readonly tried = signal(false);
  protected readonly sending = signal(false);
  private readonly serverError = signal<string | null>(null);
  protected readonly m = signal<ApplicationInput>(this.blank());
  protected readonly answers = signal<Answers>({});
  /** Online-form documents (D046): uploaded as soon as they are picked, attached on submit. */
  protected readonly docs = signal<PendingDoc[]>([]);
  protected readonly docTypes = DOCUMENT_TYPES;
  protected readonly docLabel = DOCUMENT_TYPE_LABEL;
  protected readonly docAccept = DOCUMENT_ACCEPT;
  protected readonly docMax = DOCUMENT_MAX_BYTES;
  protected readonly uploading = computed(() => this.docs().some((d) => d.status === 'uploading'));
  protected readonly uploadItems = computed<UploadItem[]>(() =>
    this.docs().map((d) => ({
      name: d.name,
      size: d.size,
      status: d.status,
      progress: d.progress,
      error: d.error,
    })),
  );
  private docSeq = 0;

  protected readonly steps = computed<Step[]>(() => [
    { label: 'Child' },
    { label: 'Parent' },
    { label: this.form()?.fields.length ? 'Questions' : 'Review' },
  ]);
  protected readonly childName = computed(() =>
    [this.m().first_name, this.m().last_name].filter(Boolean).join(' '),
  );
  protected readonly className = computed(
    () => this.form()?.classes.find((c) => c.id === this.m().class_id)?.name ?? '',
  );

  /** Problems of the current step only (earlier ones were checked on Continue). */
  protected readonly stepProblems = computed(() => {
    const all = applicationErrors(this.m(), this.today);
    const child = [
      'Pick the class.',
      "Enter the child's first name.",
      'Enter the date of birth.',
      "The date of birth can't be in the future.",
      'Pick the gender.',
    ];
    const out =
      this.step() === 0
        ? all.filter((e) => child.includes(e))
        : this.step() === 1
          ? all.filter((e) => !child.includes(e))
          : [...all, ...answerErrors(this.form()?.fields ?? [], this.answers(), true)];
    return this.serverError() ? [...out, this.serverError()!] : out;
  });

  constructor() {
    effect(() => {
      this.school();
      this.branch();
      untracked(() => void this.load());
    });
  }

  private blank(): ApplicationInput {
    return {
      class_id: '',
      first_name: '',
      last_name: '',
      dob: '',
      gender: '',
      previous_school: null,
      guardian_name: '',
      guardian_relationship: 'father',
      guardian_phone: '',
      guardian_email: null,
      address: null,
    };
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.form.set(null);
    try {
      this.form.set(await firstValueFrom(this.api.publicForm(this.school(), this.branch())));
    } catch (e) {
      const p = toProblem(e);
      this.error.set(
        p.status === 404
          ? 'Check the link with the school.'
          : (p.detail ?? 'Something went wrong.'),
      );
    }
  }

  protected set<K extends keyof ApplicationInput>(k: K, v: ApplicationInput[K]): void {
    this.m.update((m) => ({ ...m, [k]: v }));
    this.serverError.set(null);
  }

  protected next(): void {
    if (this.step() === 2) {
      void this.submit();
      return;
    }
    this.tried.set(true);
    if (this.stepProblems().length) return;
    this.tried.set(false);
    this.step.update((s) => s + 1);
  }

  protected async submit(): Promise<void> {
    this.tried.set(true);
    this.serverError.set(null);
    if (this.stepProblems().length) return;
    this.sending.set(true);
    try {
      const m = this.m();
      this.receipt.set(
        await firstValueFrom(
          this.api.publicApply(this.school(), this.branch(), {
            ...m,
            previous_school: m.previous_school?.trim() || null,
            guardian_email: m.guardian_email?.trim() || null,
            address: m.address?.trim() || null,
            answers: compactAnswers(this.answers()),
            documents: this.docs()
              .filter((d) => d.status === 'done' && d.fileId)
              .map((d) => ({ type: d.type, file_id: d.fileId! })),
          }),
        ),
      );
      window.scrollTo?.({ top: 0 });
    } catch (e) {
      const p = toProblem(e);
      this.serverError.set(
        p.code === 'duplicate_application'
          ? (p.detail ?? 'Something went wrong.')
          : problemMessage(p, { codes: ADM_ERRORS, fallback: 'Something went wrong.' }),
      );
    } finally {
      this.sending.set(false);
    }
  }

  protected again(): void {
    const g = this.m();
    this.m.set({
      ...this.blank(),
      guardian_name: g.guardian_name,
      guardian_relationship: g.guardian_relationship,
      guardian_phone: g.guardian_phone,
      guardian_email: g.guardian_email,
      address: g.address,
    });
    this.answers.set({});
    this.docs.set([]);
    this.receipt.set(null);
    this.tried.set(false);
    this.step.set(0);
  }

  protected addFiles(files: File[]): void {
    for (const file of files.slice(0, 20 - this.docs().length)) {
      const key = ++this.docSeq;
      const type: DocumentType = this.docs().length === 0 ? 'birth_certificate' : 'other';
      this.docs.update((d) => [
        ...d,
        { key, name: file.name, size: file.size, status: 'uploading', progress: 0, type },
      ]);
      const patch = (p: Partial<PendingDoc>) =>
        this.docs.update((d) => d.map((x) => (x.key === key ? { ...x, ...p } : x)));
      this.api.publicUpload(this.school(), this.branch(), file).subscribe({
        next: (ev) =>
          'progress' in ev
            ? patch({ progress: ev.progress })
            : patch({ status: 'done', fileId: ev.fileId, progress: 100 }),
        error: (e) => {
          const p = toProblem(e);
          patch({
            status: 'error',
            error: problemMessage(p, { codes: ADM_ERRORS, fallback: 'Upload failed' }),
          });
        },
      });
    }
    this.serverError.set(null);
  }

  protected rejectFiles(r: RejectedFile[]): void {
    this.serverError.set(r.map((x) => `${x.file.name}: ${x.reason}`).join(' '));
  }

  protected removeDoc(i: number): void {
    this.docs.update((d) => d.filter((_, k) => k !== i));
  }

  protected setDocType(key: number, type: DocumentType): void {
    this.docs.update((d) => d.map((x) => (x.key === key ? { ...x, type } : x)));
  }
}

interface PendingDoc {
  key: number;
  name: string;
  size: number;
  status: 'uploading' | 'done' | 'error';
  progress?: number;
  error?: string;
  type: DocumentType;
  fileId?: string;
}
