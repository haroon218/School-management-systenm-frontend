import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import {
  UiButton,
  UiCheckbox,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  UiInput,
  UiSelect,
} from '../../../shared/ui';
import {
  DIFFICULTIES,
  DIFFICULTY,
  EMPTY_QUESTION,
  optionLetter,
  QTYPE,
  type Question,
  QUESTION_ERRORS,
  QUESTION_TYPES,
  questionErrors,
  type QuestionInput,
  type QuestionType,
  toQuestionInput,
} from '../data-access/questions.models';
import type { IdName } from '../data-access/rules.models';

export interface QuestionDrawerData {
  question: Question | null;
  subjects: IdName[];
  levels: IdName[];
  /** Chapters already in the bank, suggested while typing. */
  chapters: string[];
  /** Prefill for a new question (the page's current filters). */
  defaults: Partial<QuestionInput>;
  save: (input: QuestionInput) => Promise<unknown>;
}

/** Add or edit a question in the bank (E8). */
@Component({
  selector: 'app-question-drawer',
  imports: [
    FormsModule,
    UiButton,
    UiCheckbox,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.question ? 'Edit question' : 'New question'"
      [description]="
        data.question?.used_in
          ? 'Used in ' +
            data.question!.used_in +
            ' paper' +
            (data.question!.used_in === 1 ? '' : 's') +
            '. Draft papers show your changes; final papers keep the question as it was.'
          : 'Questions are shared by every branch of the school.'
      "
    >
      @if (serverError(); as msg) {
        <p
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ msg }}
        </p>
      }
      <form class="flex flex-col gap-5" novalidate (submit)="$event.preventDefault(); submit()">
        <div class="grid gap-4 sm:grid-cols-2">
          <ui-form-field label="Subject" for="q-subject" required [error]="err('subject_id')">
            <select
              uiSelect
              id="q-subject"
              name="subject"
              [ngModel]="f().subject_id"
              (ngModelChange)="patch({ subject_id: $event })"
            >
              <option value="">Choose…</option>
              @for (s of data.subjects; track s.id) {
                <option [value]="s.id">{{ s.name }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field
            label="Class level"
            for="q-level"
            hint="Leave as any to use it everywhere."
          >
            <select
              uiSelect
              id="q-level"
              name="level"
              [ngModel]="f().class_level_id ?? ''"
              (ngModelChange)="patch({ class_level_id: $event || null })"
            >
              <option value="">Any class level</option>
              @for (l of data.levels; track l.id) {
                <option [value]="l.id">{{ l.name }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Chapter" for="q-chapter" [error]="err('chapter')">
            <input
              uiInput
              id="q-chapter"
              name="chapter"
              maxlength="80"
              list="q-chapters"
              placeholder="e.g. Fractions"
              [ngModel]="f().chapter"
              (ngModelChange)="patch({ chapter: $event })"
            />
            <datalist id="q-chapters">
              @for (c of data.chapters; track c) {
                <option [value]="c"></option>
              }
            </datalist>
          </ui-form-field>
          <ui-form-field label="Topic" for="q-topic" [error]="err('topic')">
            <input
              uiInput
              id="q-topic"
              name="topic"
              maxlength="80"
              placeholder="Optional"
              [ngModel]="f().topic"
              (ngModelChange)="patch({ topic: $event })"
            />
          </ui-form-field>
        </div>

        <div class="grid gap-4 sm:grid-cols-3">
          <ui-form-field label="Type" for="q-type" required>
            <select
              uiSelect
              id="q-type"
              name="type"
              [ngModel]="f().type"
              (ngModelChange)="setType($event)"
            >
              @for (t of types; track t) {
                <option [value]="t">{{ typeLabel[t] }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Difficulty" for="q-diff" required>
            <select
              uiSelect
              id="q-diff"
              name="difficulty"
              [ngModel]="f().difficulty"
              (ngModelChange)="patch({ difficulty: $event })"
            >
              @for (d of difficulties; track d) {
                <option [value]="d">{{ diffLabel[d] }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Marks" for="q-marks" required [error]="err('marks')">
            <input
              uiInput
              id="q-marks"
              name="marks"
              type="number"
              min="0.5"
              max="100"
              step="0.5"
              [ngModel]="f().marks"
              (ngModelChange)="patch({ marks: num($event) })"
            />
          </ui-form-field>
        </div>

        <ui-form-field
          label="Question"
          for="q-body"
          required
          [hint]="f().type === 'fill_blank' ? 'Mark the blank with ___ (three underscores).' : ''"
          [error]="err('body')"
        >
          <textarea
            uiInput
            id="q-body"
            name="body"
            rows="4"
            maxlength="4000"
            [ngModel]="f().body"
            (ngModelChange)="patch({ body: $event })"
          ></textarea>
        </ui-form-field>

        @if (f().type === 'mcq') {
          <fieldset>
            <legend class="mb-2 text-sm font-medium text-fg">
              Options <span class="font-normal text-fg-muted">— tick the correct one</span>
            </legend>
            <div class="flex flex-col gap-2">
              @for (o of f().options; track $index; let i = $index) {
                <div class="flex items-center gap-2">
                  <span class="w-5 text-sm text-fg-muted">({{ letter(i) }})</span>
                  <input
                    uiInput
                    class="flex-1"
                    [name]="'opt' + i"
                    maxlength="500"
                    [attr.aria-label]="'Option ' + letter(i)"
                    [ngModel]="o.text"
                    (ngModelChange)="setOption(i, { text: $event })"
                  />
                  <label class="flex items-center gap-1.5 text-sm text-fg-muted">
                    <input
                      type="checkbox"
                      uiCheckbox
                      [name]="'cor' + i"
                      [ngModel]="o.correct"
                      (ngModelChange)="setOption(i, { correct: $event })"
                    />
                    Correct
                  </label>
                  <button
                    uiButton
                    type="button"
                    variant="ghost"
                    size="icon"
                    icon="x"
                    [disabled]="f().options.length <= 2"
                    [attr.aria-label]="'Remove option ' + letter(i)"
                    (click)="removeOption(i)"
                  ></button>
                </div>
              }
            </div>
            <button
              uiButton
              type="button"
              variant="ghost"
              size="sm"
              icon="plus"
              class="mt-2"
              [disabled]="f().options.length >= 6"
              (click)="addOption()"
            >
              Add option
            </button>
            @if (err('options'); as e) {
              <p role="alert" class="mt-1 text-sm text-danger">{{ e }}</p>
            }
          </fieldset>
        }

        @if (f().type === 'true_false') {
          <fieldset>
            <legend class="mb-2 text-sm font-medium text-fg">The statement is</legend>
            <div class="flex gap-4">
              @for (v of ['true', 'false']; track v) {
                <label class="flex items-center gap-2 text-sm text-fg">
                  <input
                    type="radio"
                    name="tf"
                    class="accent-primary-600"
                    [value]="v"
                    [ngModel]="f().answer"
                    (ngModelChange)="patch({ answer: $event })"
                  />
                  {{ v === 'true' ? 'True' : 'False' }}
                </label>
              }
            </div>
            @if (err('answer'); as e) {
              <p role="alert" class="mt-1 text-sm text-danger">{{ e }}</p>
            }
          </fieldset>
        } @else {
          <ui-form-field
            [label]="answerLabel()"
            for="q-answer"
            [required]="f().type === 'fill_blank'"
            [error]="err('answer')"
          >
            <textarea
              uiInput
              id="q-answer"
              name="answer"
              [rows]="f().type === 'long' ? 4 : 2"
              maxlength="4000"
              [ngModel]="f().answer"
              (ngModelChange)="patch({ answer: $event })"
            ></textarea>
          </ui-form-field>
        }

        @if (data.question) {
          <ui-form-field label="Status" for="q-status">
            <select
              uiSelect
              id="q-status"
              name="status"
              [ngModel]="f().status"
              (ngModelChange)="patch({ status: $event })"
            >
              <option value="active">Active — can be drawn into papers</option>
              <option value="archived">Archived — kept for papers that use it</option>
            </select>
          </ui-form-field>
        }

        <div class="flex justify-end gap-2 border-t border-border pt-4">
          <button uiButton type="button" variant="ghost" (click)="ref.close(false)">Cancel</button>
          <button uiButton type="submit" [loading]="saving()">
            {{ data.question ? 'Save question' : 'Add question' }}
          </button>
        </div>
      </form>
    </ui-drawer-shell>
  `,
})
export class QuestionDrawer {
  protected readonly data = inject<QuestionDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly types = QUESTION_TYPES;
  protected readonly typeLabel = QTYPE;
  protected readonly difficulties = DIFFICULTIES;
  protected readonly diffLabel = DIFFICULTY;
  protected readonly letter = optionLetter;
  protected readonly f = signal<QuestionInput>(
    this.data.question
      ? toQuestionInput(this.data.question)
      : {
          ...EMPTY_QUESTION,
          options: EMPTY_QUESTION.options.map((o) => ({ ...o })),
          ...this.data.defaults,
        },
  );
  protected readonly saving = signal(false);
  protected readonly tried = signal(false);
  protected readonly serverError = signal<string | null>(null);
  private readonly fieldErrors = signal<Record<string, string>>({});
  private readonly errors = computed(() => ({
    ...questionErrors(this.f()),
    ...this.fieldErrors(),
  }));

  protected readonly answerLabel = computed(() => {
    switch (this.f().type) {
      case 'fill_blank':
        return 'Answer (fills the blank)';
      case 'mcq':
        return 'Explanation (optional)';
      default:
        return 'Model answer (optional, printed in the answer key)';
    }
  });

  protected err(k: keyof QuestionInput): string | null {
    return this.tried() ? ((this.errors() as Record<string, string>)[k] ?? null) : null;
  }

  protected num(v: unknown): number {
    return v === '' || v == null ? NaN : +v;
  }

  protected patch(x: Partial<QuestionInput>): void {
    this.fieldErrors.set({});
    this.f.update((f) => ({ ...f, ...x }));
  }

  protected setType(t: QuestionType): void {
    const f = this.f();
    const options =
      t === 'mcq' && f.options.length < 2
        ? EMPTY_QUESTION.options.map((o) => ({ ...o }))
        : f.options;
    // A true/false answer means nothing to other types, and vice versa.
    const answer = t === 'true_false' ? '' : f.type === 'true_false' ? '' : f.answer;
    this.patch({ type: t, options, answer });
  }

  protected setOption(i: number, x: Partial<{ text: string; correct: boolean }>): void {
    this.patch({ options: this.f().options.map((o, j) => (j === i ? { ...o, ...x } : o)) });
  }

  protected addOption(): void {
    this.patch({ options: [...this.f().options, { text: '', correct: false }] });
  }

  protected removeOption(i: number): void {
    this.patch({ options: this.f().options.filter((_, j) => j !== i) });
  }

  protected async submit(): Promise<void> {
    this.tried.set(true);
    if (Object.keys(this.errors()).length) return;
    this.saving.set(true);
    this.serverError.set(null);
    try {
      await this.data.save(this.f());
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      const fields: Record<string, string> = {};
      for (const fe of p.errors ?? []) fields[fe.field] = fe.message;
      this.fieldErrors.set(fields);
      this.serverError.set(
        p.errors?.length ? null : (QUESTION_ERRORS[p.code] ?? p.detail ?? 'Something went wrong.'),
      );
    } finally {
      this.saving.set(false);
    }
  }
}
