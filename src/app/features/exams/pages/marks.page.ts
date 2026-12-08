import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import {
  DialogService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiIcon,
  UiPageHeader,
  UiSkeleton,
} from '../../../shared/ui';
import { ReturnDialog } from '../components/return.dialog';
import { ExamsApi } from '../data-access/exams.api';
import {
  ABSENCE_REASONS,
  type AbsenceReason,
  cents,
  EDIT_BLOCK_TEXT,
  entryComplete,
  entryError,
  entryTotal,
  EXAM_ERRORS,
  gradeFor,
  type MarkEntry,
  type MarkSheet,
  percent,
  sameEntry,
  SHEET_STATUS,
} from '../data-access/exams.models';

/** A grid column: total marks, one component, or the grade (graded subjects). */
interface Col {
  key: string;
  label: string;
  max?: number;
}

/** A row's absent/exempt flags and, when absent, why. */
interface Flags {
  a: boolean;
  e: boolean;
  why?: AbsenceReason;
}

const AUTOSAVE_MS = 2500;

/** `/exams/papers/:paperId/sections/:sectionId` — the mark sheet: type marks, move with ↑/↓/Enter, save, submit. */
@Component({
  selector: 'app-marks-page',
  imports: [
    DatePipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let s = sheet();
    <ui-page-header
      [title]="
        s ? s.paper.subject_name + ' · ' + s.paper.class_name + ' ' + s.section.name : 'Mark sheet'
      "
      [description]="
        s ? s.exam.name + (s.paper.date ? ' · ' + (s.paper.date | date: 'EEE, MMM d') : '') : ''
      "
      [breadcrumbs]="[
        { label: 'Exams', link: '/exams' },
        { label: s?.exam?.name ?? '…', link: s ? '/exams/' + s.exam.id : undefined },
        { label: 'Marks' },
      ]"
    />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load the mark sheet"
          [description]="err"
        >
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!s) {
      <ui-card><ui-skeleton class="h-96 w-full" /></ui-card>
    } @else {
      @if (s.returned_reason && s.status === 'draft') {
        <p
          class="mb-3 flex items-start gap-2 rounded-lg border border-warning/40 bg-warning-soft px-4 py-3 text-sm text-fg"
          role="status"
        >
          <ui-icon name="rotate-ccw" [size]="16" class="mt-0.5 shrink-0" />
          <span><strong class="font-medium">Returned:</strong> {{ s.returned_reason }}</span>
        </p>
      }
      @if (s.edit_block) {
        <p
          class="mb-3 flex items-center gap-2 rounded-lg border border-border bg-surface-2 px-4 py-3 text-sm text-fg-muted"
          role="status"
        >
          <ui-icon name="info" [size]="16" class="shrink-0" />
          {{ blockText[s.edit_block] }}
        </p>
      }

      <ui-card flush>
        <div
          class="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-3 sm:px-5"
        >
          <div class="min-w-0 flex-1">
            <p class="text-sm font-medium text-fg">
              {{ s.students.length }} {{ s.students.length === 1 ? 'student' : 'students' }}
              <ui-badge [tone]="sheetStatus[s.status].tone" dot class="ml-1">{{
                sheetStatus[s.status].label
              }}</ui-badge>
            </p>
            <p class="text-xs text-fg-muted">
              @if (graded()) {
                Graded subject — pick a grade from {{ s.grades.length }} on the scale.
              } @else {
                Out of {{ s.paper.max_marks }}, pass at {{ s.paper.pass_marks }}.
                @if (s.paper.components.length) {
                  Enter each part; the total is added up.
                }
              }
              Type <kbd class="rounded border border-border px-1">A</kbd> for absent,
              <kbd class="rounded border border-border px-1">E</kbd> for exempt; ↑/↓ or Enter moves.
            </p>
          </div>
          @if (s.status !== 'draft') {
            <p class="text-xs text-fg-muted">
              Submitted by {{ s.submitted_by_name || 'staff' }}
              @if (s.submitted_at) {
                · {{ s.submitted_at | date: 'MMM d, h:mm a' }}
              }
              @if (s.status === 'approved') {
                <br />Approved by {{ s.approved_by_name || 'staff' }}
              }
            </p>
          }
        </div>
        @if (!s.students.length) {
          <ui-empty-state
            icon="users"
            title="No students sit this paper"
            description="Students enrolled in the section (and, for optional subjects, who chose it) appear here."
          />
        } @else {
          <div class="overflow-x-auto">
            <table class="w-full min-w-[40rem] text-sm" (keydown)="nav($event)">
              <caption class="sr-only">
                Marks for
                {{
                  s.paper.subject_name
                }}
              </caption>
              <thead>
                <tr class="border-b border-border text-left text-xs text-fg-muted">
                  <th scope="col" class="w-12 px-4 py-2 font-medium sm:pl-5">Roll</th>
                  <th scope="col" class="px-2 py-2 font-medium">Student</th>
                  @for (c of cols(); track c.key) {
                    <th scope="col" class="w-28 px-2 py-2 font-medium">
                      {{ c.label }}
                      @if (c.max != null) {
                        <span class="font-normal">/ {{ c.max }}</span>
                      }
                    </th>
                  }
                  @if (!graded()) {
                    @if (s.paper.components.length) {
                      <th scope="col" class="w-16 px-2 py-2 text-right font-medium">Total</th>
                    }
                    <th scope="col" class="w-20 px-2 py-2 text-right font-medium">%</th>
                    <th scope="col" class="w-14 px-2 py-2 font-medium">Grade</th>
                  }
                  <th scope="col" class="w-24 px-2 py-2 font-medium">Status</th>
                  <th scope="col" class="px-2 py-2 font-medium sm:pr-5">Remarks</th>
                </tr>
              </thead>
              <tbody>
                @for (st of s.students; track st.enrollment_id; let r = $index) {
                  @let id = st.enrollment_id;
                  @let f = flags()[id];
                  @let live = calc()[id];
                  <tr
                    class="border-b border-border last:border-0"
                    [class.bg-danger-soft]="!!rowError()[id]"
                    [class.text-fg-muted]="f?.a || f?.e"
                  >
                    <td class="px-4 py-1.5 tabular-nums text-fg-muted sm:pl-5">
                      {{ st.roll_no || '—' }}
                    </td>
                    <th scope="row" class="px-2 py-1.5 text-left font-normal">
                      <span class="block font-medium text-fg">{{ st.full_name }}</span>
                      <span class="block text-xs text-fg-muted">{{ st.admission_no }}</span>
                      @if (rowError()[id]; as msg) {
                        <span class="block text-xs text-danger" [id]="'err-' + id">{{ msg }}</span>
                      }
                    </th>
                    @for (c of cols(); track c.key; let ci = $index) {
                      <td class="px-2 py-1.5">
                        @if (c.key === 'g') {
                          <select
                            class="h-8 w-24 rounded-md border border-border bg-surface px-2 text-sm text-fg disabled:opacity-60"
                            [attr.data-cell]="r + ':' + ci"
                            [attr.aria-label]="'Grade for ' + st.full_name"
                            [disabled]="!s.editable || f?.a || f?.e"
                            [value]="raw()[id + ':g'] ?? ''"
                            (change)="setRaw(id, 'g', $any($event.target).value)"
                          >
                            <option value="">—</option>
                            @for (b of s.grades; track b.grade) {
                              <option [value]="b.grade">{{ b.grade }}</option>
                            }
                          </select>
                        } @else {
                          <input
                            class="h-8 w-24 rounded-md border bg-surface px-2 text-right text-sm text-fg tabular-nums outline-none focus:ring-2 focus:ring-primary-500/40 disabled:opacity-60"
                            [class]="cellBad(id, c.key) ? 'border-danger' : 'border-border'"
                            inputmode="decimal"
                            autocomplete="off"
                            [attr.data-cell]="r + ':' + ci"
                            [attr.aria-label]="c.label + ' for ' + st.full_name"
                            [attr.aria-invalid]="cellBad(id, c.key)"
                            [attr.aria-describedby]="rowError()[id] ? 'err-' + id : null"
                            [disabled]="!s.editable || f?.a || f?.e"
                            [value]="f?.a ? 'A' : f?.e ? 'E' : (raw()[id + ':' + c.key] ?? '')"
                            (input)="typed(id, c.key, $any($event.target))"
                          />
                        }
                      </td>
                    }
                    @if (!graded()) {
                      @if (s.paper.components.length) {
                        <td class="px-2 py-1.5 text-right tabular-nums">
                          {{ live?.total ?? '—' }}
                        </td>
                      }
                      <td class="px-2 py-1.5 text-right tabular-nums">
                        {{ live?.pct != null ? live!.pct + '%' : '—' }}
                      </td>
                      <td class="px-2 py-1.5">
                        @if (live?.grade) {
                          <span [class]="live!.passed ? 'text-fg' : 'font-medium text-danger'">{{
                            live!.grade
                          }}</span>
                        }
                      </td>
                    }
                    <td class="px-2 py-1.5">
                      <span class="flex gap-1">
                        <button
                          type="button"
                          class="h-7 rounded-md border px-2 text-xs font-medium transition-colors disabled:opacity-50"
                          [class]="
                            f?.a
                              ? 'border-warning bg-warning-soft text-warning'
                              : 'border-border text-fg-muted hover:bg-surface-2'
                          "
                          [attr.aria-pressed]="!!f?.a"
                          [attr.aria-label]="'Absent: ' + st.full_name"
                          [disabled]="!s.editable"
                          (click)="flag(id, 'a')"
                        >
                          Abs
                        </button>
                        <button
                          type="button"
                          class="h-7 rounded-md border px-2 text-xs font-medium transition-colors disabled:opacity-50"
                          [class]="
                            f?.e
                              ? 'border-info bg-info-soft text-info'
                              : 'border-border text-fg-muted hover:bg-surface-2'
                          "
                          [attr.aria-pressed]="!!f?.e"
                          [attr.aria-label]="'Exempt: ' + st.full_name"
                          [disabled]="!s.editable"
                          (click)="flag(id, 'e')"
                        >
                          Ex
                        </button>
                      </span>
                      @if (f?.a) {
                        <select
                          class="mt-1 h-7 w-full rounded-md border border-border bg-surface px-1.5 text-xs text-fg disabled:opacity-60"
                          [attr.aria-label]="'Reason for absence: ' + st.full_name"
                          [disabled]="!s.editable"
                          [value]="f.why ?? 'absent'"
                          (change)="reason(id, $any($event.target).value)"
                        >
                          @for (r of reasons; track r.value) {
                            <option [value]="r.value">{{ r.label }}</option>
                          }
                        </select>
                      }
                    </td>
                    <td class="px-2 py-1.5 sm:pr-5">
                      <input
                        class="h-8 w-full min-w-32 rounded-md border border-border bg-surface px-2 text-sm text-fg outline-none focus:ring-2 focus:ring-primary-500/40 disabled:opacity-60"
                        maxlength="200"
                        [attr.data-cell]="r + ':' + cols().length"
                        [attr.aria-label]="'Remarks for ' + st.full_name"
                        [disabled]="!s.editable"
                        [value]="raw()[id + ':r'] ?? ''"
                        (input)="setRaw(id, 'r', $any($event.target).value)"
                      />
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </ui-card>

      <!-- Sticky summary + actions. -->
      <div
        class="sticky bottom-0 z-10 -mx-4 mt-4 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6"
      >
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p class="flex flex-1 flex-wrap items-center gap-x-3 gap-y-1 text-sm" aria-live="polite">
            <span
              ><span class="font-semibold text-fg tabular-nums">{{ stats().entered }}</span
              ><span class="text-fg-muted">/{{ s.students.length }} entered</span></span
            >
            @if (stats().avg != null) {
              <span
                ><span class="text-fg-muted">avg </span
                ><span class="font-semibold text-fg tabular-nums">{{ stats().avg }}</span></span
              >
            }
            @if (stats().passed + stats().failed) {
              <span
                ><span class="font-semibold text-fg tabular-nums">{{ stats().passed }}</span
                ><span class="text-fg-muted"> passed</span></span
              >
              @if (stats().failed) {
                <ui-badge tone="danger">{{ stats().failed }} below pass</ui-badge>
              }
            }
            <span class="text-xs text-fg-muted">
              @if (saving()) {
                Saving…
              } @else if (errorCount()) {
                Fix {{ errorCount() }} {{ errorCount() === 1 ? 'row' : 'rows' }} to save
              } @else if (dirty()) {
                Unsaved changes
              } @else if (savedAt()) {
                Saved {{ savedAt() | date: 'h:mm:ss a' }}
              }
            </span>
          </p>
          @if (s.editable) {
            @if (dirty()) {
              <button uiButton variant="ghost" (click)="reset()">Undo changes</button>
            }
            <button
              uiButton
              variant="outline"
              [loading]="saving() && !submitting()"
              [disabled]="!dirty() || !!errorCount() || saving()"
              (click)="save()"
            >
              Save
            </button>
            @if (s.can_submit) {
              <button
                uiButton
                icon="check"
                [loading]="submitting()"
                [disabled]="!!errorCount() || saving() || stats().entered < s.students.length"
                [title]="
                  stats().entered < s.students.length
                    ? 'Enter every student first (absent or exempt counts).'
                    : ''
                "
                (click)="submit()"
              >
                Submit for approval
              </button>
            }
          }
          @if (s.can_approve && s.status !== 'draft') {
            <button
              uiButton
              variant="ghost"
              icon="rotate-ccw"
              [disabled]="!!moderating()"
              (click)="returnSheet()"
            >
              Return
            </button>
          }
          @if (s.can_approve && s.status === 'submitted') {
            <button
              uiButton
              icon="check"
              [loading]="moderating() === 'approve'"
              [disabled]="!!moderating() || dirty()"
              (click)="approve()"
            >
              Approve
            </button>
          }
          @if (!s.editable && s.status === 'draft' && !s.can_approve) {
            <a uiButton variant="outline" [routerLink]="['/exams', s.exam.id]">Back to exam</a>
          }
        </div>
      </div>
    }
  `,
})
export class MarksPage {
  /** Route params. */
  readonly paperId = input.required<string>();
  readonly sectionId = input.required<string>();

  private readonly api = inject(ExamsApi);
  private readonly toast = inject(ToastService);
  private readonly dialogs = inject(DialogService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly blockText = EDIT_BLOCK_TEXT;
  protected readonly reasons = ABSENCE_REASONS;
  protected readonly sheetStatus = SHEET_STATUS;

  protected readonly sheet = signal<MarkSheet | null>(null);
  protected readonly error = signal<string | null>(null);
  /** Text typed in each cell, keyed `${enrollment}:${col}` (col = m, c:<code>, g, r). */
  protected readonly raw = signal<Record<string, string>>({});
  protected readonly flags = signal<Record<string, Flags>>({});
  private readonly saved = signal<Record<string, MarkEntry>>({});
  protected readonly saving = signal(false);
  protected readonly submitting = signal(false);
  protected readonly moderating = signal<'approve' | 'return' | null>(null);
  protected readonly savedAt = signal<Date | null>(null);
  private seq = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  protected readonly graded = computed(() => this.sheet()?.paper.assessment_mode === 'grade');
  protected readonly cols = computed<Col[]>(() => {
    const s = this.sheet();
    if (!s) return [];
    if (s.paper.assessment_mode === 'grade') return [{ key: 'g', label: 'Grade' }];
    if (s.paper.components.length) {
      return s.paper.components.map((c) => ({ key: `c:${c.code}`, label: c.name, max: c.max }));
    }
    return [{ key: 'm', label: 'Marks', max: s.paper.max_marks }];
  });

  /** Each row as an entry (numbers parsed from the typed text; unparsable cells count as empty). */
  protected readonly entries = computed<Record<string, MarkEntry>>(() => {
    const s = this.sheet();
    const raw = this.raw();
    const flags = this.flags();
    const out: Record<string, MarkEntry> = {};
    if (!s) return out;
    for (const st of s.students) {
      const id = st.enrollment_id;
      const f = flags[id] ?? { a: false, e: false };
      const e: MarkEntry = {
        enrollment_id: id,
        is_absent: f.a,
        is_exempt: f.e,
        remarks: raw[`${id}:r`] ?? '',
      };
      if (f.a) e.absence_reason = f.why ?? 'absent';
      if (!f.a && !f.e) {
        if (s.paper.assessment_mode === 'grade') e.grade = raw[`${id}:g`] ?? '';
        else if (s.paper.components.length) {
          const comps: Record<string, number> = {};
          for (const c of s.paper.components) {
            const n = num(raw[`${id}:c:${c.code}`]);
            if (n != null) comps[c.code] = n;
          }
          e.component_marks = Object.keys(comps).length ? comps : null;
        } else e.marks_obtained = num(raw[`${id}:m`]);
      }
      out[id] = e;
    }
    return out;
  });

  /** Per-row problems: unparsable text first, then the paper's rules. */
  protected readonly rowError = computed<Record<string, string>>(() => {
    const s = this.sheet();
    const out: Record<string, string> = {};
    if (!s) return out;
    const raw = this.raw();
    for (const [id, e] of Object.entries(this.entries())) {
      if (e.is_absent || e.is_exempt) continue;
      const bad = this.cols().find((c) => c.key !== 'g' && badText(raw[`${id}:${c.key}`]));
      const msg = bad ? 'Enter a number (A = absent, E = exempt).' : entryError(s, e);
      if (msg) out[id] = msg;
    }
    return out;
  });
  protected readonly errorCount = computed(() => Object.keys(this.rowError()).length);

  protected readonly changed = computed(() => {
    const saved = this.saved();
    return Object.values(this.entries()).filter(
      (e) => !sameEntry(e, saved[e.enrollment_id] ?? blank(e.enrollment_id)),
    );
  });
  protected readonly dirty = computed(() => this.changed().length > 0);

  /** Live total, percentage, grade and pass per row. */
  protected readonly calc = computed(() => {
    const s = this.sheet();
    const out: Record<
      string,
      { total: number | null; pct: number | null; grade: string; passed: boolean | null }
    > = {};
    if (!s) return out;
    for (const [id, e] of Object.entries(this.entries())) {
      const total = e.is_absent || e.is_exempt ? null : entryTotal(s, e);
      const pct = total != null ? percent(total, s.paper.max_marks) : null;
      const grade = pct != null ? (gradeFor(s.grades, pct)?.grade ?? '') : (e.grade ?? '');
      const passed =
        total != null
          ? cents(total) >= cents(s.paper.pass_marks)
          : e.grade
            ? !s.grades.find((b) => b.grade === e.grade)?.is_fail
            : null;
      out[id] = { total, pct, grade, passed };
    }
    return out;
  });

  protected readonly stats = computed(() => {
    const s = this.sheet();
    let entered = 0;
    let passed = 0;
    let failed = 0;
    let sum = 0;
    let n = 0;
    if (!s) return { entered, passed, failed, avg: null as number | null };
    for (const e of Object.values(this.entries())) {
      if (entryComplete(s, e)) entered++;
      const c = this.calc()[e.enrollment_id];
      if (c?.passed === true) passed++;
      if (c?.passed === false) failed++;
      if (c?.total != null) {
        sum += cents(c.total);
        n++;
      }
    }
    return { entered, passed, failed, avg: n ? Math.round(sum / n) / 100 : null };
  });

  constructor() {
    effect(() => {
      this.paperId();
      this.sectionId();
      untracked(() => void this.load());
    });
    // Autosave a valid draft a moment after typing stops.
    effect(() => {
      const dirty = this.dirty();
      const bad = this.errorCount();
      this.raw();
      this.flags();
      clearTimeout(this.timer);
      if (dirty && !bad && this.sheet()?.editable) {
        this.timer = setTimeout(() => void this.save(true), AUTOSAVE_MS);
      }
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.sheet.set(null);
    try {
      const s = await firstValueFrom(this.api.sheet(this.paperId(), this.sectionId()));
      if (mine === this.seq) this.adopt(s);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  private adopt(s: MarkSheet): void {
    const raw: Record<string, string> = {};
    const flags: Record<string, Flags> = {};
    for (const st of s.students) {
      const id = st.enrollment_id;
      flags[id] = { a: st.is_absent, e: st.is_exempt, why: st.absence_reason || 'absent' };
      if (st.remarks) raw[`${id}:r`] = st.remarks;
      if (!st.is_absent && !st.is_exempt) {
        if (s.paper.assessment_mode === 'grade') {
          if (st.entered && st.grade) raw[`${id}:g`] = st.grade;
        } else if (s.paper.components.length) {
          for (const c of s.paper.components) {
            const v = st.component_marks?.[c.code];
            if (v != null) raw[`${id}:c:${c.code}`] = String(v);
          }
        } else if (st.marks_obtained != null) raw[`${id}:m`] = String(st.marks_obtained);
      }
    }
    this.sheet.set(s);
    this.raw.set(raw);
    this.flags.set(flags);
    // The server's state, read back through the same parser, so untouched rows never look dirty.
    this.saved.set({ ...this.entries() });
  }

  protected cellBad(id: string, key: string): boolean {
    return (
      badText(this.raw()[`${id}:${key}`]) ||
      (!!this.rowError()[id] && key !== 'g' && !!this.raw()[`${id}:${key}`])
    );
  }

  protected setRaw(id: string, key: string, value: string): void {
    this.raw.update((r) => ({ ...r, [`${id}:${key}`]: value }));
  }

  /** Typing A or E in a marks cell marks the student absent or exempt. */
  protected typed(id: string, key: string, el: HTMLInputElement): void {
    const v = el.value.trim().toLowerCase();
    if (v === 'a' || v === 'e') {
      this.flag(id, v);
      el.value = v.toUpperCase();
      return;
    }
    this.setRaw(id, key, el.value);
  }

  protected flag(id: string, which: 'a' | 'e'): void {
    this.flags.update((f) => {
      const cur = f[id] ?? { a: false, e: false };
      const on = !cur[which];
      return {
        ...f,
        [id]: { a: which === 'a' ? on : false, e: which === 'e' ? on : false, why: cur.why },
      };
    });
  }

  /** Why an absent student missed the paper (result rules can excuse a medical absence). */
  protected reason(id: string, why: AbsenceReason): void {
    this.flags.update((f) => ({ ...f, [id]: { ...(f[id] ?? { a: true, e: false }), why } }));
  }

  /** ↑/↓/Enter move between rows in the same column. */
  protected nav(ev: KeyboardEvent): void {
    if (!['ArrowDown', 'ArrowUp', 'Enter'].includes(ev.key)) return;
    const el = ev.target as HTMLElement;
    const cell = el.getAttribute('data-cell');
    if (!cell || (el.tagName === 'SELECT' && ev.key !== 'Enter')) return;
    const [r, c] = cell.split(':').map(Number);
    const dir = ev.key === 'ArrowUp' || (ev.key === 'Enter' && ev.shiftKey) ? -1 : 1;
    for (let next = r + dir; next >= 0; next += dir) {
      const target = this.host.nativeElement.querySelector<HTMLInputElement>(
        `[data-cell="${next}:${c}"]`,
      );
      if (!target) return;
      if (!target.disabled) {
        ev.preventDefault();
        target.focus();
        target.select?.();
        return;
      }
    }
  }

  protected reset(): void {
    const s = this.sheet();
    if (s) this.adopt(s);
  }

  async save(auto = false): Promise<boolean> {
    const s = this.sheet();
    if (!s || this.saving() || this.errorCount()) return false;
    const records = this.changed();
    if (!records.length) return true;
    this.saving.set(true);
    try {
      const out = await firstValueFrom(this.api.saveMarks(s.paper.id, s.section.id, records));
      // Keep typing that happened during the save: only adopt if nothing changed meanwhile.
      const still = this.changed().every((e) =>
        records.some((r) => r.enrollment_id === e.enrollment_id && sameEntry(r, e)),
      );
      if (still) this.adopt(out);
      else this.sheet.set(out);
      this.savedAt.set(new Date());
      if (!auto) this.toast.success('Marks saved');
      return true;
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't save marks", EXAM_ERRORS[p.code] ?? p.detail);
      return false;
    } finally {
      this.saving.set(false);
    }
  }

  async submit(): Promise<void> {
    const s = this.sheet();
    if (!s) return;
    const ok = await this.dialogs.confirm({
      title: 'Submit for approval?',
      message: `${s.paper.subject_name} marks for ${s.paper.class_name} ${s.section.name} go to the approver. You can’t change them unless they’re returned.`,
      confirmText: 'Submit',
    });
    if (!ok) return;
    this.submitting.set(true);
    clearTimeout(this.timer);
    try {
      const out = await firstValueFrom(
        this.api.saveMarks(s.paper.id, s.section.id, this.changed(), true),
      );
      this.adopt(out);
      this.toast.success('Marks submitted', 'The approver has been notified.');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't submit", EXAM_ERRORS[p.code] ?? p.detail);
    } finally {
      this.submitting.set(false);
    }
  }

  async approve(): Promise<void> {
    const s = this.sheet()!;
    this.moderating.set('approve');
    try {
      this.adopt(await firstValueFrom(this.api.approve(s.paper.id, s.section.id)));
      this.toast.success('Mark sheet approved');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't approve", EXAM_ERRORS[p.code] ?? p.detail);
    } finally {
      this.moderating.set(null);
    }
  }

  async returnSheet(): Promise<void> {
    const s = this.sheet()!;
    const reason = await firstValueFrom(
      this.dialogs.open<string, string, ReturnDialog>(
        ReturnDialog,
        `${s.paper.subject_name} · ${s.paper.class_name} ${s.section.name}`,
      ).closed,
    );
    if (!reason) return;
    this.moderating.set('return');
    try {
      this.adopt(await firstValueFrom(this.api.returnSheet(s.paper.id, s.section.id, reason)));
      this.toast.success('Returned to the teacher');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't return the sheet", EXAM_ERRORS[p.code] ?? p.detail);
    } finally {
      this.moderating.set(null);
    }
  }
}

function blank(id: string): MarkEntry {
  return { enrollment_id: id, is_absent: false, is_exempt: false, remarks: '' };
}

/** Parses typed marks; empty → null, garbage → null (flagged by badText). */
function num(v: string | undefined): number | null {
  if (v == null || !v.trim()) return null;
  const n = Number(v.trim());
  return Number.isFinite(n) ? n : null;
}

function badText(v: string | undefined): boolean {
  if (v == null || !v.trim()) return false;
  return !/^\d+(\.\d{0,2})?$/.test(v.trim());
}
