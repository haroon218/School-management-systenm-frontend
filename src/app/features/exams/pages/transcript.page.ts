import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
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
import {
  BASIS,
  gpaText,
  KIND_TONE,
  pct,
  type Transcript,
  type TranscriptBasis,
} from '../data-access/cumulative.models';
import { saveBlob } from '../data-access/download';
import { ExamsApi } from '../data-access/exams.api';
import { OUTCOME, RESULT_ERRORS, type ResultSubject } from '../data-access/results.models';

const KIND_LABEL: Record<TranscriptBasis, string> = {
  exam: 'Exam',
  term: 'Term',
  year: 'Year',
  other: 'Combined',
};

/** `/exams/transcripts/:studentId` — a student's results across years with cumulative % and CGPA (E10). */
@Component({
  selector: 'app-transcript-page',
  imports: [DatePipe, UiBadge, UiButton, UiCard, UiEmptyState, UiPageHeader, UiSkeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let t = transcript();
    <ui-page-header
      class="print:hidden"
      title="Transcript"
      [description]="t ? t.student.full_name + ' · ' + t.student.admission_no : ''"
      [breadcrumbs]="[
        { label: 'Exams', link: '/exams' },
        { label: 'Cumulative standings', link: '/exams/cumulative' },
        { label: t?.student?.full_name ?? '…' },
      ]"
    >
      @if (t) {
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
          title="Couldn't load the transcript"
          [description]="err"
        >
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!t) {
      <ui-card><ui-skeleton class="h-72 w-full" /></ui-card>
    } @else {
      <div class="flex flex-col gap-4">
        <ui-card>
          <div class="flex flex-wrap items-start justify-between gap-4">
            <div class="min-w-0">
              <p class="text-xs text-fg-muted">{{ t.school }}</p>
              <h2 class="text-lg font-semibold text-fg">{{ t.student.full_name }}</h2>
              <p class="text-sm text-fg-muted">
                {{ t.student.admission_no }}
                @if (t.student.class_name) {
                  · {{ t.student.class_name }} {{ t.student.section_name }}
                }
                @if (t.student.roll_no) {
                  · Roll {{ t.student.roll_no }}
                }
              </p>
            </div>
            <dl class="grid grid-cols-3 gap-x-6 gap-y-1 text-right">
              <dt class="text-xs text-fg-muted">Years</dt>
              <dt class="text-xs text-fg-muted">Cumulative</dt>
              <dt class="text-xs text-fg-muted">CGPA</dt>
              <dd class="text-lg font-semibold tabular-nums text-fg">{{ t.years.length }}</dd>
              <dd class="text-lg font-semibold tabular-nums text-fg" data-testid="cum-pct">
                {{ pct(t.cumulative_percentage) }}
              </dd>
              <dd class="text-lg font-semibold tabular-nums text-fg" data-testid="cgpa">
                {{ gpa(t.cgpa) }}
              </dd>
            </dl>
          </div>
        </ui-card>

        @if (!t.years.length) {
          <ui-card>
            <ui-empty-state
              icon="trophy"
              title="No published results yet"
              description="Results appear here once a school publishes them."
            />
          </ui-card>
        }

        @for (y of reversed(); track y.year_id) {
          <ui-card flush>
            <div
              class="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 sm:px-5"
            >
              <div>
                <h3 class="font-semibold text-fg">{{ y.year_name }}</h3>
                <p class="text-xs text-fg-muted">
                  {{ y.class_name }} {{ y.section_name }} · {{ basis[y.basis] }}
                </p>
              </div>
              <div class="flex flex-wrap items-center gap-3 text-sm">
                @if (y.outcome) {
                  <ui-badge [tone]="outcome[y.outcome].tone" dot>{{
                    outcome[y.outcome].label
                  }}</ui-badge>
                }
                <span class="tabular-nums text-fg">
                  <span class="text-fg-muted">Year</span> {{ pct(y.percentage) }}
                  @if (y.gpa != null) {
                    · GPA {{ gpa(y.gpa) }}
                  }
                </span>
                <span class="tabular-nums text-fg-muted">
                  Cumulative {{ pct(y.cumulative_percentage) }}
                  @if (y.cgpa != null) {
                    · CGPA {{ gpa(y.cgpa) }}
                  }
                </span>
              </div>
            </div>

            <div class="overflow-x-auto">
              <table class="w-full text-sm">
                <caption class="sr-only">
                  Results in
                  {{
                    y.year_name
                  }}
                </caption>
                <thead class="bg-surface-2 text-left text-xs text-fg-muted">
                  <tr>
                    <th scope="col" class="px-4 py-2 font-medium sm:px-5">Result</th>
                    <th scope="col" class="px-3 py-2 text-right font-medium">Marks</th>
                    <th scope="col" class="px-3 py-2 text-right font-medium">%</th>
                    <th scope="col" class="px-3 py-2 font-medium">Grade</th>
                    <th scope="col" class="px-3 py-2 text-right font-medium">Rank</th>
                    <th scope="col" class="px-4 py-2 font-medium sm:px-5">Outcome</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-border">
                  @for (r of y.results; track r.id) {
                    <tr>
                      <td class="px-4 py-2 sm:px-5">
                        <span class="text-fg">{{ r.title }}</span>
                        <ui-badge class="ml-2" [tone]="kindTone[r.kind]">{{
                          kindLabel[r.kind]
                        }}</ui-badge>
                        @if (r.published_at) {
                          <span class="block text-xs text-fg-muted">
                            Published {{ r.published_at | date: 'MMM d, y' }}
                          </span>
                        }
                      </td>
                      <td class="px-3 py-2 text-right tabular-nums text-fg-muted">
                        {{ r.total_obtained }} / {{ r.total_max }}
                      </td>
                      <td class="px-3 py-2 text-right tabular-nums text-fg">{{ r.percentage }}</td>
                      <td class="px-3 py-2 text-fg">
                        {{ r.grade || '—' }}
                        @if (r.gpa != null) {
                          <span class="text-xs text-fg-muted">({{ gpa(r.gpa) }})</span>
                        }
                      </td>
                      <td class="px-3 py-2 text-right tabular-nums text-fg-muted">
                        {{ r.section_rank ?? '—' }}
                      </td>
                      <td class="px-4 py-2 sm:px-5">
                        <ui-badge [tone]="outcome[r.result].tone">{{
                          outcome[r.result].label
                        }}</ui-badge>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>

            @if (y.subjects.length) {
              <details class="border-t border-border px-4 py-3 sm:px-5">
                <summary class="cursor-pointer text-sm font-medium text-fg">
                  Subjects in {{ y.subjects_from }}
                </summary>
                <ul class="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                  @for (s of y.subjects; track s.subject_id) {
                    <li class="flex justify-between gap-3">
                      <span class="text-fg">{{ s.subject_name }}</span>
                      <span class="tabular-nums text-fg-muted">{{ subjectText(s) }}</span>
                    </li>
                  }
                </ul>
              </details>
            }
          </ui-card>
        }

        <p class="text-xs text-fg-muted">
          Each year counts once: its year result, else the average of its term results, else of its
          other combined results, else of its exams. Cumulative figures weigh every year equally. A
          CGPA shows only when every year has a GPA.
        </p>
      </div>
    }
  `,
})
export class TranscriptPage {
  private readonly api = inject(ExamsApi);
  private readonly toast = inject(ToastService);
  readonly studentId = input.required<string>();

  protected readonly basis = BASIS;
  protected readonly outcome = OUTCOME;
  protected readonly kindTone = KIND_TONE;
  protected readonly kindLabel = KIND_LABEL;
  protected readonly pct = pct;
  protected readonly gpa = gpaText;
  protected readonly transcript = signal<Transcript | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly downloading = signal(false);
  private seq = 0;

  constructor() {
    effect(() => {
      this.studentId();
      untracked(() => void this.load());
    });
  }

  /** Latest year first. */
  protected reversed() {
    return [...(this.transcript()?.years ?? [])].reverse();
  }

  protected subjectText(s: ResultSubject): string {
    if (s.status === 'absent') return 'Absent';
    if (s.status === 'exempt') return 'Exempt';
    if (s.mode === 'grade' || s.obtained == null) return s.grade || '—';
    return `${s.obtained} / ${s.max}${s.grade ? ' · ' + s.grade : ''}`;
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.transcript.set(null);
    try {
      const t = await firstValueFrom(this.api.transcript(this.studentId()));
      if (mine === this.seq) this.transcript.set(t);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected print(): void {
    window.print();
  }

  protected async download(): Promise<void> {
    const t = this.transcript()!;
    this.downloading.set(true);
    try {
      const blob = await firstValueFrom(this.api.transcriptPdf(this.studentId()));
      saveBlob(blob, `${t.student.full_name} - Transcript.pdf`);
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't download the PDF", RESULT_ERRORS[p.code] ?? p.detail);
    } finally {
      this.downloading.set(false);
    }
  }
}
