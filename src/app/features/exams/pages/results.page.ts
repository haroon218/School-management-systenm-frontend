import { DatePipe, DecimalPipe, formatDate } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  LOCALE_ID,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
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
  UiIcon,
  UiInput,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
  UiStatCard,
  UiTabs,
} from '../../../shared/ui';
import { RemarksDrawer, type RemarksDrawerData } from '../components/remarks.drawer';
import { RecheckWindowDialog, type RecheckWindowData } from '../components/recheck-window.dialog';
import { type RecheckWindow, windowLine } from '../data-access/recheck.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { ackLine, type BankRemark } from '../data-access/cards.models';
import { MANAGE_RESULTS, REMARK } from '../data-access/exams.perms';
import { ResultDrawer, type ResultDrawerData } from '../components/result.drawer';
import { saveBlob } from '../data-access/download';
import { ExamsApi } from '../data-access/exams.api';
import { EXAM_STATUS, type ExamStatus } from '../data-access/exams.models';
import {
  ACTION,
  AGG_STATUS,
  type AggregationStatus,
  OUTCOME,
  ordinal,
  type PromotionSuggestion,
  RESULT_ERRORS,
  type ResultAction,
  type ResultSheet,
  type StudentResult,
  SUGGESTION,
  type Suggestion,
} from '../data-access/results.models';

type Tab = 'students' | 'subjects' | 'promotion';

const DONE: Record<ResultAction, string> = {
  compute: 'Results computed',
  publish: 'Results published',
  unpublish: 'Results unpublished',
  lock: 'Results locked',
  reopen: 'Marks entry reopened',
};

/**
 * `/exams/:id/results` and `/exams/combined/:id` — computed results of an exam or a combined
 * (weighted) result: stats, the class list with ranks, subject averages and, for combined
 * results, promotion suggestions.
 */
