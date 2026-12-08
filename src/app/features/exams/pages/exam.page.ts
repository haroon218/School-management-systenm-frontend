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
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  DialogService,
  DrawerService,
  type TabItem,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
  UiStepper,
  UiTabs,
  UiIcon,
} from '../../../shared/ui';
import { ExamDrawer, type ExamDrawerData } from '../components/exam.drawer';
import { APPROVE, MANAGE, RESULTS } from '../data-access/exams.perms';
import { PaperDrawer, type PaperDrawerData } from '../components/paper.drawer';
import { InvigilationPanel } from '../components/invigilation.panel';
import { SeatingPanel } from '../components/seating.panel';
import { AdmitPanel } from '../components/admit.panel';
import { CandidatesPanel } from '../components/candidates.panel';
import { KIND_LABEL, REEXAM_ERRORS } from '../data-access/reexam.models';
import { CHECK_LABEL, type DateSheetCheck } from '../data-access/seating.models';
import { ExamsApi } from '../data-access/exams.api';
import {
  EXAM_ERRORS,
  EXAM_FLOW,
  EXAM_STATUS,
  type ExamDetail,
  type ExamStatus,
  type Lookups,
  type Paper,
  type PaperInput,
  autoFillDates,
  SHEET_STATUS,
  sheetCounts,
  sheetMatrix,
} from '../data-access/exams.models';

const ACTION: Partial<Record<ExamStatus, string>> = {
  draft: 'Back to draft',
  scheduled: 'Publish date sheet',
  ongoing: 'Start exam',
  marks_entry: 'Open marks entry',
};

const toInput = (p: Paper): PaperInput => ({
  class_id: p.class_id,
  subject_id: p.subject_id,
  date: p.date,
  start_time: p.start_time,
  end_time: p.end_time,
  room_id: p.room_id,
  max_marks: p.max_marks,
  pass_marks: p.pass_marks,
  components: p.components,
  invigilators: p.invigilators.map((v) => ({ employee_id: v.employee_id, room_id: v.room_id })),
});

