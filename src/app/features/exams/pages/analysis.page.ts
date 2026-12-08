import { DecimalPipe } from '@angular/common';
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
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import {
  UiBadge,
  UiButton,
  UiCard,
  UiChart,
  UiEmptyState,
  UiIcon,
  UiInput,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
  UiStatCard,
} from '../../../shared/ui';
import {
  type Analysis,
  type AnalysisFilter,
  bucketChart,
  change,
  changeTone,
  gradeChart,
  reportParams,
  sectionsFor,
  signed,
  subjectChart,
  topGrade,
} from '../data-access/analysis.models';
import { ExamsApi } from '../data-access/exams.api';
import { OUTCOME } from '../data-access/results.models';

const token = (name: string) =>
  typeof document === 'undefined'
    ? ''
    : getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** `/exams/:id/analysis` — how an exam went: grades, bands, sections, subjects, teachers, toppers, weak students and a comparison (E6). */
@Component({
  selector: 'app-analysis-page',
  imports: [
    DecimalPipe,
    FormsModule,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiChart,
    UiEmptyState,
    UiIcon,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
    UiStatCard,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let a = data();
    <ui-page-header
      [title]="(a?.name ?? 'Exam') + ' · Analysis'"
      description="How the exam went, by grade, section, subject and teacher."
      [breadcrumbs]="[
        { label: 'Exams', link: '/exams' },
        { label: a?.name ?? '…', link: '/exams/' + id() },
        { label: 'Analysis' },
      ]"
    >
      <span class="flex flex-wrap gap-2">
        <a
          uiButton
          variant="outline"
          size="sm"
          icon="trophy"
          [routerLink]="['/exams', id(), 'results']"
          >Results</a
        >
        <a uiButton variant="ghost" size="sm" icon="chart" routerLink="/reports">More reports</a>
      </span>
    </ui-page-header>

    <div class="mb-4 flex flex-wrap items-end gap-3">
      <label class="flex flex-col gap-1 text-xs font-medium text-fg-muted">
        Class
        <select
          uiSelect
          class="w-full sm:w-40"
          [ngModel]="classId()"
          (ngModelChange)="classId.set($event); sectionId.set('')"
        >
          <option value="">All classes</option>
          @for (c of a?.classes ?? []; track c.id) {
            <option [value]="c.id">{{ c.name }}</option>
          }
        </select>
      </label>
      @if (classId()) {
        <label class="flex flex-col gap-1 text-xs font-medium text-fg-muted">
          Section
          <select
            uiSelect
            class="w-full sm:w-32"
            [ngModel]="sectionId()"
            (ngModelChange)="sectionId.set($event)"
          >
            <option value="">All</option>
            @for (s of sections(); track s.id) {
              <option [value]="s.id">{{ s.name }}</option>
            }
          </select>
        </label>
      }
      <label class="flex flex-col gap-1 text-xs font-medium text-fg-muted">
        Compare with
        <select
          uiSelect
          class="w-full sm:w-64"
          [ngModel]="compareId()"
          (ngModelChange)="compareId.set($event)"
        >
          <option value="">Nothing</option>
          @for (o of a?.compare_options ?? []; track o.id) {
            <option [value]="o.id">{{ o.name }} · {{ o.year_name }}</option>
          }
        </select>
      </label>
      <label class="flex flex-col gap-1 text-xs font-medium text-fg-muted">
        Needs support below
        <span class="flex items-center gap-1.5">
          <input
            uiInput
            type="number"
            min="1"
            max="100"
            class="w-20"
            [ngModel]="weakBelow()"
            (change)="setWeak($any($event.target).value)"
          />
          <span class="text-sm text-fg-muted">%</span>
        </span>
      </label>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the analysis" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!a) {
      <div class="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        @for (i of [1, 2, 3, 4]; track i) {
          <ui-stat-card label="…" loading />
        }
      </div>
      <ui-card><ui-skeleton class="h-72 w-full" /></ui-card>
    } @else if (!a.overview.students) {
      <ui-card>
        <ui-empty-state
          icon="chart"
          title="No results to analyse"
          description="Compute the results of this exam first."
        >
          <a uiButton variant="outline" [routerLink]="['/exams', id(), 'results']">Go to results</a>
        </ui-empty-state>
      </ui-card>
    } @else {
      @let o = a.overview;
      @let c = a.compare;
      <div class="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <ui-stat-card
          label="Students"
          [value]="o.students"
          icon="users"
          [hint]="
            o.passed +
            ' passed · ' +
            o.failed +
            ' failed' +
            (o.compartment ? ' · ' + o.compartment + ' compartment' : '') +
            (o.withheld ? ' · ' + o.withheld + ' withheld' : '')
          "
        />
        <ui-stat-card
          label="Pass rate"
          [value]="(o.pass_rate | number: '1.0-1') + '%'"
          icon="circle-check"
          tone="success"
          [hint]="c ? vs(o.pass_rate, c.previous.pass_rate, c.name) : 'of students with results'"
        />
        <ui-stat-card
          label="Average"
          [value]="(o.average | number: '1.0-1') + '%'"
          icon="chart"
          [hint]="
            c
              ? vs(o.average, c.previous.average, c.name)
              : 'Median ' + (o.median | number: '1.0-1') + '%'
          "
        />
        <ui-stat-card
          label="Highest"
          [value]="(o.highest | number: '1.0-1') + '%'"
          icon="trophy"
          tone="warning"
          [hint]="'Lowest ' + (o.lowest | number: '1.0-1') + '%'"
        />
      </div>

      <div class="mb-4 grid gap-4 lg:grid-cols-2">
        <ui-card>
          <h2 class="text-base font-semibold text-fg">Grades</h2>
          <p class="mb-2 text-sm text-fg-muted">
            @if (busiest(); as g) {
              Most students got {{ g.grade }} ({{ g.students }}).
            }
            Failing grades are shown in red.
          </p>
          <ui-chart [option]="gradeOpt()" [height]="240" />
        </ui-card>
        <ui-card>
          <h2 class="text-base font-semibold text-fg">Percentage bands</h2>
          <p class="mb-2 text-sm text-fg-muted">
            Median {{ o.median | number: '1.0-1' }}% · range {{ o.lowest | number: '1.0-1' }}–{{
              o.highest | number: '1.0-1'
            }}%.
          </p>
          <ui-chart [option]="bucketOpt()" [height]="240" />
        </ui-card>
      </div>

      @if (c) {
        <ui-card class="mb-4">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <h2 class="text-base font-semibold text-fg">Compared with {{ c.name }}</h2>
            <span class="text-xs text-fg-muted">{{ c.year_name }}</span>
          </div>
          <p class="mt-1 text-sm text-fg-muted">
            {{ c.matched }} {{ c.matched === 1 ? 'student sat' : 'students sat' }} both:
            <span class="text-success">{{ c.improved }} improved</span>,
            <span class="text-danger">{{ c.declined }} declined</span>.
          </p>
          <div class="mt-4 grid gap-6 lg:grid-cols-2">
            <div>
              <h3 class="mb-2 text-sm font-medium text-fg">Biggest rises</h3>
              <ul class="divide-y divide-border text-sm">
                @for (m of c.risers; track m.student_id) {
                  <li class="flex items-center gap-3 py-2">
                    <span class="min-w-0 flex-1">
                      <span class="block truncate text-fg">{{ m.full_name }}</span>
                      <span class="block text-xs text-fg-muted"
                        >{{ m.class_name }} {{ m.section_name }} · {{ m.prev_percentage }}% →
                        {{ m.percentage }}%</span
                      >
                    </span>
                    <ui-badge tone="success">{{ signed(m.change) }}</ui-badge>
                  </li>
                } @empty {
                  <li class="py-2 text-fg-muted">Nobody improved.</li>
                }
              </ul>
            </div>
            <div>
              <h3 class="mb-2 text-sm font-medium text-fg">Biggest falls</h3>
              <ul class="divide-y divide-border text-sm">
                @for (m of c.fallers; track m.student_id) {
                  <li class="flex items-center gap-3 py-2">
                    <span class="min-w-0 flex-1">
                      <span class="block truncate text-fg">{{ m.full_name }}</span>
                      <span class="block text-xs text-fg-muted"
                        >{{ m.class_name }} {{ m.section_name }} · {{ m.prev_percentage }}% →
                        {{ m.percentage }}%</span
                      >
                    </span>
                    <ui-badge tone="danger">{{ signed(m.change) }}</ui-badge>
                  </li>
                } @empty {
                  <li class="py-2 text-fg-muted">Nobody declined.</li>
                }
              </ul>
            </div>
          </div>
        </ui-card>
      }

      <ui-card class="mb-4">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h2 class="text-base font-semibold text-fg">Subjects</h2>
          <a
            class="text-xs font-medium text-primary-600 hover:underline"
            routerLink="/reports/exams.subject_toppers"
            [queryParams]="report({ top: 3 })"
            >Export subject toppers</a
          >
        </div>
        <ui-chart class="mt-2" [option]="subjectOpt()" [height]="260" />
        <div class="-mx-5 mt-4 overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="bg-surface-2 text-left text-xs text-fg-muted">
              <tr>
                <th class="px-5 py-2.5 font-medium">Subject</th>
                <th class="px-3 py-2.5 text-right font-medium">Average</th>
                @if (c) {
                  <th class="px-3 py-2.5 text-right font-medium">Change</th>
                }
                <th class="px-3 py-2.5 text-right font-medium">Pass rate</th>
                <th class="px-3 py-2.5 text-right font-medium whitespace-nowrap">Range</th>
                <th class="px-3 py-2.5 text-right font-medium">Absent</th>
                <th class="px-5 py-2.5 font-medium">Top students</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (s of a.subjects; track s.subject_id) {
                @let d = subjectChange(s.subject_id, s.average);
                <tr>
                  <td class="px-5 py-2.5 font-medium text-fg">{{ s.name }}</td>
                  <td class="px-3 py-2.5 text-right tabular-nums">
                    {{ s.average | number: '1.0-1' }}%
                  </td>
                  @if (c) {
                    <td class="px-3 py-2.5 text-right">
                      <ui-badge [tone]="tone(d)">{{ signed(d) }}</ui-badge>
                    </td>
                  }
                  <td class="px-3 py-2.5 text-right tabular-nums">
                    {{ s.pass_rate | number: '1.0-1' }}%
                  </td>
                  <td class="px-3 py-2.5 text-right whitespace-nowrap text-fg-muted tabular-nums">
                    {{ s.lowest | number: '1.0-0' }}–{{ s.highest | number: '1.0-0' }}%
                  </td>
                  <td class="px-3 py-2.5 text-right tabular-nums">{{ s.absent || '—' }}</td>
                  <td class="px-5 py-2.5 text-xs text-fg-muted">
                    @for (t of s.toppers; track t.enrollment_id; let last = $last) {
                      <span class="whitespace-nowrap"
                        >{{ t.rank }}. {{ t.full_name }} ({{
                          t.percentage | number: '1.0-0'
                        }}%)</span
                      >{{ last ? '' : ', ' }}
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </ui-card>

      <div class="mb-4 grid gap-4 lg:grid-cols-2">
        <ui-card flush>
          <div class="flex flex-wrap items-baseline justify-between gap-2 px-5 pt-5 pb-3">
            <h2 class="text-base font-semibold text-fg">Sections</h2>
            <a
              class="text-xs font-medium text-primary-600 hover:underline"
              routerLink="/reports/exams.summary"
              [queryParams]="report()"
              >Export</a
            >
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead class="bg-surface-2 text-left text-xs text-fg-muted">
                <tr>
                  <th class="px-5 py-2.5 font-medium">Section</th>
                  <th class="px-3 py-2.5 text-right font-medium">Students</th>
                  <th class="px-3 py-2.5 text-right font-medium">Pass rate</th>
                  <th class="px-5 py-2.5 text-right font-medium">Average</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-border">
                @for (s of a.sections; track s.class_id + (s.section_id ?? '')) {
                  <tr>
                    <td class="px-5 py-2.5 whitespace-nowrap text-fg">
                      {{ s.class_name }} {{ s.section_name }}
                    </td>
                    <td class="px-3 py-2.5 text-right tabular-nums">{{ s.students }}</td>
                    <td class="px-3 py-2.5 text-right tabular-nums">
                      <span [class.text-danger]="s.pass_rate < o.pass_rate - 10"
                        >{{ s.pass_rate | number: '1.0-1' }}%</span
                      >
                    </td>
                    <td class="px-5 py-2.5 text-right tabular-nums">
                      {{ s.average | number: '1.0-1' }}%
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </ui-card>

        <ui-card flush>
          <div class="flex flex-wrap items-baseline justify-between gap-2 px-5 pt-5 pb-3">
            <h2 class="text-base font-semibold text-fg">Top students</h2>
            <a
              class="text-xs font-medium text-primary-600 hover:underline"
              routerLink="/reports/exams.merit"
              [queryParams]="report({ top: 10 })"
              >Merit list</a
            >
          </div>
          <ol class="divide-y divide-border text-sm">
            @for (t of a.toppers; track t.enrollment_id) {
              <li class="flex items-center gap-3 px-5 py-2.5">
                <span
                  class="flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xs font-semibold text-fg tabular-nums"
                  >{{ t.rank }}</span
                >
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-fg">{{ t.full_name }}</span>
                  <span class="block text-xs text-fg-muted"
                    >{{ t.class_name }} {{ t.section_name }}</span
                  >
                </span>
                <span class="text-sm font-medium text-fg tabular-nums"
                  >{{ t.percentage | number: '1.0-2' }}%</span
                >
                <ui-badge tone="neutral">{{ t.grade }}</ui-badge>
              </li>
            }
          </ol>
        </ui-card>
      </div>

      <ui-card flush class="mb-4">
        <div class="flex flex-wrap items-baseline justify-between gap-2 px-5 pt-5 pb-3">
          <h2 class="text-base font-semibold text-fg">By teacher</h2>
          <a
            class="text-xs font-medium text-primary-600 hover:underline"
            routerLink="/reports/exams.teachers"
            [queryParams]="report()"
            >Export</a
          >
        </div>
        <ul class="divide-y divide-border">
          @for (t of a.teachers; track t.employee_id ?? 'none') {
            @let open = openTeacher() === (t.employee_id ?? 'none');
            <li>
              <button
                type="button"
                class="flex w-full items-center gap-3 px-5 py-3 text-left text-sm hover:bg-surface-2"
                [attr.aria-expanded]="open"
                (click)="openTeacher.set(open ? null : (t.employee_id ?? 'none'))"
              >
                <ui-icon
                  [name]="open ? 'chevron-down' : 'chevron-right'"
                  [size]="16"
                  class="text-fg-subtle"
                />
                <span class="min-w-0 flex-1 truncate" [class.text-fg-muted]="!t.employee_id">{{
                  t.name
                }}</span>
                <span class="hidden text-xs text-fg-muted sm:inline"
                  >{{ t.lines.length }} {{ t.lines.length === 1 ? 'class' : 'classes' }} ·
                  {{ t.students }} marks</span
                >
                <span class="w-20 text-right tabular-nums">{{ t.average | number: '1.0-1' }}%</span>
                <span class="w-24 text-right text-fg-muted tabular-nums"
                  >{{ t.pass_rate | number: '1.0-1' }}% pass</span
                >
              </button>
              @if (open) {
                <div class="overflow-x-auto bg-surface-2/50 px-5 pb-3">
                  <table class="w-full text-xs">
                    <thead class="text-left text-fg-muted">
                      <tr>
                        <th class="py-2 font-medium">Class</th>
                        <th class="py-2 font-medium">Subject</th>
                        <th class="py-2 text-right font-medium">Students</th>
                        <th class="py-2 text-right font-medium">Average</th>
                        <th class="py-2 text-right font-medium">Pass rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (l of t.lines; track l.class_name + l.section_name + l.subject_name) {
                        <tr>
                          <td class="py-1.5 text-fg">{{ l.class_name }} {{ l.section_name }}</td>
                          <td class="py-1.5 text-fg">{{ l.subject_name }}</td>
                          <td class="py-1.5 text-right tabular-nums">{{ l.students }}</td>
                          <td class="py-1.5 text-right tabular-nums">
                            {{ l.average | number: '1.0-1' }}%
                          </td>
                          <td class="py-1.5 text-right tabular-nums">
                            {{ l.pass_rate | number: '1.0-1' }}%
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              }
            </li>
          }
        </ul>
      </ui-card>

      <ui-card flush>
        <div class="flex flex-wrap items-baseline justify-between gap-2 px-5 pt-5 pb-3">
          <div>
            <h2 class="text-base font-semibold text-fg">Students needing support</h2>
            <p class="text-sm text-fg-muted">
              Failed, compartment, or under {{ a.weak_below }}% — {{ a.weak_total }}
              {{ a.weak_total === 1 ? 'student' : 'students' }}.
            </p>
          </div>
          <a
            class="text-xs font-medium text-primary-600 hover:underline"
            routerLink="/reports/exams.weak"
            [queryParams]="report({ below: a.weak_below })"
            >Export</a
          >
        </div>
        @if (!a.weak.length) {
          <p class="px-5 pb-5 text-sm text-fg-muted">Nobody is below the line.</p>
        } @else {
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead class="bg-surface-2 text-left text-xs text-fg-muted">
                <tr>
                  <th class="px-5 py-2.5 font-medium">Student</th>
                  <th class="px-3 py-2.5 text-right font-medium">%</th>
                  <th class="px-3 py-2.5 font-medium">Result</th>
                  <th class="px-3 py-2.5 font-medium">Failed in</th>
                  <th class="px-5 py-2.5 text-right font-medium">Attendance</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-border">
                @for (w of a.weak; track w.result_id) {
                  <tr>
                    <td class="px-5 py-2.5">
                      <a
                        class="font-medium text-fg hover:text-primary-600 hover:underline"
                        [routerLink]="['/exams/report-cards', w.result_id]"
                        >{{ w.full_name }}</a
                      >
                      <span class="block text-xs text-fg-muted"
                        >{{ w.class_name }} {{ w.section_name }} · {{ w.admission_no }}</span
                      >
                    </td>
                    <td class="px-3 py-2.5 text-right tabular-nums">
                      {{ w.percentage | number: '1.0-1' }}
                    </td>
                    <td class="px-3 py-2.5">
                      <ui-badge [tone]="outcome[w.result].tone">{{
                        outcome[w.result].label
                      }}</ui-badge>
                    </td>
                    <td class="px-3 py-2.5 text-xs text-fg-muted">
                      {{ w.failed_subjects.join(', ') || '—' }}
                    </td>
                    <td class="px-5 py-2.5 text-right tabular-nums">
                      {{
                        w.attendance_percent == null
                          ? '—'
                          : (w.attendance_percent | number: '1.0-0') + '%'
                      }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          @if (a.weak_total > a.weak.length) {
            <p class="border-t border-border px-5 py-3 text-xs text-fg-muted">
              Showing the {{ a.weak.length }} weakest; export for the full list.
            </p>
          }
        }
      </ui-card>
    }
  `,
})
export class AnalysisPage {
  readonly id = input.required<string>();
  private readonly api = inject(ExamsApi);

  protected readonly outcome = OUTCOME;
  protected readonly signed = signed;
  protected readonly data = signal<Analysis | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly classId = signal('');
  protected readonly sectionId = signal('');
  protected readonly compareId = signal('');
  protected readonly weakBelow = signal(40);
  protected readonly openTeacher = signal<string | null>(null);
  private seq = 0;

  private readonly filter = computed<AnalysisFilter>(() => ({
    ...(this.classId() ? { class_id: this.classId() } : {}),
    ...(this.sectionId() ? { section_id: this.sectionId() } : {}),
    ...(this.compareId() ? { compare_exam_id: this.compareId() } : {}),
    ...(this.weakBelow() !== 40 ? { weak_below: this.weakBelow() } : {}),
  }));

  protected readonly sections = computed(() => sectionsFor(this.data(), this.classId()));
  protected readonly busiest = computed(() => topGrade(this.data()?.grades ?? []));
  protected readonly gradeOpt = computed(() =>
    gradeChart(this.data()?.grades ?? [], token('--danger')),
  );
  protected readonly bucketOpt = computed(() => bucketChart(this.data()?.buckets ?? []));
  protected readonly subjectOpt = computed(() =>
    subjectChart(this.data()?.subjects ?? [], this.data()?.compare ?? null),
  );

  constructor() {
    effect(() => {
      this.id();
      this.filter();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    try {
      const a = await firstValueFrom(this.api.analysis(this.id(), this.filter()));
      if (mine === this.seq) this.data.set(a);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected setWeak(v: string): void {
    const n = Math.round(Number(v));
    this.weakBelow.set(Number.isFinite(n) && n >= 1 && n <= 100 ? n : 40);
  }

  protected report(extra: Record<string, string | number> = {}) {
    return reportParams(this.id(), this.filter(), extra);
  }

  protected vs(now: number, before: number, name: string): string {
    return `${signed(change(now, before))} pts vs ${name}`;
  }

  protected subjectChange(subjectId: string, now: number): number | null {
    const d = this.data()?.compare?.subjects.find((s) => s.subject_id === subjectId);
    return change(now, d?.prev_average ?? null);
  }

  protected tone(n: number | null) {
    return changeTone(n);
  }
}