@Component({
  selector: 'app-results-page',
  imports: [
    RouterLink,
    DatePipe,
    DecimalPipe,
    FormsModule,
    HasPermissionDirective,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
    UiStatCard,
    UiTabs,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let s = sheet();
    <ui-page-header
      [title]="s ? s.name + ' · Results' : 'Results'"
      [description]="description()"
      [breadcrumbs]="
        source() === 'exam'
          ? [
              { label: 'Exams', link: '/exams' },
              { label: s?.name ?? '…', link: '/exams/' + id() },
              { label: 'Results' },
            ]
          : [
              { label: 'Exams', link: '/exams' },
              { label: 'Combined results', link: '/exams/combined' },
              { label: s?.name ?? '…' },
            ]
      "
    >
      @if (s && source() === 'exam' && s.computed_at) {
        <a
          uiButton
          variant="outline"
          size="sm"
          icon="chart"
          [routerLink]="['/exams', id(), 'analysis']"
          >Analysis</a
        >
      }
      @if (s) {
        <span class="flex flex-wrap gap-2" *hasPermission="manageResults">
          @for (a of s.actions; track a) {
            <button
              uiButton
              size="sm"
              [variant]="a === 'compute' || a === 'publish' ? 'primary' : 'outline'"
              [loading]="acting() === a"
              [disabled]="!!acting()"
              (click)="act(a)"
            >
              {{ a === 'compute' && s.computed_at ? 'Recompute' : action[a].label }}
            </button>
          }
        </span>
      }
    </ui-page-header>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the results" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!s) {
      <div class="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        @for (i of [1, 2, 3, 4]; track i) {
          <ui-stat-card label="…" loading />
        }
      </div>
      <ui-card><ui-skeleton class="h-72 w-full" /></ui-card>
    } @else {
      @if (s.stale) {
        <div role="status" class="mb-4 rounded-md bg-warning-soft px-4 py-3 text-sm text-warning">
          These results are out of date —
          {{
            s.source === 'exam'
              ? 'marks entry was reopened. Fix the marks, then compute again.'
              : 'the setup changed. Compute again.'
          }}
        </div>
      }

      @if (!s.computed_at) {
        <ui-card>
          <ui-empty-state
            icon="trophy"
            title="Not computed yet"
            [description]="
              s.source === 'exam'
                ? 'Approve every mark sheet, then compute the results.'
                : 'Compute the results of each exam in it, then compute this one.'
            "
          />
        </ui-card>
      } @else {
        <div class="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <ui-stat-card
            label="Students"
            [value]="s.stats.students"
            icon="users"
            [hint]="s.stats.withheld ? s.stats.withheld + ' withheld' : ''"
          />
          <ui-stat-card
            label="Pass rate"
            [value]="(s.stats.pass_rate | number: '1.0-1') + '%'"
            icon="circle-check"
            tone="success"
            [hint]="s.stats.passed + ' passed · ' + s.stats.failed + ' failed'"
          />
          <ui-stat-card
            label="Average"
            [value]="(s.stats.average | number: '1.0-1') + '%'"
            icon="chart"
            tone="info"
          />
          <ui-stat-card
            label="Highest"
            [value]="(s.stats.highest | number: '1.0-2') + '%'"
            icon="trophy"
            tone="warning"
          />
        </div>

        <div
          class="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-md border border-border px-4 py-2.5 text-sm"
        >
          @if (canManage) {
            <span class="flex items-center gap-2">
              <label for="rs-issue" class="whitespace-nowrap text-fg-muted"
                >Report cards issued on</label
              >
              <input
                uiInput
                id="rs-issue"
                type="date"
                class="w-40"
                [ngModel]="s.report_issue_date ?? ''"
                (ngModelChange)="setIssueDate($event)"
              />
              @if (!s.report_issue_date) {
                <span class="text-xs text-fg-muted">blank = publish date</span>
              }
            </span>
          } @else {
            <span class="text-fg-muted">
              Report cards issued on
              {{
                s.report_issue_date ? (s.report_issue_date | date: 'MMM d, y') : 'the publish date'
              }}
            </span>
          }
          @if (s.published_at) {
            <span class="flex items-center gap-1.5 text-fg-muted">
              <ui-icon name="user-check" [size]="16" />
              {{ ackText() }}
            </span>
          }
          @if (s.source === 'exam' && s.recheck) {
            <span class="flex flex-wrap items-center gap-x-2 gap-y-1 text-fg-muted">
              <ui-icon name="rotate-ccw" [size]="16" />
              {{ recheckText() }}
              @if (s.recheck.pending) {
                <a
                  class="font-medium text-primary-600 hover:underline"
                  routerLink="/exams/rechecks"
                  [queryParams]="{ exam: s.id }"
                  >{{ s.recheck.pending }} to decide</a
                >
              }
              @if (canManage && (s.status === 'computed' || s.status === 'published')) {
                <button uiButton variant="ghost" size="sm" (click)="editRecheck()">
                  {{ s.recheck.until ? 'Change' : 'Offer rechecks' }}
                </button>
              }
            </span>
          }
        </div>

        <ui-tabs [tabs]="tabs()" [active]="tab()" (activeChange)="pick($event)" class="mb-4" />

        @switch (tab()) {
          @case ('students') {
            <ui-card flush>
              <div
                class="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3 sm:px-5"
              >
                <div class="w-40 shrink-0">
                  <select
                    uiSelect
                    aria-label="Class"
                    [ngModel]="classId()"
                    (ngModelChange)="classId.set($event); sectionId.set(''); load()"
                  >
                    <option value="">All classes</option>
                    @for (c of s.classes; track c.id) {
                      <option [value]="c.id">{{ c.name }}</option>
                    }
                  </select>
                </div>
                @if (classId()) {
                  <div class="w-36 shrink-0">
                    <select
                      uiSelect
                      aria-label="Section"
                      [ngModel]="sectionId()"
                      (ngModelChange)="sectionId.set($event); load()"
                    >
                      <option value="">All sections</option>
                      @for (x of sectionsOf(s); track x.id) {
                        <option [value]="x.id">Section {{ x.name }}</option>
                      }
                    </select>
                  </div>
                }
                <span class="flex-1"></span>
                @if (s.results.length && s.status !== 'locked') {
                  <button
                    uiButton
                    variant="outline"
                    size="sm"
                    icon="message-square"
                    *hasPermission="remark"
                    (click)="writeRemarks()"
                  >
                    Write remarks
                  </button>
                }
                @if (sectionId()) {
                  <button
                    uiButton
                    variant="outline"
                    size="sm"
                    icon="download"
                    [loading]="downloading()"
                    (click)="downloadSection()"
                  >
                    Report cards PDF
                  </button>
                }
              </div>
              @if (!s.results.length) {
                <ui-empty-state
                  icon="users"
                  title="No students"
                  description="No results for this class or section."
                />
              } @else {
                <div class="overflow-x-auto">
                  <table class="w-full min-w-[46rem] text-sm">
                    <caption class="sr-only">
                      Student results
                    </caption>
                    <thead>
                      <tr class="border-b border-border text-left text-xs text-fg-muted">
                        <th scope="col" class="px-4 py-2 font-medium sm:pl-5">Student</th>
                        <th scope="col" class="px-2 py-2 font-medium">Class</th>
                        <th scope="col" class="px-2 py-2 text-right font-medium">Marks</th>
                        <th scope="col" class="px-2 py-2 text-right font-medium">%</th>
                        <th scope="col" class="px-2 py-2 font-medium">
                          {{ hasGpa() ? 'GPA' : 'Grade' }}
                        </th>
                        <th scope="col" class="px-2 py-2 font-medium">Result</th>
                        <th scope="col" class="px-2 py-2 text-right font-medium">Section</th>
                        <th scope="col" class="px-4 py-2 text-right font-medium sm:pr-5">Class</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (r of s.results; track r.id) {
                        <tr
                          class="cursor-pointer border-b border-border transition-colors last:border-0 hover:bg-surface-2"
                          (click)="open(r)"
                        >
                          <th scope="row" class="px-4 py-2.5 text-left font-normal sm:pl-5">
                            <button
                              type="button"
                              class="text-left font-medium text-fg hover:underline"
                              (click)="$event.stopPropagation(); open(r)"
                            >
                              {{ r.full_name }}
                            </button>
                            @if (r.acknowledged_at) {
                              <ui-icon
                                name="circle-check"
                                [size]="14"
                                class="ml-1 inline align-[-2px] text-success"
                                aria-label="Acknowledged by a guardian"
                              />
                            }
                            <span class="block text-xs text-fg-muted">
                              Roll {{ r.roll_no || '—' }} · {{ r.admission_no }}
                              @if (r.teacher_remarks) {
                                · has remarks
                              }
                            </span>
                          </th>
                          <td class="px-2 py-2.5 whitespace-nowrap">
                            {{ r.class_name }} {{ r.section_name }}
                          </td>
                          <td class="px-2 py-2.5 text-right whitespace-nowrap tabular-nums">
                            {{ r.total_obtained | number: '1.0-2' }}/{{ r.total_max }}
                          </td>
                          <td class="px-2 py-2.5 text-right font-medium tabular-nums">
                            {{ r.percentage | number: '1.0-2' }}
                          </td>
                          <td class="px-2 py-2.5">
                            {{ r.gpa != null ? (r.gpa | number: '1.2-2') : r.grade || '—' }}
                          </td>
                          <td class="px-2 py-2.5">
                            <ui-badge [tone]="outcome[r.result].tone" dot>{{
                              outcome[r.result].label
                            }}</ui-badge>
                          </td>
                          <td class="px-2 py-2.5 text-right tabular-nums">
                            {{ ordinal(r.section_rank) }}
                          </td>
                          <td class="px-4 py-2.5 text-right tabular-nums sm:pr-5">
                            {{ ordinal(r.class_rank) }}
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              }
            </ui-card>
          }
          @case ('subjects') {
            <ui-card flush>
              @if (!s.subjects.length) {
                <ui-empty-state icon="book-open" title="No marked subjects" description="" />
              } @else {
                <div class="overflow-x-auto">
                  <table class="w-full min-w-[36rem] text-sm">
                    <caption class="sr-only">
                      Subject averages
                    </caption>
                    <thead>
                      <tr class="border-b border-border text-left text-xs text-fg-muted">
                        <th scope="col" class="px-4 py-2 font-medium sm:pl-5">Subject</th>
                        <th scope="col" class="px-2 py-2 text-right font-medium">Students</th>
                        <th scope="col" class="px-2 py-2 font-medium">Average</th>
                        <th scope="col" class="px-2 py-2 text-right font-medium">Highest</th>
                        <th scope="col" class="px-4 py-2 text-right font-medium sm:pr-5">
                          Pass rate
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (x of s.subjects; track x.subject_id) {
                        <tr class="border-b border-border last:border-0">
                          <th scope="row" class="px-4 py-2.5 text-left font-medium text-fg sm:pl-5">
                            {{ x.name }}
                          </th>
                          <td class="px-2 py-2.5 text-right tabular-nums">{{ x.students }}</td>
                          <td class="px-2 py-2.5">
                            <span class="flex items-center gap-2">
                              <span
                                class="h-1.5 w-28 overflow-hidden rounded-full bg-surface-3"
                                aria-hidden="true"
                              >
                                <span
                                  class="block h-full rounded-full bg-primary-600"
                                  [style.width.%]="x.average"
                                ></span>
                              </span>
                              <span class="tabular-nums">{{ x.average | number: '1.0-1' }}%</span>
                            </span>
                          </td>
                          <td class="px-2 py-2.5 text-right tabular-nums">
                            {{ x.highest | number: '1.0-2' }}%
                          </td>
                          <td
                            class="px-4 py-2.5 text-right tabular-nums sm:pr-5"
                            [class.text-danger]="x.pass_rate < 60"
                          >
                            {{ x.pass_rate | number: '1.0-1' }}%
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              }
            </ui-card>
          }
          @case ('promotion') {
            @if (promoError(); as err) {
              <ui-card>
                <ui-empty-state
                  icon="circle-alert"
                  title="Couldn't load suggestions"
                  [description]="err"
                >
                  <button uiButton variant="outline" (click)="loadPromotion()">Try again</button>
                </ui-empty-state>
              </ui-card>
            } @else if (!promotion()) {
              <ui-card><ui-skeleton class="h-64 w-full" /></ui-card>
            } @else {
              <p class="mb-3 flex flex-wrap gap-2 text-sm text-fg-muted">
                @for (k of suggestionKeys; track k) {
                  <ui-badge [tone]="suggestion[k].tone">
                    {{ suggestion[k].label }} · {{ promoCount(k) }}
                  </ui-badge>
                }
                <span class="basis-full">
                  Suggestions only — promote students from the Students module’s promotion step.
                </span>
              </p>
              <ui-card flush>
                <div class="overflow-x-auto">
                  <table class="w-full min-w-[40rem] text-sm">
                    <caption class="sr-only">
                      Promotion suggestions
                    </caption>
                    <thead>
                      <tr class="border-b border-border text-left text-xs text-fg-muted">
                        <th scope="col" class="px-4 py-2 font-medium sm:pl-5">Student</th>
                        <th scope="col" class="px-2 py-2 font-medium">Class</th>
                        <th scope="col" class="px-2 py-2 text-right font-medium">%</th>
                        <th scope="col" class="px-2 py-2 font-medium">Suggestion</th>
                        <th scope="col" class="px-4 py-2 font-medium sm:pr-5">Why</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (p of promotion(); track p.enrollment_id) {
                        <tr class="border-b border-border last:border-0">
                          <th scope="row" class="px-4 py-2.5 text-left font-medium text-fg sm:pl-5">
                            {{ p.full_name }}
                          </th>
                          <td class="px-2 py-2.5 whitespace-nowrap">
                            {{ p.class_name }} {{ p.section_name }}
                          </td>
                          <td class="px-2 py-2.5 text-right tabular-nums">
                            {{ p.percentage | number: '1.0-2' }}
                          </td>
                          <td class="px-2 py-2.5 whitespace-nowrap">
                            <ui-badge [tone]="suggestion[p.suggestion].tone" dot>{{
                              suggestion[p.suggestion].label
                            }}</ui-badge>
                            @if (p.next_class_name) {
                              <span class="ml-1 text-xs text-fg-muted"
                                >→ {{ p.next_class_name }}</span
                              >
                            }
                          </td>
                          <td class="px-4 py-2.5 text-fg-muted sm:pr-5">{{ p.reason }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              </ui-card>
            }
          }
        }
      }
    }
  `,
})
export class ResultsPage {
  /** Exam or aggregation id (route param). */
  readonly id = input.required<string>();
  /** From route data. */
  readonly source = input<'exam' | 'aggregation'>('exam');

  private readonly api = inject(ExamsApi);
  private readonly auth = inject(AuthService);
  private readonly dialogs = inject(DialogService);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly locale = inject(LOCALE_ID);
  private readonly money = new MoneyPipe();
  protected readonly manageResults = MANAGE_RESULTS;
  protected readonly remark = REMARK;
  protected readonly canManage = this.auth.canAny(MANAGE_RESULTS);
  /** The remarks bank, loaded when first needed (null = not loaded). */
  private bank: BankRemark[] | null = null;
  protected readonly action = ACTION;
  protected readonly outcome = OUTCOME;
  protected readonly suggestion = SUGGESTION;
  protected readonly suggestionKeys = Object.keys(SUGGESTION) as Suggestion[];
  protected readonly ordinal = ordinal;

  protected readonly sheet = signal<ResultSheet | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly acting = signal<ResultAction | null>(null);
  protected readonly downloading = signal(false);
  protected readonly classId = signal('');
  protected readonly sectionId = signal('');
  protected readonly tab = signal<Tab>('students');
  protected readonly promotion = signal<PromotionSuggestion[] | null>(null);
  protected readonly promoError = signal<string | null>(null);
  private seq = 0;

  protected readonly ackText = computed(() => {
    const s = this.sheet();
    if (!s) return '';
    const published = s.results.filter((r) => r.published_at).length;
    return ackLine(s.stats.acknowledged ?? 0, published) || 'No published report cards.';
  });

  protected readonly hasGpa = computed(() => !!this.sheet()?.results.some((r) => r.gpa != null));

  protected readonly description = computed(() => {
    const s = this.sheet();
    if (!s) return '';
    const label =
      s.source === 'exam'
        ? EXAM_STATUS[s.status as ExamStatus]?.label
        : AGG_STATUS[s.status as AggregationStatus]?.label;
    const parts = [label ?? s.status];
    if (s.published_at)
      parts.push('published ' + formatDate(s.published_at, 'MMM d, y', this.locale));
    else if (s.computed_at)
      parts.push('computed ' + formatDate(s.computed_at, 'MMM d, y, h:mm a', this.locale));
    return parts.join(' · ');
  });

  protected readonly tabs = computed((): TabItem[] => {
    const s = this.sheet();
    const out: TabItem[] = [
      { id: 'students', label: 'Students', count: s?.results.length },
      { id: 'subjects', label: 'Subjects' },
    ];
    if (s?.source === 'aggregation' && s.status !== 'draft')
      out.push({ id: 'promotion', label: 'Promotion' });
    return out;
  });

  constructor() {
    effect(() => {
      this.id();
      this.source();
      untracked(() => {
        this.classId.set('');
        this.sectionId.set('');
        this.tab.set('students');
        this.promotion.set(null);
        void this.load(true);
      });
    });
  }

  protected sectionsOf(s: ResultSheet) {
    return s.sections.filter((x) => x.class_id === this.classId());
  }

  protected pick(t: string): void {
    this.tab.set(t as Tab);
    if (t === 'promotion' && !this.promotion()) void this.loadPromotion();
  }

  protected promoCount(k: Suggestion): number {
    return (this.promotion() ?? []).filter((p) => p.suggestion === k).length;
  }

  async load(reset = false): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    if (reset) this.sheet.set(null);
    const c = this.classId() || undefined;
    const sec = this.sectionId() || undefined;
    try {
      const s = await firstValueFrom(
        this.source() === 'exam'
          ? this.api.examResults(this.id(), c, sec)
          : this.api.aggregationResults(this.id(), c, sec),
      );
      if (mine === this.seq) this.sheet.set(s);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  async loadPromotion(): Promise<void> {
    this.promoError.set(null);
    this.promotion.set(null);
    try {
      this.promotion.set(await firstValueFrom(this.api.promotion(this.id())));
    } catch (e) {
      const p = toProblem(e);
      this.promoError.set(RESULT_ERRORS[p.code] ?? p.detail ?? 'Something went wrong.');
    }
  }

  protected async act(a: ResultAction): Promise<void> {
    const s = this.sheet()!;
    const meta = ACTION[a];
    if (meta.confirm) {
      const ok = await this.dialogs.confirm({
        title: `${meta.label} ${s.name} results?`,
        message: meta.confirm,
        confirmText: meta.label,
        tone: meta.danger ? 'danger' : 'primary',
      });
      if (!ok) return;
    }
    this.acting.set(a);
    try {
      const run =
        s.source === 'exam' ? this.api.examAction(s.id, a) : this.api.aggregationAction(s.id, a);
      await firstValueFrom(run);
      // Reload with the current filter (actions answer with the whole sheet).
      await this.load();
      this.promotion.set(null);
      if (this.tab() === 'promotion') {
        if (this.tabs().some((t) => t.id === 'promotion')) void this.loadPromotion();
        else this.tab.set('students');
      }
      this.toast.success(DONE[a]);
    } catch (e) {
      const p = toProblem(e);
      this.toast.error(`Couldn't ${meta.label.toLowerCase()}`, RESULT_ERRORS[p.code] ?? p.detail);
    } finally {
      this.acting.set(null);
    }
  }

  /** The remarks bank for suggestions; a role that can't read it writes remarks without them. */
  private async loadBank(): Promise<BankRemark[]> {
    if (!this.bank)
      this.bank = await firstValueFrom(this.api.remarkBank()).catch(() => [] as BankRemark[]);
    return this.bank;
  }

  protected async writeRemarks(): Promise<void> {
    const s = this.sheet()!;
    const bank = await this.loadBank();
    this.drawer
      .open<boolean, RemarksDrawerData, RemarksDrawer>(
        RemarksDrawer,
        {
          results: s.results,
          bank,
          canTeacher: this.auth.canAny(REMARK),
          canPrincipal: this.auth.canAny(MANAGE_RESULTS),
          save: async (rows) => {
            const { updated } = await firstValueFrom(this.api.bulkRemarks(rows));
            await this.load();
            return updated;
          },
        },
        '40rem',
      )
      .closed.subscribe((ok) => ok && this.toast.success('Remarks saved'));
  }

  protected readonly recheckText = computed(() =>
    windowLine(
      this.sheet()?.recheck,
      (m) => this.money.transform(m),
      (d) => formatDate(d, 'MMM d, y', this.locale, 'UTC'),
    ),
  );

  protected editRecheck(): void {
    const s = this.sheet()!;
    this.dialogs
      .open<RecheckWindow, RecheckWindowData, RecheckWindowDialog>(RecheckWindowDialog, {
        window: s.recheck ?? null,
        save: (until, fee) => firstValueFrom(this.api.setRecheckWindow(s.id, until, fee)),
      })
      .closed.subscribe((w) => {
        if (!w) return;
        this.sheet.update((x) => (x ? { ...x, recheck: w } : x));
        this.toast.success(w.until ? 'Recheck window saved' : 'Rechecks closed');
      });
  }

  protected async setIssueDate(v: string): Promise<void> {
    const s = this.sheet()!;
    const date = v || null;
    if (date === (s.report_issue_date ?? null)) return;
    try {
      const out = await firstValueFrom(this.api.setIssueDate(s.source, s.id, date));
      this.sheet.update((x) => (x ? { ...x, report_issue_date: out.issue_date } : x));
      this.toast.success(date ? 'Issue date saved' : 'Issue date cleared');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't save the issue date", RESULT_ERRORS[p.code] ?? p.detail);
    }
  }

  protected async open(r: StudentResult): Promise<void> {
    const s = this.sheet()!;
    const bank = this.auth.canAny(REMARK) ? await this.loadBank() : [];
    const canManage = this.auth.canAny(MANAGE_RESULTS);
    this.drawer
      .open<boolean, ResultDrawerData, ResultDrawer>(
        ResultDrawer,
        {
          result: r,
          canTeacher: this.auth.canAny(REMARK),
          canPrincipal: canManage,
          locked: s.status === 'locked',
          save: async (input) => {
            const saved = await firstValueFrom(this.api.setRemarks(r.id, input));
            this.sheet.update((x) =>
              x ? { ...x, results: x.results.map((y) => (y.id === saved.id ? saved : y)) } : x,
            );
            return saved;
          },
          openCard: (id) => void this.router.navigate(['/exams/report-cards', id]),
          bank,
        },
        '34rem',
      )
      .closed.subscribe((ok) => ok && this.toast.success('Remarks saved'));
  }

  protected async downloadSection(): Promise<void> {
    const s = this.sheet()!;
    this.downloading.set(true);
    try {
      const blob = await firstValueFrom(
        this.api.reportCardPdf(
          s.source === 'exam'
            ? { exam: s.id, section: this.sectionId() }
            : { aggregation: s.id, section: this.sectionId() },
        ),
      );
      saveBlob(blob, `${s.name} report cards.pdf`);
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't download", RESULT_ERRORS[p.code] ?? p.detail);
    } finally {
      this.downloading.set(false);
    }
  }
}