/** `/exams/:id` — an exam's stage, date sheet and marks progress. */
@Component({
  selector: 'app-exam-page',
  imports: [
    DatePipe,
    FormsModule,
    HasPermissionDirective,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiPageHeader,
    SeatingPanel,
    AdmitPanel,
    CandidatesPanel,
    InvigilationPanel,
    UiSelect,
    UiSkeleton,
    UiStepper,
    UiTabs,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let e = exam();
    <ui-page-header
      class="print:hidden"
      [title]="e?.name ?? 'Exam'"
      [description]="
        e
          ? e.assessment_type_name +
            (e.term_name ? ' · ' + e.term_name : '') +
            ' · ' +
            e.grading_scale_name +
            ' grading'
          : ''
      "
      [breadcrumbs]="[{ label: 'Exams', link: '/exams' }, { label: e?.name ?? '…' }]"
    >
      @if (e && !e.year_closed) {
        <span class="flex gap-2" *hasPermission="manage">
          <button uiButton variant="outline" icon="pencil" [loading]="opening()" (click)="edit()">
            Edit
          </button>
          <button
            uiButton
            variant="ghost"
            size="icon"
            icon="trash"
            aria-label="Delete exam"
            (click)="remove()"
          ></button>
        </span>
      }
    </ui-page-header>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the exam" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!e) {
      <ui-card class="mb-4"><ui-skeleton class="h-20 w-full" /></ui-card>
      <ui-card><ui-skeleton class="h-72 w-full" /></ui-card>
    } @else {
      <ui-card class="mb-4 print:hidden">
        <ui-stepper [steps]="steps" [active]="stepIndex()" label="Exam stage" />
        <div class="mt-4 flex flex-wrap items-center gap-3 border-t border-border pt-4">
          <p class="min-w-0 flex-1 text-sm text-fg-muted">
            <ui-badge [tone]="status[e.status].tone" dot class="mr-1">{{
              status[e.status].label
            }}</ui-badge>
            {{ status[e.status].hint }}
            @if (e.start_date) {
              <span class="whitespace-nowrap">
                · {{ e.start_date | date: 'MMM d' }} – {{ e.end_date | date: 'MMM d, y' }}</span
              >
            }
            @if (e.parent_exam_id) {
              <span class="mt-1 block">
                {{ kindLabel[e.kind ?? 'regular'] }} exam for
                <a
                  class="font-medium text-primary-600 hover:underline"
                  [routerLink]="['/exams', e.parent_exam_id]"
                  >{{ e.parent_name }}</a
                >
                · {{ e.candidates ?? 0 }} {{ e.candidates === 1 ? 'candidate' : 'candidates' }}
              </span>
            }
            @if (e.reexams?.length) {
              <span class="mt-1 block">
                Re-exams:
                @for (r of e.reexams; track r.id; let last = $last) {
                  <a
                    class="font-medium text-primary-600 hover:underline"
                    [routerLink]="['/exams', r.id]"
                    >{{ r.name }}</a
                  >
                  ({{ kindLabel[r.kind].toLowerCase() }},
                  {{ status[r.status].label.toLowerCase() }}){{ last ? '' : ',' }}
                }
              </span>
            }
          </p>
          @if (hasResults(e.status)) {
            <a
              *hasPermission="results"
              uiButton
              variant="outline"
              size="sm"
              icon="trophy"
              [routerLink]="['/exams', e.id, 'results']"
              >Results</a
            >
            <a
              *hasPermission="results"
              uiButton
              variant="ghost"
              size="sm"
              icon="chart"
              [routerLink]="['/exams', e.id, 'analysis']"
              >Analysis</a
            >
          }
          <span class="flex flex-wrap gap-2" *hasPermission="manage">
            @if (canAutoDate(e)) {
              <button
                uiButton
                variant="outline"
                size="sm"
                icon="calendar"
                [loading]="saving()"
                (click)="fillDates()"
              >
                Auto-fill dates
              </button>
            }
            @for (t of e.transitions; track t) {
              <button
                uiButton
                [variant]="forward(t) ? 'primary' : 'ghost'"
                size="sm"
                [icon]="forward(t) ? 'arrow-right' : 'rotate-ccw'"
                [loading]="moving() === t"
                [disabled]="!!moving()"
                (click)="move(t)"
              >
                {{ forward(t) ? action[t] : 'Back to ' + status[t].label.toLowerCase() }}
              </button>
            }
          </span>
        </div>
      </ui-card>

      <ui-tabs
        [tabs]="tabs()"
        [active]="tab()"
        (activeChange)="tab.set($event)"
        class="mb-4 print:hidden"
      />

      @if (tab() === 'sheet') {
        @let ck = checks();
        @if (ck.length || (e.status !== 'draft' && canEditSheet())) {
          <ui-card class="mb-4">
            <div class="flex flex-wrap items-start gap-3">
              <div class="min-w-0 flex-1">
                <h2 class="text-base font-semibold text-fg">
                  @if (ck.length) {
                    {{ ck.length }} {{ ck.length === 1 ? 'thing' : 'things' }} to check
                  } @else {
                    Date sheet looks good
                  }
                </h2>
                @if (e.date_sheet_published_at) {
                  <p class="text-sm text-fg-muted">
                    Families were told on {{ e.date_sheet_published_at | date: 'MMM d, y' }}.
                  </p>
                }
              </div>
              @if (e.status !== 'draft' && canEditSheet()) {
                <button
                  uiButton
                  variant="outline"
                  size="sm"
                  icon="send"
                  [loading]="notifying()"
                  (click)="notifyFamilies()"
                >
                  Send to families
                </button>
              }
            </div>
            @if (ck.length) {
              <ul class="mt-3 space-y-1.5">
                @for (c of ck; track $index) {
                  <li class="flex items-start gap-2 text-sm">
                    <ui-icon name="warning" [size]="16" class="mt-0.5 shrink-0 text-warning" />
                    <span
                      ><span class="font-medium text-fg">{{ checkLabel[c.kind] }}:</span>
                      <span class="text-fg-muted"> {{ c.message }}</span></span
                    >
                  </li>
                }
              </ul>
            }
          </ui-card>
        }
        @if (!e.class_list.length) {
          <ui-card>
            <ui-empty-state
              icon="school"
              title="No classes"
              description="Edit the exam to add classes."
            />
          </ui-card>
        } @else if (!sheetClasses().length) {
          <ui-card>
            <ui-empty-state
              icon="users"
              title="No papers yet"
              description="Papers are added as you enter candidates on the Candidates tab."
            >
              <button uiButton variant="outline" (click)="tab.set('candidates')">
                Enter candidates
              </button>
            </ui-empty-state>
          </ui-card>
        }
        @for (c of sheetClasses(); track c.id) {
          @let ps = papersOf(c.id);
          <ui-card flush class="mb-4">
            <div class="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3 sm:px-5">
              <h2 class="flex-1 text-base font-semibold text-fg">{{ c.name }}</h2>
              <span class="text-xs text-fg-muted">
                {{ ps.length }} {{ ps.length === 1 ? 'paper' : 'papers' }}
                @if (undated(ps); as n) {
                  · <span class="text-warning">{{ n }} without a date</span>
                }
              </span>
              @if (canEditSheet() && missing(c.id).length) {
                <select
                  uiSelect
                  class="w-44"
                  [attr.aria-label]="'Add a paper to ' + c.name"
                  (change)="
                    addPaper(c.id, $any($event.target).value); $any($event.target).value = ''
                  "
                >
                  <option value="">Add paper…</option>
                  @for (s of missing(c.id); track s.subject_id) {
                    <option [value]="s.subject_id">{{ s.name }}</option>
                  }
                </select>
              }
            </div>
            @if (!ps.length) {
              <p class="px-5 py-6 text-sm text-fg-muted">
                {{
                  e.parent_exam_id
                    ? 'No papers yet. They’re added as you enter candidates.'
                    : 'No papers yet.'
                }}
              </p>
            } @else {
              <div class="overflow-x-auto">
                <table class="w-full min-w-[44rem] text-sm">
                  <caption class="sr-only">
                    {{
                      c.name
                    }}
                    date sheet
                  </caption>
                  <thead>
                    <tr class="border-b border-border text-left text-xs text-fg-muted">
                      <th scope="col" class="px-4 py-2 font-medium sm:pl-5">Subject</th>
                      <th scope="col" class="px-2 py-2 font-medium">Date</th>
                      <th scope="col" class="px-2 py-2 font-medium">Time</th>
                      <th scope="col" class="px-2 py-2 font-medium">Room</th>
                      <th scope="col" class="px-2 py-2 text-right font-medium">Marks</th>
                      <th scope="col" class="px-2 py-2 font-medium">Invigilators</th>
                      <th scope="col" class="px-4 py-2 sm:pr-5">
                        <span class="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (p of ps; track p.id) {
                      <tr class="border-b border-border last:border-0">
                        <th scope="row" class="px-4 py-2.5 text-left font-medium text-fg sm:pl-5">
                          {{ p.subject_name }}
                          @if (p.assessment_mode === 'grade') {
                            <ui-badge class="ml-1">Graded</ui-badge>
                          }
                        </th>
                        <td class="px-2 py-2.5 whitespace-nowrap">
                          @if (p.date) {
                            {{ p.date | date: 'EEE, MMM d' }}
                          } @else {
                            <span class="text-warning">Not set</span>
                          }
                        </td>
                        <td class="px-2 py-2.5 whitespace-nowrap tabular-nums text-fg-muted">
                          {{ p.start_time ? p.start_time + '–' + p.end_time : '—' }}
                        </td>
                        <td class="px-2 py-2.5 text-fg-muted">{{ p.room_name || '—' }}</td>
                        <td class="px-2 py-2.5 text-right whitespace-nowrap tabular-nums">
                          {{ p.max_marks }}
                          <span class="text-xs text-fg-muted">(pass {{ p.pass_marks }})</span>
                          @if (p.components.length) {
                            <span class="block text-xs text-fg-muted">
                              @for (k of p.components; track k.code; let last = $last) {
                                {{ k.name }} {{ k.max }}{{ last ? '' : ' + ' }}
                              }
                            </span>
                          }
                        </td>
                        <td class="px-2 py-2.5 text-fg-muted">
                          {{ invigilators(p) || '—' }}
                        </td>
                        <td class="px-4 py-2.5 text-right whitespace-nowrap sm:pr-5">
                          @if (canEditSheet()) {
                            <button
                              uiButton
                              variant="ghost"
                              size="icon"
                              icon="pencil"
                              [attr.aria-label]="'Edit ' + p.subject_name"
                              (click)="editPaper(p)"
                            ></button>
                            <button
                              uiButton
                              variant="ghost"
                              size="icon"
                              icon="trash"
                              [disabled]="p.has_marks || saving()"
                              [attr.aria-label]="
                                p.has_marks
                                  ? p.subject_name + ' has marks'
                                  : 'Remove ' + p.subject_name
                              "
                              (click)="removePaper(p)"
                            ></button>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </ui-card>
        }
      } @else if (tab() === 'seating') {
        <app-seating-panel [exam]="e" [lookups]="lookupSig()" [canManage]="canManage" />
      } @else if (tab() === 'candidates') {
        <app-candidates-panel [exam]="e" [canManage]="canManage" (changed)="reloadQuiet()" />
      } @else if (tab() === 'admit') {
        <app-admit-panel [exam]="e" [canManage]="canManage" />
      } @else if (tab() === 'invigilation') {
        <app-invigilation-panel
          [exam]="e"
          [lookups]="lookupSig()"
          [canManage]="canManage"
          (changed)="reloadQuiet()"
        />
      } @else {
        @let m = matrix();
        @let n = counts();
        <div class="mb-4 flex flex-wrap items-center gap-3">
          <p class="flex flex-1 flex-wrap gap-x-4 gap-y-1 text-sm">
            <span
              ><span class="font-semibold text-fg tabular-nums">{{ n.approved }}</span>
              <span class="text-fg-muted"> approved</span></span
            >
            <span
              ><span class="font-semibold text-fg tabular-nums">{{ n.submitted }}</span>
              <span class="text-fg-muted"> awaiting approval</span></span
            >
            <span
              ><span class="font-semibold text-fg tabular-nums">{{ n.draft }}</span>
              <span class="text-fg-muted"> in progress</span></span
            >
          </p>
          @if (n.submitted && !e.year_closed) {
            <button
              uiButton
              size="sm"
              icon="check"
              *hasPermission="approve"
              [loading]="approving()"
              (click)="approveAll()"
            >
              Approve {{ n.submitted }} submitted
            </button>
          }
        </div>
        @if (!m.rows.length) {
          <ui-card>
            <ui-empty-state
              icon="clipboard"
              title="No mark sheets"
              description="Mark sheets appear for each paper and section once the date sheet has papers."
            />
          </ui-card>
        } @else {
          <ui-card flush>
            <div class="overflow-x-auto">
              <table class="w-full text-sm">
                <caption class="sr-only">
                  Mark sheets by section and subject
                </caption>
                <thead>
                  <tr class="border-b border-border text-left text-xs text-fg-muted">
                    <th scope="col" class="sticky left-0 bg-surface px-4 py-2 font-medium sm:pl-5">
                      Section
                    </th>
                    @for (s of m.subjects; track s.id) {
                      <th scope="col" class="px-2 py-2 font-medium whitespace-nowrap">
                        {{ s.name }}
                      </th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (r of m.rows; track r.key) {
                    <tr class="border-b border-border last:border-0">
                      <th
                        scope="row"
                        class="sticky left-0 bg-surface px-4 py-2 text-left font-medium whitespace-nowrap text-fg sm:pl-5"
                      >
                        {{ r.label }}
                      </th>
                      @for (s of m.subjects; track s.id) {
                        @let c = r.cells[s.id];
                        <td class="px-2 py-2">
                          @if (c) {
                            <a
                              [routerLink]="['/exams/papers', c.paper_id, 'sections', c.section_id]"
                              class="inline-flex flex-col items-start gap-0.5 rounded-md px-1.5 py-1 hover:bg-surface-2"
                              [attr.aria-label]="
                                s.name +
                                ', ' +
                                r.label +
                                ': ' +
                                sheet[c.status].label +
                                ', ' +
                                c.entered +
                                ' of ' +
                                c.students
                              "
                            >
                              <ui-badge [tone]="sheet[c.status].tone" dot>{{
                                sheet[c.status].label
                              }}</ui-badge>
                              <span class="text-xs text-fg-muted tabular-nums"
                                >{{ c.entered }}/{{ c.students }}</span
                              >
                            </a>
                          } @else {
                            <span class="text-fg-subtle">—</span>
                          }
                        </td>
                      }
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </ui-card>
        }
      }
    }
  `,
})
export class ExamPage {
  /** Route param. */
  readonly id = input.required<string>();

  protected readonly ctx = inject(TenantContext);
  private readonly api = inject(ExamsApi);
  private readonly auth = inject(AuthService);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly results = RESULTS;

  protected hasResults(s: ExamStatus): boolean {
    return s === 'marks_entry' || s === 'computed' || s === 'published' || s === 'locked';
  }

  private readonly router = inject(Router);
  protected readonly manage = MANAGE;
  protected readonly approve = APPROVE;
  protected readonly status = EXAM_STATUS;
  protected readonly sheet = SHEET_STATUS;
  protected readonly action = ACTION;
  protected readonly steps = EXAM_FLOW.map((s) => ({ label: EXAM_STATUS[s].label }));

  protected readonly exam = signal<ExamDetail | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly tab = signal('sheet');
  protected readonly moving = signal<ExamStatus | null>(null);
  protected readonly saving = signal(false);
  protected readonly approving = signal(false);
  protected readonly opening = signal(false);
  private lookups: Lookups | null = null;
  private seq = 0;

  protected readonly stepIndex = computed(() => {
    const s = this.exam()?.status;
    const i = s ? EXAM_FLOW.indexOf(s) : 0;
    return i < 0 ? EXAM_FLOW.length : i;
  });
  protected readonly matrix = computed(() => sheetMatrix(this.exam()?.sheets ?? []));
  protected readonly counts = computed(() => sheetCounts(this.exam()?.sheets ?? []));
  protected readonly kindLabel = KIND_LABEL;
  /** A re-exam's date sheet lists only classes whose candidates sit papers. */
  protected readonly sheetClasses = computed(() => {
    const e = this.exam();
    if (!e) return [];
    if (!e.parent_exam_id) return e.class_list;
    const used = new Set(e.paper_list.map((p) => p.class_id));
    return e.class_list.filter((c) => used.has(c.id));
  });
  protected readonly tabs = computed<TabItem[]>(() => [
    ...(this.exam()?.parent_exam_id
      ? [{ id: 'candidates', label: 'Candidates', count: this.exam()?.candidates ?? 0 }]
      : []),
    { id: 'sheet', label: 'Date sheet', count: this.exam()?.papers },
    { id: 'seating', label: 'Seating' },
    { id: 'invigilation', label: 'Invigilation' },
    { id: 'admit', label: 'Admit cards' },
    { id: 'marks', label: 'Mark sheets', count: this.exam()?.sheets.length },
  ]);
  protected readonly checkLabel = CHECK_LABEL;
  protected readonly checks = signal<DateSheetCheck[]>([]);
  protected readonly notifying = signal(false);
  protected readonly lookupSig = signal<Lookups | null>(null);
  protected readonly canManage = this.auth.canAny(MANAGE);

  private readonly loadChecks = effect(() => {
    const e = this.exam();
    if (!e || !this.canManage) return;
    untracked(() => void this.refreshChecks(e.id));
  });

  private async refreshChecks(id: string): Promise<void> {
    try {
      const list = await firstValueFrom(this.api.dateSheetChecks(id));
      if (this.exam()?.id === id) this.checks.set(list);
    } catch {
      this.checks.set([]);
    }
  }

  /** Reloads the exam without the skeleton (after the roster rewrote invigilators). */
  protected async reloadQuiet(): Promise<void> {
    try {
      this.exam.set(await firstValueFrom(this.api.get(this.id())));
    } catch {
      /* the page keeps what it has */
    }
  }

  protected async notifyFamilies(): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: 'Send the date sheet to families?',
      message:
        'Every family with a child in this exam gets the date sheet in the app and by email.',
      confirmText: 'Send',
    });
    if (!ok) return;
    this.notifying.set(true);
    try {
      const r = await firstValueFrom(this.api.notifyDateSheet(this.exam()!.id));
      this.toast.success(
        'Date sheet sent',
        `${r.students} ${r.students === 1 ? 'student' : 'students'}' families told.`,
      );
    } catch (err) {
      const p = toProblem(err);
      this.toast.error("Couldn't send the date sheet", EXAM_ERRORS[p.code] ?? p.detail);
    } finally {
      this.notifying.set(false);
    }
  }
  protected readonly canEditSheet = computed(() => {
    const e = this.exam();
    return (
      !!e &&
      !e.year_closed &&
      ['draft', 'scheduled', 'ongoing', 'marks_entry'].includes(e.status) &&
      this.auth.canAny(MANAGE)
    );
  });

  constructor() {
    effect(() => {
      this.id();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.exam.set(null);
    try {
      const e = await firstValueFrom(this.api.get(this.id()));
      if (mine !== this.seq) return;
      this.exam.set(e);
      // A new re-exam starts by choosing who sits it.
      if (e.parent_exam_id && e.status === 'draft' && !e.candidates) this.tab.set('candidates');
      else if (!e.parent_exam_id && this.tab() === 'candidates') this.tab.set('sheet');
    } catch (err) {
      if (mine === this.seq) this.error.set(toProblem(err).detail ?? 'Something went wrong.');
    }
  }

  private async ensureLookups(): Promise<Lookups> {
    const e = this.exam()!;
    this.lookups ??= await firstValueFrom(this.api.lookups(e.branch_id, e.academic_year_id));
    this.lookupSig.set(this.lookups);
    return this.lookups;
  }

  protected forward(t: ExamStatus): boolean {
    return EXAM_FLOW.indexOf(t) > EXAM_FLOW.indexOf(this.exam()!.status);
  }

  protected papersOf(classId: string): Paper[] {
    return (this.exam()?.paper_list ?? [])
      .filter((p) => p.class_id === classId)
      .sort(
        (a, b) =>
          (a.date ?? '9999').localeCompare(b.date ?? '9999') ||
          a.start_time.localeCompare(b.start_time) ||
          a.subject_name.localeCompare(b.subject_name),
      );
  }

  protected undated = (ps: Paper[]) => ps.filter((p) => !p.date).length;

  protected canAutoDate(e: ExamDetail): boolean {
    return (
      (e.status === 'draft' || e.status === 'scheduled') &&
      !!e.start_date &&
      !!e.end_date &&
      e.paper_list.some((p) => !p.date)
    );
  }

  /** Dates every undated paper (one subject a school day, the same day for all classes), then saves. */
  protected async fillDates(): Promise<void> {
    const e = this.exam()!;
    this.saving.set(true);
    try {
      await this.savePapers(autoFillDates(e.paper_list.map(toInput), e.start_date!, e.end_date!));
      this.toast.success('Dates filled in', 'Check the date sheet and adjust any paper.');
    } catch (err) {
      const pr = toProblem(err);
      this.toast.error("Couldn't fill the dates", EXAM_ERRORS[pr.code] ?? pr.detail);
    } finally {
      this.saving.set(false);
    }
  }

  protected invigilators = (p: Paper) => p.invigilators.map((v) => v.full_name).join(', ');

  /** Class subjects not yet on the date sheet (needs lookups; empty until they load). */
  protected readonly missingMap = signal<Record<string, { subject_id: string; name: string }[]>>(
    {},
  );

  protected missing(classId: string): { subject_id: string; name: string }[] {
    return this.missingMap()[classId] ?? [];
  }

  private refreshMissing(): void {
    const e = this.exam();
    if (!e || !this.lookups) return;
    const map: Record<string, { subject_id: string; name: string }[]> = {};
    for (const c of this.lookups.classes) {
      map[c.id] = c.subjects
        .filter(
          (s) => !e.paper_list.some((p) => p.class_id === c.id && p.subject_id === s.subject_id),
        )
        .map((s) => ({ subject_id: s.subject_id, name: s.name }));
    }
    this.missingMap.set(map);
  }

  private readonly loadLookups = effect(() => {
    const e = this.exam();
    if (!e || !this.auth.canAny(MANAGE)) return;
    untracked(async () => {
      try {
        await this.ensureLookups();
        this.refreshMissing();
      } catch {
        /* the add-paper picker just stays hidden */
      }
    });
  });

  private async savePapers(papers: PaperInput[]): Promise<void> {
    const e = await firstValueFrom(this.api.savePapers(this.exam()!.id, papers));
    this.exam.set(e);
    this.refreshMissing();
  }

  protected async addPaper(classId: string, subjectId: string): Promise<void> {
    if (!subjectId) return;
    const lk = await this.ensureLookups();
    const s = lk.classes
      .find((c) => c.id === classId)
      ?.subjects.find((x) => x.subject_id === subjectId);
    if (!s) return;
    const draft: PaperInput = {
      class_id: classId,
      subject_id: subjectId,
      date: null,
      start_time: '',
      end_time: '',
      room_id: null,
      max_marks: s.max_marks,
      pass_marks: s.pass_marks,
      components: [],
      invigilators: [],
    };
    this.openPaper(
      draft,
      `${lk.classes.find((c) => c.id === classId)?.name} · ${s.name}`,
      false,
      true,
    );
  }

  protected async editPaper(p: Paper): Promise<void> {
    await this.ensureLookups();
    this.openPaper(toInput(p), `${p.class_name} · ${p.subject_name}`, p.has_marks, false);
  }

  private openPaper(paper: PaperInput, title: string, hasMarks: boolean, isNew: boolean): void {
    const e = this.exam()!;
    this.drawer
      .open<boolean, PaperDrawerData, PaperDrawer>(
        PaperDrawer,
        {
          lookups: this.lookups!,
          sessions: e.sessions,
          title,
          paper,
          hasMarks,
          min: e.start_date ?? undefined,
          max: e.end_date ?? undefined,
          save: async (next) => {
            const list = this.exam()!.paper_list.map(toInput);
            const i = list.findIndex(
              (x) => x.class_id === next.class_id && x.subject_id === next.subject_id,
            );
            if (i >= 0) list[i] = next;
            else list.push(next);
            await this.savePapers(list);
          },
        },
        '34rem',
      )
      .closed.subscribe((ok) => ok && this.toast.success(isNew ? 'Paper added' : 'Paper saved'));
  }

  protected async removePaper(p: Paper): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Remove ${p.class_name} ${p.subject_name}?`,
      message: 'It comes off the date sheet; you can add it again later.',
      confirmText: 'Remove',
      tone: 'danger',
    });
    if (!ok) return;
    this.saving.set(true);
    try {
      await this.savePapers(
        this.exam()!
          .paper_list.filter((x) => x.id !== p.id)
          .map(toInput),
      );
      this.toast.success('Paper removed');
    } catch (err) {
      const pr = toProblem(err);
      this.toast.error("Couldn't remove the paper", EXAM_ERRORS[pr.code] ?? pr.detail);
    } finally {
      this.saving.set(false);
    }
  }

  protected async move(to: ExamStatus): Promise<void> {
    const e = this.exam()!;
    if (!this.forward(to)) {
      const ok = await this.dialogs.confirm({
        title: `Move back to ${EXAM_STATUS[to].label.toLowerCase()}?`,
        message:
          to === 'draft'
            ? 'The date sheet is hidden again until you publish it.'
            : 'Marks entry closes until you reopen it. Entered marks are kept.',
        confirmText: 'Move back',
      });
      if (!ok) return;
    }
    this.moving.set(to);
    try {
      this.exam.set(await firstValueFrom(this.api.setStatus(e.id, to)));
      this.toast.success(`${e.name}: ${EXAM_STATUS[to].label}`);
    } catch (err) {
      const p = toProblem(err);
      this.toast.error(
        "Couldn't change the stage",
        EXAM_ERRORS[p.code] ?? REEXAM_ERRORS[p.code] ?? p.detail,
      );
    } finally {
      this.moving.set(null);
    }
  }

  protected async approveAll(): Promise<void> {
    const n = this.counts().submitted;
    const ok = await this.dialogs.confirm({
      title: `Approve ${n} mark ${n === 1 ? 'sheet' : 'sheets'}?`,
      message: 'Approved sheets are locked; you can still return one to its teacher.',
      confirmText: 'Approve',
    });
    if (!ok) return;
    this.approving.set(true);
    try {
      this.exam.set(await firstValueFrom(this.api.approveAll(this.exam()!.id)));
      this.toast.success('Mark sheets approved');
    } catch (err) {
      const p = toProblem(err);
      this.toast.error("Couldn't approve", EXAM_ERRORS[p.code] ?? p.detail);
    } finally {
      this.approving.set(false);
    }
  }

  protected async edit(): Promise<void> {
    const e = this.exam();
    if (!e || this.opening()) return;
    this.opening.set(true);
    try {
      const lookups = await this.ensureLookups();
      const y = this.ctx.academicYear();
      this.drawer
        .open<boolean, ExamDrawerData, ExamDrawer>(
          ExamDrawer,
          {
            lookups,
            exam: e,
            yearStart: y?.start_date,
            yearEnd: y?.end_date,
            save: async (input) => {
              this.exam.set(await firstValueFrom(this.api.update(e.id, input)));
              this.refreshMissing();
            },
          },
          '36rem',
        )
        .closed.subscribe((ok) => ok && this.toast.success('Exam saved'));
    } catch (err) {
      const p = toProblem(err);
      this.toast.error("Couldn't open the form", EXAM_ERRORS[p.code] ?? p.detail);
    } finally {
      this.opening.set(false);
    }
  }

  protected async remove(): Promise<void> {
    const e = this.exam()!;
    const ok = await this.dialogs.confirm({
      title: `Delete ${e.name}?`,
      message: 'Its date sheet goes too. Exams with marks can’t be deleted.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.remove(e.id));
      this.toast.success('Exam deleted');
      void this.router.navigate(['/exams']);
    } catch (err) {
      const p = toProblem(err);
      this.toast.error("Couldn't delete the exam", EXAM_ERRORS[p.code] ?? p.detail);
    }
  }
}
