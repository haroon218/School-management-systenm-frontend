import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import {
  UiButton,
  UiCheckbox,
  UiDatePicker,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  UiInput,
  UiSelect,
  UiSwitch,
} from '../../../shared/ui';
import {
  EXAM_ERRORS,
  type ExamDetail,
  type ExamInput,
  type ExamSummary,
  type Lookups,
} from '../data-access/exams.models';
import { type ExamKind, KIND_HINT, KIND_LABEL, REEXAM_ERRORS } from '../data-access/reexam.models';
import { type Session, sessionErrors } from '../data-access/seating.models';

export interface ExamDrawerData {
  lookups: Lookups;
  exam: ExamDetail | null;
  /** Create only: exams a supplementary or improvement exam may follow (E5). */
  parents?: ExamSummary[];
  parentClasses?: (id: string) => Promise<string[]>;
  yearStart?: string;
  yearEnd?: string;
  save: (input: ExamInput) => Promise<unknown>;
}

/** Create or edit an exam: its kind, term, dates, grading scale and classes. */
@Component({
  selector: 'app-exam-drawer',
  imports: [
    FormsModule,
    UiButton,
    UiCheckbox,
    UiDatePicker,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
    UiSwitch,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.exam ? 'Edit ' + data.exam.name : 'New exam'"
      [description]="
        data.exam
          ? 'Removing a class drops its papers; classes with marks can’t be removed.'
          : 'Start with the classes sitting it; the date sheet comes next.'
      "
    >
      @if (problems().length && tried()) {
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
      <form class="flex flex-col gap-5" novalidate (submit)="$event.preventDefault(); submit()">
        @if (!data.exam) {
          <fieldset>
            <legend class="mb-2 text-sm font-medium text-fg">Exam for</legend>
            <div class="grid gap-2 sm:grid-cols-3" role="radiogroup">
              @for (k of kinds; track k) {
                <label
                  class="flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm"
                  [class]="
                    kind() === k
                      ? 'border-primary-600 bg-primary-50 text-fg dark:bg-primary-900/40'
                      : 'border-border text-fg hover:bg-surface-2'
                  "
                >
                  <input
                    type="radio"
                    name="kind"
                    class="accent-primary-600"
                    [value]="k"
                    [checked]="kind() === k"
                    (change)="setKind(k)"
                  />
                  {{ kindLabel[k] }}
                </label>
              }
            </div>
            <p class="mt-1.5 text-xs text-fg-muted">{{ kindHint[kind()] }}</p>
          </fieldset>
          @if (kind() !== 'regular') {
            <ui-form-field
              label="Earlier exam"
              for="ex-parent"
              required
              hint="A regular exam of this year whose results are computed."
            >
              <select
                uiSelect
                id="ex-parent"
                name="parent"
                [ngModel]="parentId()"
                (ngModelChange)="pickParent($event)"
              >
                <option value="">Choose…</option>
                @for (p of data.parents ?? []; track p.id) {
                  <option [value]="p.id">{{ p.name }}</option>
                }
              </select>
            </ui-form-field>
            @if (!(data.parents ?? []).length) {
              <p class="-mt-3 text-xs text-warning">
                No exam has results yet. Compute an exam’s results before planning a re-exam.
              </p>
            }
          }
        }
        <ui-form-field
          label="Name"
          for="ex-name"
          required
          hint="e.g. First Term 2026, Monthly Test — May"
        >
          <input
            uiInput
            id="ex-name"
            name="name"
            maxlength="80"
            [ngModel]="name()"
            (ngModelChange)="name.set($event)"
          />
        </ui-form-field>
        <div class="grid gap-4 sm:grid-cols-2">
          <ui-form-field label="Assessment type" for="ex-type" required>
            <select
              uiSelect
              id="ex-type"
              name="type"
              [ngModel]="typeId()"
              (ngModelChange)="typeId.set($event)"
            >
              <option value="">Choose…</option>
              @for (t of data.lookups.assessment_types; track t.id) {
                <option [value]="t.id">{{ t.name }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Term" for="ex-term">
            <select
              uiSelect
              id="ex-term"
              name="term"
              [ngModel]="termId()"
              (ngModelChange)="termId.set($event)"
            >
              <option value="">No term</option>
              @for (t of data.lookups.terms; track t.id) {
                <option [value]="t.id">{{ t.name }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Starts" for="ex-start">
            <ui-date-picker
              id="ex-start"
              name="start"
              [min]="data.yearStart"
              [max]="data.yearEnd"
              [ngModel]="start()"
              (ngModelChange)="start.set($event)"
            />
          </ui-form-field>
          <ui-form-field label="Ends" for="ex-end">
            <ui-date-picker
              id="ex-end"
              name="end"
              [min]="start() ?? data.yearStart"
              [max]="data.yearEnd"
              [ngModel]="end()"
              (ngModelChange)="end.set($event)"
            />
          </ui-form-field>
          <ui-form-field
            label="Marks due by"
            for="ex-due"
            hint="Teachers are reminded as it nears; late sheets are flagged."
          >
            <ui-date-picker
              id="ex-due"
              name="due"
              [min]="start() ?? data.yearStart"
              [max]="data.yearEnd"
              [ngModel]="due()"
              (ngModelChange)="due.set($event)"
            />
          </ui-form-field>
        </div>
        <fieldset>
          <legend class="mb-1 flex w-full items-center justify-between text-sm font-medium text-fg">
            Sessions
            @if (sessions().length < 4) {
              <button
                type="button"
                class="text-xs font-medium text-primary-600 hover:underline"
                (click)="addSession()"
              >
                Add session
              </button>
            }
          </legend>
          <p class="mb-2 text-xs text-fg-muted">
            Named sittings, e.g. Morning 09:00–12:00. Papers pick their time from these.
          </p>
          @for (x of sessions(); track $index; let i = $index) {
            <div class="mb-2 flex flex-wrap items-start gap-2">
              <input
                uiInput
                class="min-w-28 flex-1"
                maxlength="30"
                placeholder="Morning"
                [attr.aria-label]="'Session ' + (i + 1) + ' name'"
                [name]="'sn' + i"
                [ngModel]="x.name"
                (ngModelChange)="setSession(i, { name: $event })"
              />
              <input
                uiInput
                type="time"
                class="w-32"
                [attr.aria-label]="'Session ' + (i + 1) + ' starts'"
                [name]="'ss' + i"
                [ngModel]="x.start"
                (ngModelChange)="setSession(i, { start: $event })"
              />
              <input
                uiInput
                type="time"
                class="w-32"
                [attr.aria-label]="'Session ' + (i + 1) + ' ends'"
                [name]="'se' + i"
                [ngModel]="x.end"
                (ngModelChange)="setSession(i, { end: $event })"
              />
              <button
                uiButton
                type="button"
                variant="ghost"
                size="icon"
                icon="trash"
                [attr.aria-label]="'Remove session ' + (x.name || i + 1)"
                (click)="removeSession(i)"
              ></button>
              @if (tried() && sessionProblems()[i]; as msg) {
                <p class="w-full text-xs text-danger">{{ msg }}</p>
              }
            </div>
          }
        </fieldset>
        <ui-form-field
          label="Grading scale"
          for="ex-scale"
          hint="Marks turn into grades with this scale."
        >
          <select
            uiSelect
            id="ex-scale"
            name="scale"
            [ngModel]="scaleId()"
            (ngModelChange)="scaleId.set($event)"
          >
            @for (s of data.lookups.grading_scales; track s.id) {
              <option [value]="s.id">{{ s.name }}{{ s.is_default ? ' (default)' : '' }}</option>
            }
          </select>
        </ui-form-field>
        <fieldset>
          <legend class="mb-2 flex w-full items-center justify-between text-sm font-medium text-fg">
            Classes
            <button
              type="button"
              class="text-xs font-medium text-primary-600 hover:underline"
              (click)="toggleAll()"
            >
              {{ classIds().length === data.lookups.classes.length ? 'Clear' : 'Select all' }}
            </button>
          </legend>
          @if (!data.lookups.classes.length) {
            <p class="text-sm text-fg-muted">No classes have sections this year.</p>
          }
          <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
            @for (c of data.lookups.classes; track c.id) {
              <label
                class="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm text-fg hover:bg-surface-2"
              >
                <input
                  type="checkbox"
                  uiCheckbox
                  [checked]="classIds().includes(c.id)"
                  (change)="toggle(c.id)"
                />
                {{ c.name }}
              </label>
            }
          </div>
        </fieldset>
        @if (!data.exam && kind() === 'regular') {
          <ui-switch
            name="papers"
            [ngModel]="withPapers()"
            (ngModelChange)="withPapers.set($event)"
            description="A paper for every subject of each class, with its usual marks. Dates come later."
          >
            Add papers for every subject
          </ui-switch>
        }
        <ui-switch
          name="block"
          [ngModel]="block()"
          (ngModelChange)="block.set($event)"
          description="Fee defaulters can’t print admit cards."
        >
          Block admit cards for defaulters
        </ui-switch>
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">
          {{ data.exam ? 'Save changes' : 'Create exam' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class ExamDrawer {
  protected readonly data = inject<ExamDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly e = this.data.exam;

  protected readonly name = signal(this.e?.name ?? '');
  protected readonly typeId = signal(
    this.e?.assessment_type_id ?? this.data.lookups.assessment_types[0]?.id ?? '',
  );
  protected readonly termId = signal(this.e?.term_id ?? '');
  protected readonly start = signal<string | null>(this.e?.start_date ?? null);
  protected readonly end = signal<string | null>(this.e?.end_date ?? null);
  protected readonly due = signal<string | null>(this.e?.marks_due_on ?? null);
  protected readonly sessions = signal<Session[]>((this.e?.sessions ?? []).map((x) => ({ ...x })));
  protected readonly sessionProblems = computed(() => sessionErrors(this.sessions()));
  protected readonly scaleId = signal(
    this.e?.grading_scale_id ??
      this.data.lookups.grading_scales.find((s) => s.is_default)?.id ??
      this.data.lookups.grading_scales[0]?.id ??
      '',
  );
  protected readonly classIds = signal<string[]>(this.e?.class_list.map((c) => c.id) ?? []);
  protected readonly withPapers = signal(true);
  protected readonly block = signal(this.e?.block_defaulters ?? false);
  protected readonly kinds: ExamKind[] = ['regular', 'supplementary', 'improvement'];
  protected readonly kindLabel = KIND_LABEL;
  protected readonly kindHint = KIND_HINT;
  protected readonly kind = signal<ExamKind>('regular');
  protected readonly parentId = signal('');
  protected readonly saving = signal(false);
  protected readonly tried = signal(false);
  private readonly serverError = signal<string | null>(null);

  protected readonly problems = computed(() => {
    const out: string[] = [];
    if (!this.name().trim()) out.push('Name the exam.');
    if (!this.typeId()) out.push('Pick the assessment type.');
    if (!this.e && this.kind() !== 'regular' && !this.parentId())
      out.push('Pick the earlier exam this one re-runs.');
    if (!this.classIds().length) out.push('Pick at least one class.');
    const s = this.start();
    const e = this.end();
    if (s && e && e < s) out.push('The exam must end on or after it starts.');
    const d = this.due();
    if (s && d && d < s) out.push('The marks deadline can’t be before the exam starts.');
    if (Object.keys(this.sessionProblems()).length) out.push('Fix the sessions.');
    if (this.serverError()) out.push(this.serverError()!);
    return out;
  });

  protected setKind(k: ExamKind): void {
    this.kind.set(k);
    if (k === 'regular') this.parentId.set('');
  }

  /** A re-exam takes the earlier exam's type, scale and classes; the classes can be narrowed. */
  protected async pickParent(id: string): Promise<void> {
    this.parentId.set(id);
    const p = this.data.parents?.find((x) => x.id === id);
    if (!p) return;
    this.typeId.set(p.assessment_type_id);
    this.scaleId.set(p.grading_scale_id);
    if (!this.name().trim())
      this.name.set(
        `${p.name} — ${this.kind() === 'supplementary' ? 'Supplementary' : 'Improvement'}`.slice(
          0,
          80,
        ),
      );
    if (this.data.parentClasses) {
      try {
        this.classIds.set(await this.data.parentClasses(id));
      } catch {
        /* keep the current pick */
      }
    }
  }

  protected addSession(): void {
    const n = this.sessions().length;
    const preset = [
      { name: 'Morning', start: '09:00', end: '12:00' },
      { name: 'Afternoon', start: '13:00', end: '16:00' },
    ][n] ?? { name: '', start: '', end: '' };
    this.sessions.update((l) => [...l, preset]);
  }

  protected setSession(i: number, patch: Partial<Session>): void {
    this.sessions.update((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  }

  protected removeSession(i: number): void {
    this.sessions.update((l) => l.filter((_, j) => j !== i));
  }

  protected toggle(id: string): void {
    this.classIds.update((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  }

  protected toggleAll(): void {
    const all = this.data.lookups.classes.map((c) => c.id);
    this.classIds.set(this.classIds().length === all.length ? [] : all);
  }

  protected async submit(): Promise<void> {
    this.tried.set(true);
    this.serverError.set(null);
    if (this.problems().length) return;
    this.saving.set(true);
    try {
      await this.data.save({
        name: this.name().trim(),
        assessment_type_id: this.typeId(),
        term_id: this.termId() || null,
        start_date: this.start() || null,
        end_date: this.end() || null,
        grading_scale_id: this.scaleId() || null,
        block_defaulters: this.block(),
        marks_due_on: this.due() || null,
        sessions: this.sessions().map((x) => ({ ...x, name: x.name.trim() })),
        class_ids: this.classIds(),
        ...(this.e
          ? {}
          : this.kind() === 'regular'
            ? { with_papers: this.withPapers() }
            : { kind: this.kind(), parent_exam_id: this.parentId(), with_papers: false }),
      });
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.serverError.set(
        EXAM_ERRORS[p.code] ?? REEXAM_ERRORS[p.code] ?? p.detail ?? 'Something went wrong.',
      );
    } finally {
      this.saving.set(false);
    }
  }
}
