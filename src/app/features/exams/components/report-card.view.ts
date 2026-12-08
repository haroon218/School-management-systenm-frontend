import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { UiBadge } from '../../../shared/ui';
import { BUILTIN_LAYOUT, sectionsOf } from '../data-access/cards.models';
import {
  OUTCOME,
  ordinal,
  type ReportCard,
  type ResultSubject,
} from '../data-access/results.models';

const CELL = 'border border-border px-2 py-1.5';

/** A report card as it prints: header, student details, then the layout's blocks in order (E7). */
@Component({
  selector: 'app-report-card-view',
  imports: [DatePipe, DecimalPipe, UiBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let c = card();
    @let r = c.result;
    @let l = layout();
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
          {{ l.heading || c.title }} · {{ c.academic_year_name }}
          @if (c.term_name) {
            · {{ c.term_name }}
          }
        </h2>
        @if (c.issued_on) {
          <p class="text-xs text-fg-muted">Issued on {{ c.issued_on | date: 'd MMMM y' }}</p>
        }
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

      @for (b of sections(); track b) {
        @switch (b) {
          @case ('marks') {
            <div class="mb-5 overflow-x-auto">
              <table class="w-full min-w-[32rem] border-collapse">
                <caption class="sr-only">
                  Subject marks
                </caption>
                <thead>
                  <tr class="bg-surface-2 text-left text-xs">
                    <th scope="col" [class]="cell + ' font-medium'">Subject</th>
                    @if (c.columns.length) {
                      @for (col of c.columns; track col.exam_id) {
                        <th scope="col" [class]="cell + ' text-right font-medium'">
                          {{ col.name }} ({{ col.weight }}%)
                        </th>
                      }
                      <th scope="col" [class]="cell + ' text-right font-medium'">Weighted %</th>
                    } @else {
                      <th scope="col" [class]="cell + ' text-right font-medium'">Max</th>
                      <th scope="col" [class]="cell + ' text-right font-medium'">Pass</th>
                      <th scope="col" [class]="cell + ' text-right font-medium'">Obtained</th>
                      <th scope="col" [class]="cell + ' text-right font-medium'">%</th>
                    }
                    <th scope="col" [class]="cell + ' font-medium'">Grade</th>
                  </tr>
                </thead>
                <tbody>
                  @for (s of marked(); track s.subject_id) {
                    <tr>
                      <th scope="row" [class]="cell + ' text-left font-medium'">
                        {{ s.subject_name }}
                        @if (s.status !== 'sat') {
                          <span class="font-normal text-fg-muted"
                            >({{ statusLabel[s.status] }})</span
                          >
                        }
                      </th>
                      @if (c.columns.length) {
                        @for (v of c.component_scores[s.subject_id] ?? []; track $index) {
                          <td [class]="cell + ' text-right tabular-nums'">
                            {{ v == null ? '—' : (v | number: '1.0-2') }}
                          </td>
                        }
                        <td
                          [class]="cell + ' text-right tabular-nums'"
                          [class.text-danger]="!s.is_pass"
                        >
                          {{ s.percentage == null ? '—' : (s.percentage | number: '1.0-2') }}
                        </td>
                      } @else {
                        <td [class]="cell + ' text-right tabular-nums'">{{ s.max ?? '—' }}</td>
                        <td [class]="cell + ' text-right tabular-nums'">
                          {{ s.pass_marks ?? '—' }}
                        </td>
                        <td
                          [class]="cell + ' text-right tabular-nums'"
                          [class.text-danger]="!s.is_pass"
                        >
                          {{ s.obtained == null ? '—' : (s.obtained | number: '1.0-2') }}
                          @if (s.grace) {
                            <sup class="text-fg-muted" title="Includes grace marks">G</sup>
                          }
                        </td>
                        <td [class]="cell + ' text-right tabular-nums'">
                          {{ s.percentage == null ? '—' : (s.percentage | number: '1.0-2') }}
                        </td>
                      }
                      <td [class]="cell">{{ s.grade || '—' }}</td>
                    </tr>
                  }
                </tbody>
                @if (!c.columns.length) {
                  <tfoot>
                    <tr class="bg-surface-2 font-semibold">
                      <td [class]="cell">Total</td>
                      <td [class]="cell + ' text-right tabular-nums'">{{ r.total_max }}</td>
                      <td class="border border-border"></td>
                      <td [class]="cell + ' text-right tabular-nums'">
                        {{ r.total_obtained | number: '1.0-2' }}
                      </td>
                      <td [class]="cell + ' text-right tabular-nums'">
                        {{ r.percentage | number: '1.0-2' }}%
                      </td>
                      <td [class]="cell">{{ r.grade }}</td>
                    </tr>
                  </tfoot>
                }
              </table>
            </div>
          }
          @case ('summary') {
            <dl
              class="mb-3 grid auto-cols-fr grid-flow-row grid-cols-3 gap-2 sm:grid-flow-col sm:grid-cols-none"
            >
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
                  ({{ r.failed_subjects }}
                  {{ r.failed_subjects === 1 ? 'subject' : 'subjects' }} below pass)</span
                >
              }
              @if (r.outcome_note) {
                <span class="mt-1 block text-sm text-fg-muted">{{ r.outcome_note }}</span>
              }
            </p>
          }
          @case ('graph') {
            @if (bars().length) {
              <figure class="mb-5">
                <figcaption class="mb-2 text-xs font-medium text-fg-muted">
                  Subject performance
                </figcaption>
                <ul class="space-y-1.5">
                  @for (s of bars(); track s.subject_id) {
                    <li class="grid grid-cols-[8rem_1fr_3.5rem] items-center gap-2 text-xs">
                      <span class="truncate">{{ s.subject_name }}</span>
                      <span class="h-3 rounded-sm bg-surface-2" aria-hidden="true">
                        <span
                          class="block h-3 rounded-sm"
                          [class]="s.is_pass ? 'bg-primary-600' : 'bg-danger'"
                          [style.width.%]="s.percentage"
                        ></span>
                      </span>
                      <span class="text-right tabular-nums" [class.text-danger]="!s.is_pass">
                        {{ s.percentage | number: '1.0-2' }}%
                      </span>
                    </li>
                  }
                </ul>
              </figure>
            }
          }
          @case ('graded') {
            @if (graded().length) {
              <table class="mb-5 w-full border-collapse sm:w-[49%]">
                <caption class="sr-only">
                  Graded subjects
                </caption>
                <thead>
                  <tr class="bg-surface-2 text-left text-xs">
                    <th scope="col" [class]="cell + ' font-medium'">Graded subject</th>
                    <th scope="col" [class]="cell + ' font-medium'">Grade</th>
                  </tr>
                </thead>
                <tbody>
                  @for (s of graded(); track s.subject_id) {
                    <tr>
                      <td [class]="cell">{{ s.subject_name }}</td>
                      <td [class]="cell">{{ s.grade || '—' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            }
          }
          @case ('co_scholastic') {
            @if (c.co_scholastic.length) {
              <table class="mb-5 w-full border-collapse sm:w-[49%]">
                <caption class="sr-only">
                  Co-scholastic areas
                </caption>
                <thead>
                  <tr class="bg-surface-2 text-left text-xs">
                    <th scope="col" [class]="cell + ' font-medium'">Co-scholastic area</th>
                    <th scope="col" [class]="cell + ' font-medium'">Grade</th>
                  </tr>
                </thead>
                <tbody>
                  @for (x of c.co_scholastic; track x.area) {
                    <tr>
                      <td [class]="cell">{{ x.area }}</td>
                      <td [class]="cell">{{ x.grade }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            }
          }
          @case ('achievements') {
            @if (c.achievements?.length) {
              <table class="mb-5 w-full border-collapse">
                <caption class="sr-only">
                  Achievements
                </caption>
                <thead>
                  <tr class="bg-surface-2 text-left text-xs">
                    <th scope="col" [class]="cell + ' font-medium'">Achievement</th>
                    <th scope="col" [class]="cell + ' font-medium'">Level</th>
                    <th scope="col" [class]="cell + ' font-medium'">Position</th>
                    <th scope="col" [class]="cell + ' font-medium'">Date</th>
                  </tr>
                </thead>
                <tbody>
                  @for (a of c.achievements; track $index) {
                    <tr>
                      <td [class]="cell">{{ a.title }}</td>
                      <td [class]="cell">{{ a.level }}</td>
                      <td [class]="cell">{{ a.position || '—' }}</td>
                      <td [class]="cell">{{ a.achieved_on | date: 'd MMM y' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            }
          }
          @case ('remarks') {
            @for (rm of remarks(); track rm[0]) {
              <div class="mb-3 min-h-14 rounded border border-border px-3 py-2">
                <p class="text-xs text-fg-muted">{{ rm[0] }}</p>
                <p>{{ rm[1] }}</p>
              </div>
            }
          }
          @case ('grade_key') {
            @if (c.grade_key?.length) {
              <div class="mb-5 rounded border border-border px-3 py-2 text-xs">
                <p class="mb-1 font-medium text-fg-muted">Grade key</p>
                <p class="flex flex-wrap gap-x-4 gap-y-1">
                  @for (g of c.grade_key; track g.grade) {
                    <span>
                      <b>{{ g.grade }}</b> {{ g.min_percent }}–{{ g.max_percent }}%
                      @if (g.remark) {
                        <span class="text-fg-muted">({{ g.remark }})</span>
                      }
                    </span>
                  }
                </p>
              </div>
            }
          }
          @case ('signatures') {
            <div
              class="mt-12 grid gap-6 text-center text-xs"
              [style.grid-template-columns]="'repeat(' + (l.signatures.length || 1) + ', 1fr)'"
            >
              @for (s of l.signatures; track $index) {
                <div class="border-t border-fg pt-1">
                  {{ s }}
                  @if (signer(s); as name) {
                    <br />{{ name }}
                  }
                </div>
              }
            </div>
          }
        }
      }
      @if (l.footer_note) {
        <p class="mt-6 text-center text-xs text-fg-muted">{{ l.footer_note }}</p>
      }
    </article>
  `,
})
export class ReportCardView {
  readonly card = input.required<ReportCard>();

  protected readonly cell = CELL;
  protected readonly outcome = OUTCOME;
  protected readonly statusLabel = {
    sat: '',
    absent: 'absent',
    exempt: 'exempt',
    missing: 'no mark',
  };

  protected readonly layout = computed(() => {
    const l = this.card().layout;
    return l?.blocks.length ? l : BUILTIN_LAYOUT;
  });
  protected readonly sections = computed(() => sectionsOf(this.layout().blocks));

  protected readonly marked = computed(() =>
    this.card().result.subjects.filter((s) => s.mode === 'marks'),
  );
  protected readonly graded = computed(() =>
    this.card().result.subjects.filter((s) => s.mode === 'grade'),
  );
  protected readonly bars = computed(
    () =>
      this.marked().filter((s) => s.percentage != null) as (ResultSubject & {
        percentage: number;
      })[],
  );

  protected readonly facts = computed((): [string, string][] => {
    const c = this.card();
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
    const r = this.card().result;
    const blocks = this.layout().blocks;
    const pct = (n: number | null) => (n == null ? '—' : `${Math.round(n * 100) / 100}%`);
    const out: [string, string][] = [
      ['Percentage', pct(r.percentage)],
      ['Grade', r.grade || '—'],
      r.gpa != null ? ['GPA', r.gpa.toFixed(2)] : ['Result', OUTCOME[r.result].label],
    ];
    if (blocks.includes('rank'))
      out.push(
        ['Section position', ordinal(r.section_rank)],
        ['Class position', ordinal(r.class_rank)],
      );
    if (blocks.includes('attendance')) out.push(['Attendance', pct(r.attendance_percent)]);
    return out;
  });

  protected readonly remarks = computed((): [string, string][] => {
    const r = this.card().result;
    return [
      ['Class teacher’s remarks', r.teacher_remarks],
      ['Principal’s remarks', r.principal_remarks],
    ];
  });

  /** The name printed under a signature label, where the card knows it. */
  protected signer(label: string): string {
    const c = this.card();
    switch (label.trim().toLowerCase()) {
      case 'class teacher':
        return c.class_teacher_name;
      case 'principal':
      case 'head teacher':
      case 'headmaster':
      case 'headmistress':
        return c.school.principal_name;
      default:
        return '';
    }
  }
}
