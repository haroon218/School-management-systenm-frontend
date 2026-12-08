import { DatePipe, DecimalPipe } from '@angular/common';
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
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import {
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiPageHeader,
  UiSkeleton,
} from '../../../shared/ui';
import { saveBlob } from '../data-access/download';
import { ExamsApi } from '../data-access/exams.api';
import {
  OUTCOME,
  ordinal,
  type ReportCard,
  RESULT_ERRORS,
  type ResultSubject,
} from '../data-access/results.models';

/** `/exams/report-cards/:resultId` — a student's report card, ready to print or download. */
@Component({
  selector: 'app-report-card-page',
  imports: [
    DatePipe,
    DecimalPipe,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let c = card();
    <ui-page-header
      class="print:hidden"
      title="Report card"
      [description]="c ? c.result.full_name + ' · ' + c.title : ''"
      [breadcrumbs]="[{ label: 'Exams', link: '/exams' }, { label: c?.result?.full_name ?? '…' }]"
    >
      @if (c) {
        <span class="flex gap-2">
          <button
            uiButton
            variant="outline"
            icon="download"
            [loading]="downloading()"
            (click)="download()"
          >
            PDF
          </button>
          <button uiButton icon="printer" (click)="print()">Print</button>
        </span>
      }
    </ui-page-header>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load the report card"
          [description]="err"
        >
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!c) {
      <ui-card><ui-skeleton class="h-[32rem] w-full" /></ui-card>
    } @else {
      @let r = c.result;
      <article
        class="mx-auto max-w-4xl rounded-lg border border-border bg-surface p-6 text-sm text-fg shadow-sm sm:p-8 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none"
        aria-label="Report card"
      >
        <header class="mb-5 border-b-2 border-fg pb-3 text-center">
          <h1 class="text-2xl font-semibold tracking-tight">{{ c.school.name }}</h1>
          <p class="text-xs text-fg-muted">
            {{ c.school.branch }}
            @if (c.school.address) {
              · {{ c.school.address }}
            }
            @if (c.school.phone) {
              · {{ c.school.phone }}
            }
          </p>
          @if (c.school.affiliation) {
            <p class="text-xs text-fg-muted">{{ c.school.affiliation }}</p>
          }
          <h2 class="mt-2 text-base font-semibold">
            {{ c.title }} · {{ c.academic_year_name }}
            @if (c.term_name) {
              · {{ c.term_name }}
            }
          </h2>
          @if (!c.published) {
            <ui-badge tone="warning" class="mt-1">Draft — not published</ui-badge>
          }
        </header>

        <dl class="mb-5 grid gap-x-6 gap-y-1.5 sm:grid-cols-3">
          @for (f of facts(); track f[0]) {
            <div class="flex gap-2">
              <dt class="text-fg-muted">{{ f[0] }}</dt>
              <dd class="font-medium">{{ f[1] }}</dd>
            </div>
          }
        </dl>

        <div class="mb-5 overflow-x-auto">
          <table class="w-full min-w-[32rem] border-collapse">
            <caption class="sr-only">
              Subject marks
            </caption>
            <thead>
              <tr class="bg-surface-2 text-left text-xs">
                <th scope="col" class="border border-border px-2 py-1.5 font-medium">Subject</th>
                @if (c.columns.length) {
                  @for (col of c.columns; track col.exam_id) {
                    <th scope="col" class="border border-border px-2 py-1.5 text-right font-medium">
                      {{ col.name }} ({{ col.weight }}%)
                    </th>
                  }
                  <th scope="col" class="border border-border px-2 py-1.5 text-right font-medium">
                    Weighted %
                  </th>
                } @else {
                  <th scope="col" class="border border-border px-2 py-1.5 text-right font-medium">
                    Max
                  </th>
                  <th scope="col" class="border border-border px-2 py-1.5 text-right font-medium">
                    Pass
                  </th>
                  <th scope="col" class="border border-border px-2 py-1.5 text-right font-medium">
                    Obtained
                  </th>
                  <th scope="col" class="border border-border px-2 py-1.5 text-right font-medium">
                    %
                  </th>
                }
                <th scope="col" class="border border-border px-2 py-1.5 font-medium">Grade</th>
              </tr>
            </thead>
            <tbody>
              @for (s of marked(); track s.subject_id) {
                <tr>
                  <th scope="row" class="border border-border px-2 py-1.5 text-left font-medium">
                    {{ s.subject_name }}
                    @if (s.status !== 'sat') {
                      <span class="font-normal text-fg-muted">({{ statusLabel[s.status] }})</span>
                    }
                  </th>
                  @if (c.columns.length) {
                    @for (v of c.component_scores[s.subject_id] ?? []; track $index) {
                      <td class="border border-border px-2 py-1.5 text-right tabular-nums">
                        {{ v == null ? '—' : (v | number: '1.0-2') }}
                      </td>
                    }
                    <td
                      class="border border-border px-2 py-1.5 text-right tabular-nums"
                      [class.text-danger]="!s.is_pass"
                    >
                      {{ s.percentage == null ? '—' : (s.percentage | number: '1.0-2') }}
                    </td>
                  } @else {
                    <td class="border border-border px-2 py-1.5 text-right tabular-nums">
                      {{ s.max ?? '—' }}
                    </td>
                    <td class="border border-border px-2 py-1.5 text-right tabular-nums">
                      {{ s.pass_marks ?? '—' }}
                    </td>
                    <td
                      class="border border-border px-2 py-1.5 text-right tabular-nums"
                      [class.text-danger]="!s.is_pass"
                    >
                      {{ s.obtained == null ? '—' : (s.obtained | number: '1.0-2') }}
                      @if (s.grace) {
                        <sup class="text-fg-muted" title="Includes grace marks">G</sup>
                      }
                    </td>
                    <td class="border border-border px-2 py-1.5 text-right tabular-nums">
                      {{ s.percentage == null ? '—' : (s.percentage | number: '1.0-2') }}
                    </td>
                  }
                  <td class="border border-border px-2 py-1.5">{{ s.grade || '—' }}</td>
                </tr>
              }
            </tbody>
            @if (!c.columns.length) {
              <tfoot>
                <tr class="bg-surface-2 font-semibold">
                  <td class="border border-border px-2 py-1.5">Total</td>
                  <td class="border border-border px-2 py-1.5 text-right tabular-nums">
                    {{ r.total_max }}
                  </td>
                  <td class="border border-border"></td>
                  <td class="border border-border px-2 py-1.5 text-right tabular-nums">
                    {{ r.total_obtained | number: '1.0-2' }}
                  </td>
                  <td class="border border-border px-2 py-1.5 text-right tabular-nums">
                    {{ r.percentage | number: '1.0-2' }}%
                  </td>
                  <td class="border border-border px-2 py-1.5">{{ r.grade }}</td>
                </tr>
              </tfoot>
            }
          </table>
        </div>

        <dl class="mb-5 grid grid-cols-3 gap-2 sm:grid-cols-6">
          @for (t of summary(); track t[0]) {
            <div class="rounded border border-border px-2 py-1.5 text-center">
              <dt class="text-xs text-fg-muted">{{ t[0] }}</dt>
              <dd class="text-base font-semibold">{{ t[1] }}</dd>
            </div>
          }
        </dl>
        <p class="mb-5">
          <span class="font-medium">Result:</span>
          <ui-badge [tone]="outcome[r.result].tone" dot class="ml-1">{{
            outcome[r.result].label
          }}</ui-badge>
          @if (r.failed_subjects) {
            <span class="ml-1 text-fg-muted">
              ({{ r.failed_subjects }} {{ r.failed_subjects === 1 ? 'subject' : 'subjects' }} below
              pass)</span
            >
          }
          @if (r.outcome_note) {
            <span class="mt-1 block text-sm text-fg-muted">{{ r.outcome_note }}</span>
          }
        </p>

        @if (graded().length || c.co_scholastic.length) {
          <div class="mb-5 grid gap-4 sm:grid-cols-2">
            @if (graded().length) {
              <table class="w-full border-collapse">
                <caption class="sr-only">
                  Graded subjects
                </caption>
                <thead>
                  <tr class="bg-surface-2 text-left text-xs">
                    <th scope="col" class="border border-border px-2 py-1.5 font-medium">
                      Graded subject
                    </th>
                    <th scope="col" class="border border-border px-2 py-1.5 font-medium">Grade</th>
                  </tr>
                </thead>
                <tbody>
                  @for (s of graded(); track s.subject_id) {
                    <tr>
                      <td class="border border-border px-2 py-1.5">{{ s.subject_name }}</td>
                      <td class="border border-border px-2 py-1.5">{{ s.grade || '—' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            }
            @if (c.co_scholastic.length) {
              <table class="w-full border-collapse">
                <caption class="sr-only">
                  Co-scholastic areas
                </caption>
                <thead>
                  <tr class="bg-surface-2 text-left text-xs">
                    <th scope="col" class="border border-border px-2 py-1.5 font-medium">
                      Co-scholastic area
                    </th>
                    <th scope="col" class="border border-border px-2 py-1.5 font-medium">Grade</th>
                  </tr>
                </thead>
                <tbody>
                  @for (x of c.co_scholastic; track x.area) {
                    <tr>
                      <td class="border border-border px-2 py-1.5">{{ x.area }}</td>
                      <td class="border border-border px-2 py-1.5">{{ x.grade }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            }
          </div>
        }

        @for (rm of remarks(); track rm[0]) {
          <div class="mb-3 min-h-14 rounded border border-border px-3 py-2">
            <p class="text-xs text-fg-muted">{{ rm[0] }}</p>
            <p>{{ rm[1] }}</p>
          </div>
        }

        <div class="mt-12 grid grid-cols-3 gap-6 text-center text-xs">
          <div class="border-t border-fg pt-1">
            Class teacher
            @if (c.class_teacher_name) {
              <br />{{ c.class_teacher_name }}
            }
          </div>
          <div class="border-t border-fg pt-1">
            Principal
            @if (c.school.principal_name) {
              <br />{{ c.school.principal_name }}
            }
          </div>
          <div class="border-t border-fg pt-1">Parent / guardian</div>
        </div>
        @if (r.published_at) {
          <p class="mt-6 text-center text-xs text-fg-muted">
            Published {{ r.published_at | date: 'MMM d, y' }}
          </p>
        }
      </article>
    }
  `,
})
export class ReportCardPage {
  readonly resultId = input.required<string>();

  private readonly api = inject(ExamsApi);
  private readonly toast = inject(ToastService);
  protected readonly outcome = OUTCOME;
  protected readonly statusLabel = {
    sat: '',
    absent: 'absent',
    exempt: 'exempt',
    missing: 'no mark',
  };
  protected readonly card = signal<ReportCard | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly downloading = signal(false);
  private seq = 0;

  protected readonly marked = computed(
    () => this.card()?.result.subjects.filter((s) => s.mode === 'marks') ?? ([] as ResultSubject[]),
  );
  protected readonly graded = computed(
    () => this.card()?.result.subjects.filter((s) => s.mode === 'grade') ?? ([] as ResultSubject[]),
  );

  protected readonly facts = computed((): [string, string][] => {
    const c = this.card();
    if (!c) return [];
    const r = c.result;
    return [
      ['Name', r.full_name],
      ['Admission no.', r.admission_no],
      ['Roll no.', r.roll_no || '—'],
      ['Class', r.class_name + (r.section_name ? ' · ' + r.section_name : '')],
      ['Guardian', c.guardian_name || '—'],
      ['Date of birth', c.dob ?? '—'],
    ];
  });

  protected readonly summary = computed((): [string, string][] => {
    const r = this.card()?.result;
    if (!r) return [];
    const pct = (n: number | null) => (n == null ? '—' : `${Math.round(n * 100) / 100}%`);
    return [
      ['Percentage', pct(r.percentage)],
      ['Grade', r.grade || '—'],
      r.gpa != null ? ['GPA', r.gpa.toFixed(2)] : ['Result', OUTCOME[r.result].label],
      ['Section position', ordinal(r.section_rank)],
      ['Class position', ordinal(r.class_rank)],
      ['Attendance', pct(r.attendance_percent)],
    ];
  });

  protected readonly remarks = computed((): [string, string][] => {
    const r = this.card()?.result;
    return r
      ? [
          ['Class teacher’s remarks', r.teacher_remarks],
          ['Principal’s remarks', r.principal_remarks],
        ]
      : [];
  });

  constructor() {
    effect(() => {
      this.resultId();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.card.set(null);
    try {
      const c = await firstValueFrom(this.api.reportCard(this.resultId()));
      if (mine !== this.seq) return;
      this.card.set(c);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected print(): void {
    window.print();
  }

  protected async download(): Promise<void> {
    const c = this.card()!;
    this.downloading.set(true);
    try {
      const blob = await firstValueFrom(this.api.reportCardPdf({ result: this.resultId() }));
      saveBlob(blob, `${c.result.full_name} - ${c.title}.pdf`);
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't download the PDF", RESULT_ERRORS[p.code] ?? p.detail);
    } finally {
      this.downloading.set(false);
    }
  }
}
