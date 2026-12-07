import { DatePipe } from '@angular/common';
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
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import {
  DOCUMENT_TYPE_LABEL,
  fileSize,
  type DocumentType,
} from '../../../core/files/document-types';
import {
  DocumentUploadDrawer,
  type DocumentUploadData,
} from '../../../core/files/document-upload.drawer';
import { FileUploadService } from '../../../core/files/file-upload.service';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  DialogService,
  DrawerService,
  type Step,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiIcon,
  UiPageHeader,
  UiSkeleton,
  UiStepper,
  formatDate,
  todayIso,
} from '../../../shared/ui';
import { ActionDialog, type ActionDialogData, type ActionKind } from '../components/action.dialog';
import { DECIDE, MANAGE } from '../data-access/admissions.perms';
import { openApplication } from '../components/open';
import { AdmissionsApi } from '../data-access/admissions.api';
import {
  ADM_ERRORS,
  ageOn,
  type AppDocument,
  type Application,
  APPLICATION_STATUS,
  applicantName,
  type DecisionInput,
  type FormField,
  OPEN,
  RELATIONSHIP_LABEL,
  scoreText,
} from '../data-access/admissions.models';

/** `/admissions/applications/:id` — one application: details, answers, test, fee, decision and enrolment. */
@Component({
  selector: 'app-application-page',
  imports: [
    DatePipe,
    HasPermissionDirective,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiPageHeader,
    UiSkeleton,
    UiStepper,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (error(); as err) {
      <ui-page-header title="Application" [breadcrumbs]="crumbs()" />
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load the application"
          [description]="err"
        >
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (app(); as a) {
      <ui-page-header
        [title]="name()"
        [description]="a.application_no + ' · ' + a.class_name + ' · ' + a.year_name"
        [breadcrumbs]="crumbs()"
      >
        @if (isOpen()) {
          <button *hasPermission="manage" uiButton variant="outline" icon="pencil" (click)="edit()">
            Edit
          </button>
        }
        @if (a.status === 'accepted') {
          <button *hasPermission="decidePerm" uiButton icon="user-check" (click)="act('enrol')">
            Enrol
          </button>
        }
        @if (a.status === 'enrolled' && a.student_id) {
          <a
            uiButton
            variant="outline"
            icon="graduation-cap"
            [routerLink]="['/students', a.student_id]"
            >Student profile</a
          >
        }
      </ui-page-header>

      <ui-card class="mb-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <ui-stepper
            class="min-w-0 flex-1"
            [steps]="steps"
            [active]="stage()"
            label="Application progress"
          />
          <ui-badge [tone]="statusMeta[a.status].tone" dot>{{
            statusMeta[a.status].label
          }}</ui-badge>
        </div>
        @if (isOpen()) {
          <div
            class="mt-4 flex flex-wrap gap-2 border-t border-border pt-4"
            *hasPermission="decidePerm"
          >
            @for (d of decisions; track d.status) {
              @if (a.status !== d.status) {
                <button
                  uiButton
                  size="sm"
                  [variant]="d.variant"
                  [icon]="d.icon"
                  (click)="decide(d.status)"
                >
                  {{ d.label }}
                </button>
              }
            }
          </div>
        }
      </ui-card>

      <div class="grid gap-5 lg:grid-cols-[1fr_20rem]">
        <div class="flex flex-col gap-5">
          <ui-card>
            <h2 class="mb-3 text-sm font-semibold text-fg">Applicant</h2>
            <dl class="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
              <div>
                <dt class="text-xs text-fg-muted">Date of birth</dt>
                <dd class="text-fg">{{ fmt(a.dob) }} ({{ age() }} yrs)</dd>
              </div>
              <div>
                <dt class="text-xs text-fg-muted">Gender</dt>
                <dd class="text-fg capitalize">{{ a.gender }}</dd>
              </div>
              <div>
                <dt class="text-xs text-fg-muted">Previous school</dt>
                <dd class="text-fg">{{ a.previous_school || '—' }}</dd>
              </div>
              <div>
                <dt class="text-xs text-fg-muted">{{ rel[a.guardian_relationship] }}</dt>
                <dd class="text-fg">{{ a.guardian_name }}</dd>
              </div>
              <div>
                <dt class="text-xs text-fg-muted">Phone</dt>
                <dd class="text-fg">{{ a.guardian_phone }}</dd>
              </div>
              <div>
                <dt class="text-xs text-fg-muted">Email</dt>
                <dd class="text-fg break-all">{{ a.guardian_email || '—' }}</dd>
              </div>
              <div class="col-span-2 sm:col-span-3">
                <dt class="text-xs text-fg-muted">Address</dt>
                <dd class="text-fg">{{ a.address || '—' }}</dd>
              </div>
            </dl>
          </ui-card>

          @if (answers().length) {
            <ui-card>
              <h2 class="mb-3 text-sm font-semibold text-fg">Form answers</h2>
              <dl class="grid gap-x-4 gap-y-3 text-sm sm:grid-cols-2">
                @for (x of answers(); track x.key) {
                  <div>
                    <dt class="text-xs text-fg-muted">{{ x.label }}</dt>
                    <dd class="text-fg">{{ x.value }}</dd>
                  </div>
                }
              </dl>
            </ui-card>
          }

          <ui-card>
            <div class="mb-3 flex items-center justify-between gap-2">
              <h2 class="text-sm font-semibold text-fg">Entrance test</h2>
              @if (isOpen()) {
                <div class="flex gap-2" *hasPermission="manage">
                  @if (a.status !== 'accepted') {
                    <button
                      uiButton
                      size="sm"
                      variant="outline"
                      icon="calendar"
                      (click)="act('test')"
                    >
                      {{ a.test_at ? 'Reschedule' : 'Schedule' }}
                    </button>
                  }
                  <button uiButton size="sm" variant="outline" icon="pencil" (click)="act('score')">
                    Record result
                  </button>
                </div>
              }
            </div>
            @if (!a.test_at && a.test_score == null) {
              <p class="text-sm text-fg-muted">No test scheduled.</p>
            } @else {
              <dl class="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
                <div>
                  <dt class="text-xs text-fg-muted">When</dt>
                  <dd class="text-fg">
                    {{ a.test_at ? (a.test_at | date: 'EEE, MMM d · h:mm a') : '—' }}
                  </dd>
                </div>
                <div>
                  <dt class="text-xs text-fg-muted">Venue</dt>
                  <dd class="text-fg">{{ a.test_venue || '—' }}</dd>
                </div>
                <div>
                  <dt class="text-xs text-fg-muted">Result</dt>
                  <dd class="font-medium text-fg tabular-nums">{{ score() }}</dd>
                </div>
                @if (a.test_remarks) {
                  <div class="col-span-2 sm:col-span-3">
                    <dt class="text-xs text-fg-muted">Remarks</dt>
                    <dd class="text-fg">{{ a.test_remarks }}</dd>
                  </div>
                }
              </dl>
            }
          </ui-card>
          <ui-card>
            <div class="mb-3 flex items-center justify-between gap-2">
              <h2 class="text-sm font-semibold text-fg">Documents</h2>
              @if (isOpen()) {
                <button
                  uiButton
                  size="sm"
                  variant="outline"
                  icon="upload"
                  *hasPermission="manage"
                  (click)="uploadDocument()"
                >
                  Upload
                </button>
              }
            </div>
            @if (docsError(); as err) {
              <div class="flex items-center justify-between gap-3 text-sm">
                <p class="text-danger" role="alert">{{ err }}</p>
                <button uiButton size="sm" variant="ghost" (click)="loadDocuments()">Retry</button>
              </div>
            } @else if (docs() === null) {
              <div class="flex flex-col gap-2" aria-busy="true">
                <ui-skeleton class="h-9 w-full" />
              </div>
            } @else {
              <ul class="flex flex-col divide-y divide-border" aria-label="Documents">
                @for (d of docs(); track d.id) {
                  <li class="flex items-center gap-3 py-2">
                    <ui-icon
                      [name]="d.mime.startsWith('image/') ? 'image' : 'file-text'"
                      [size]="18"
                      class="text-fg-muted"
                    />
                    <div class="min-w-0 flex-1">
                      <p class="text-sm font-medium text-fg">{{ docLabel[d.type] }}</p>
                      <p class="truncate text-xs text-fg-muted">
                        {{ d.file_name }} · {{ size(d.size_bytes) }}
                      </p>
                    </div>
                    <button
                      uiButton
                      variant="ghost"
                      size="icon"
                      icon="download"
                      [attr.aria-label]="'Download ' + d.file_name"
                      (click)="download(d)"
                    ></button>
                    @if (isOpen()) {
                      <button
                        uiButton
                        variant="ghost"
                        size="icon"
                        icon="trash"
                        *hasPermission="manage"
                        [attr.aria-label]="'Remove ' + docLabel[d.type]"
                        (click)="removeDocument(d)"
                      ></button>
                    }
                  </li>
                } @empty {
                  <li class="py-1 text-sm text-fg-muted">
                    No documents yet.{{
                      a.status === 'enrolled'
                        ? ''
                        : ' Upload the birth certificate or B-form and previous school records; they move to the student on enrolment.'
                    }}
                  </li>
                }
              </ul>
            }
          </ui-card>
        </div>

        <div class="flex flex-col gap-5">
          <ui-card>
            <div class="mb-3 flex items-center justify-between gap-2">
              <h2 class="text-sm font-semibold text-fg">Application fee</h2>
              @if (a.fee_minor && a.status !== 'withdrawn') {
                <button
                  *hasPermission="manage"
                  uiButton
                  size="sm"
                  variant="outline"
                  (click)="act('fee')"
                >
                  {{ a.fee_paid_at ? 'Change' : 'Mark paid' }}
                </button>
              }
            </div>
            @if (!a.fee_minor) {
              <p class="text-sm text-fg-muted">No application fee.</p>
            } @else {
              <p class="text-lg font-semibold text-fg tabular-nums">{{ a.fee_minor | money }}</p>
              @if (a.fee_paid_at) {
                <p class="mt-1 text-sm text-fg-muted">
                  <ui-badge tone="success">Paid</ui-badge>
                  {{ a.fee_paid_at | date: 'MMM d'
                  }}{{ a.fee_reference ? ' · ' + a.fee_reference : '' }}
                </p>
              } @else {
                <p class="mt-1"><ui-badge tone="warning">Not paid</ui-badge></p>
              }
            }
          </ui-card>

          <ui-card>
            <h2 class="mb-3 text-sm font-semibold text-fg">Decision</h2>
            @if (!a.decided_at) {
              <p class="text-sm text-fg-muted">Not decided yet.</p>
            } @else {
              <p class="text-sm text-fg">
                <ui-badge [tone]="statusMeta[a.status].tone">{{
                  statusMeta[a.status].label
                }}</ui-badge>
                by {{ a.decided_by_name || 'the school' }} on {{ a.decided_at | date: 'MMM d, y' }}
              </p>
              @if (a.offer_expires_on && a.status === 'accepted') {
                <p class="mt-2 text-sm text-fg-muted">
                  Offer valid until {{ fmt(a.offer_expires_on) }}
                </p>
              }
              @if (a.decision_note) {
                <p class="mt-2 text-sm whitespace-pre-line text-fg">{{ a.decision_note }}</p>
              }
            }
            @if (a.status === 'enrolled') {
              <p class="mt-3 border-t border-border pt-3 text-sm text-fg">
                Enrolled {{ a.enrolled_at | date: 'MMM d, y' }} as
                <span class="font-medium">{{ a.admission_no }}</span>
              </p>
            }
          </ui-card>

          <ui-card>
            <h2 class="mb-2 text-sm font-semibold text-fg">Details</h2>
            <p class="text-sm text-fg-muted">
              {{ a.source === 'online' ? 'Applied online' : 'Entered at the office' }} on
              {{ a.created_at | date: 'MMM d, y' }} · {{ a.branch_name }}
            </p>
            @if (isOpen()) {
              <button
                *hasPermission="manage"
                uiButton
                variant="ghost"
                size="sm"
                class="mt-3 -ml-2"
                icon="x"
                (click)="act('withdraw')"
              >
                Withdraw application
              </button>
            }
          </ui-card>
        </div>
      </div>
    } @else {
      <ui-page-header title="Application" [breadcrumbs]="crumbs()" />
      <ui-card><ui-skeleton class="h-72 w-full" /></ui-card>
    }
  `,
})
export class ApplicationPage {
  readonly id = input.required<string>();
  private readonly api = inject(AdmissionsApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly manage = MANAGE;
  protected readonly decidePerm = DECIDE;
  protected readonly decide = (s: DecisionInput['status']) => this.act('decision', s);
  protected readonly statusMeta = APPLICATION_STATUS;
  protected readonly rel = RELATIONSHIP_LABEL;
  protected readonly fmt = formatDate;
  protected readonly steps: Step[] = [
    { label: 'Submitted' },
    { label: 'Test' },
    { label: 'Decision' },
    { label: 'Enrolled' },
  ];
  protected readonly decisions = [
    { status: 'accepted', label: 'Accept', icon: 'check', variant: 'primary' },
    { status: 'waitlisted', label: 'Waitlist', icon: 'clock', variant: 'outline' },
    { status: 'rejected', label: 'Reject', icon: 'x', variant: 'outline' },
  ] as const;
  protected readonly app = signal<Application | null>(null);
  /** null while loading. */
  protected readonly docs = signal<AppDocument[] | null>(null);
  protected readonly docsError = signal<string | null>(null);
  protected readonly docLabel = DOCUMENT_TYPE_LABEL;
  protected readonly size = fileSize;
  private readonly files = inject(FileUploadService);
  private readonly auth = inject(AuthService);
  protected readonly error = signal<string | null>(null);
  private readonly fields = signal<FormField[]>([]);

  protected readonly name = computed(() =>
    this.app() ? applicantName(this.app()!) : 'Application',
  );
  protected readonly isOpen = computed(() => !!this.app() && OPEN.includes(this.app()!.status));
  protected readonly age = computed(() => (this.app() ? ageOn(this.app()!.dob, todayIso()) : 0));
  protected readonly score = computed(() =>
    scoreText(this.app()?.test_score ?? null, this.app()?.test_max ?? null),
  );
  protected readonly crumbs = computed(() => [
    { label: 'Admissions', link: '/admissions' },
    { label: 'Applications', link: '/admissions/applications' },
    { label: this.app()?.application_no ?? '…' },
  ]);
  protected readonly stage = computed(() => {
    const a = this.app();
    if (!a) return 0;
    if (a.status === 'enrolled') return 4;
    if (a.decided_at) return 3;
    if (a.test_at || a.test_score != null) return 2;
    return 1;
  });
  protected readonly answers = computed(() => {
    const a = this.app()?.answers ?? {};
    const labels = new Map(this.fields().map((f) => [f.key, f.label]));
    return Object.entries(a).map(([key, v]) => ({
      key,
      label: labels.get(key) ?? key.replace(/_/g, ' '),
      value: v === true ? 'Yes' : String(v),
    }));
  });

  constructor() {
    effect(() => {
      this.id();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    this.error.set(null);
    try {
      const a = await firstValueFrom(this.api.application(this.id()));
      this.app.set(a);
      this.docs.set(null);
      void this.loadDocuments();
      firstValueFrom(this.api.lookups(a.branch_id)).then(
        (l) => this.fields.set(l.fields),
        () => undefined,
      );
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async edit(): Promise<void> {
    try {
      const a = await openApplication(
        { api: this.api, drawer: this.drawer },
        this.app()!.branch_id,
        this.app(),
      );
      if (a) {
        this.app.set(a);
        this.toast.success('Application saved');
      }
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't open the form", ADM_ERRORS[p.code] ?? p.detail);
    }
  }

  protected async act(kind: ActionKind, decision?: DecisionInput['status']): Promise<void> {
    const ref = this.dialogs.open<Application, ActionDialogData, ActionDialog>(ActionDialog, {
      kind,
      application: this.app()!,
      decision,
    });
    const a = await firstValueFrom(ref.closed);
    if (!a) return;
    this.app.set(a);
    this.toast.success(
      {
        test: 'Test scheduled',
        score: 'Result saved',
        fee: 'Fee updated',
        decision: `Application ${APPLICATION_STATUS[a.status].label.toLowerCase()}`,
        enrol: `Enrolled as ${a.admission_no}`,
        withdraw: 'Application withdrawn',
      }[kind],
    );
  }

  protected async loadDocuments(): Promise<void> {
    this.docsError.set(null);
    try {
      this.docs.set(await firstValueFrom(this.api.documents(this.id())));
    } catch (e) {
      this.docs.set([]);
      this.docsError.set(toProblem(e).detail ?? "Couldn't load documents.");
    }
  }

  protected uploadDocument(): void {
    const id = this.id();
    const data: DocumentUploadData = {
      subject: `${this.name()} · ${this.app()!.application_no}`,
      ownerType: 'application_document',
      attach: async (type, fileId, file) => {
        const doc = await firstValueFrom(
          this.api.addDocument(id, type as DocumentType, fileId, file),
        );
        this.docs.update((d) => [...(d ?? []), doc]);
      },
      errors: ADM_ERRORS,
    };
    this.drawer
      .open<boolean, DocumentUploadData, DocumentUploadDrawer>(DocumentUploadDrawer, data)
      .closed.subscribe((ok) => ok && this.toast.success('Document uploaded'));
  }

  protected download(d: AppDocument): void {
    if (this.auth.isDemo()) {
      this.toast.info('Downloads open the stored file (not available in the demo).');
      return;
    }
    this.files.downloadUrl(d.file_id).subscribe({
      next: (url) => window.open(url, '_blank', 'noopener'),
      error: (e) => {
        const p = toProblem(e);
        this.toast.error("Couldn't download", ADM_ERRORS[p.code] ?? p.detail);
      },
    });
  }

  protected async removeDocument(d: AppDocument): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Remove ${this.docLabel[d.type].toLowerCase()}?`,
      message: `${d.file_name} is detached from this application.`,
      confirmText: 'Remove',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.removeDocument(this.id(), d.id));
      this.docs.update((list) => (list ?? []).filter((x) => x.id !== d.id));
      this.toast.success('Document removed');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't remove the document", ADM_ERRORS[p.code] ?? p.detail);
    }
  }
}
