import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import {
  UiCheckbox,
  UiFormField,
  UiInput,
  UiSelect,
} from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiSwitch } from '../../../shared/ui/switch/switch';
import {
  CONTENT_ERRORS,
  QUESTION_KINDS,
  blankQuestion,
  cleanQuestion,
  questionProblem,
  type Question,
  type QuestionKind,
  type Quiz,
  type QuizInput,
} from '../data-access/content.models';
import { fromDueAt, sectionsOf, toDueAt, type Target } from '../data-access/homework.models';
import { problemMessage } from '../../../core/http/problem';

export interface QuizBuilderData {
  targets: Target[];
  quiz?: Quiz;
  save: (input: QuizInput) => Promise<Quiz>;
}

/** Question being edited; short answers are edited as one accepted answer per line. */
interface Draft extends Question {
  accepted: string;
}

const toDraft = (q: Question): Draft => ({
  ...structuredClone(q),
  accepted: q.kind === 'short' ? (q.answer as string[]).join('\n') : '',
});

/** Build a quiz: when it is open, its limits, and its questions with their answers. */
@Component({
  selector: 'app-quiz-builder-drawer',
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
      [title]="z ? 'Edit quiz' : 'New quiz'"
      description="Families take it in the parent portal while it is open; answers are marked automatically."
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault()">
        <div class="grid gap-4 sm:grid-cols-2">
          <ui-form-field label="Section" for="qz-section" required>
            <select
              uiSelect
              id="qz-section"
              name="section"
              [disabled]="locked"
              [ngModel]="sectionId()"
              (ngModelChange)="pickSection($event)"
            >
              <option value="" disabled>Choose a section</option>
              @for (s of sections; track s.id) {
                <option [value]="s.id">{{ s.label }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Subject" for="qz-subject" required>
            <select
              uiSelect
              id="qz-subject"
              name="subject"
              [disabled]="locked || !sectionId()"
              [(ngModel)]="subjectId"
            >
              <option value="" disabled>Choose a subject</option>
              @for (j of subjects(); track j.id) {
                <option [value]="j.id">{{ j.name }}</option>
              }
            </select>
          </ui-form-field>
        </div>
        <ui-form-field label="Title" for="qz-title" required>
          <input uiInput id="qz-title" name="title" maxlength="200" [(ngModel)]="title" />
        </ui-form-field>
        <ui-form-field label="Instructions" for="qz-instr">
          <textarea
            uiInput
            id="qz-instr"
            name="instr"
            rows="2"
            maxlength="2000"
            [(ngModel)]="instructions"
          ></textarea>
        </ui-form-field>
        <div class="grid gap-4 sm:grid-cols-2">
          <ui-form-field label="Opens on" for="qz-open" required>
            <ui-date-picker id="qz-open" name="open" [(ngModel)]="openDate" />
          </ui-form-field>
          <ui-form-field label="Opening time" for="qz-open-t">
            <input uiInput id="qz-open-t" name="openT" type="time" [(ngModel)]="openTime" />
          </ui-form-field>
          <ui-form-field label="Closes on" for="qz-close" required>
            <ui-date-picker id="qz-close" name="close" [(ngModel)]="closeDate" />
          </ui-form-field>
          <ui-form-field label="Closing time" for="qz-close-t">
            <input uiInput id="qz-close-t" name="closeT" type="time" [(ngModel)]="closeTime" />
          </ui-form-field>
          <ui-form-field label="Time limit (minutes)" for="qz-dur" hint="Leave empty for no limit">
            <input
              uiInput
              id="qz-dur"
              name="dur"
              inputmode="numeric"
              maxlength="3"
              [(ngModel)]="duration"
            />
          </ui-form-field>
          <ui-form-field label="Attempts allowed" for="qz-att">
            <select uiSelect id="qz-att" name="att" [(ngModel)]="attempts">
              @for (n of [1, 2, 3, 4, 5]; track n) {
                <option [ngValue]="n">{{ n }}</option>
              }
            </select>
          </ui-form-field>
        </div>
        <ui-switch
          [(checked)]="shuffle"
          description="Each attempt gets the questions in a new order."
          >Shuffle questions</ui-switch
        >

        <div class="flex items-center justify-between border-t border-border pt-4">
          <h3 class="font-medium text-fg">Questions</h3>
          <span class="text-sm text-fg-muted" data-testid="qz-total">{{ total() }} marks</span>
        </div>
        @if (locked) {
          <p class="rounded-md bg-surface-2 px-3 py-2 text-sm text-fg-muted">
            Students have started this quiz, so its questions can’t change.
          </p>
        }
        @for (q of questions(); track $index; let i = $index) {
          <fieldset
            class="flex flex-col gap-3 rounded-md border border-border p-3"
            [disabled]="locked"
            [attr.aria-label]="'Question ' + (i + 1)"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-sm font-medium text-fg">{{ i + 1 }}. {{ kinds[q.kind] }}</span>
              @if (!locked) {
                <div class="flex gap-1">
                  <button
                    uiButton
                    variant="ghost"
                    size="sm"
                    type="button"
                    [disabled]="i === 0"
                    [attr.aria-label]="'Move question ' + (i + 1) + ' up'"
                    (click)="move(i, -1)"
                  >
                    <ui-icon name="arrow-up" [size]="14" />
                  </button>
                  <button
                    uiButton
                    variant="ghost"
                    size="sm"
                    type="button"
                    [attr.aria-label]="'Remove question ' + (i + 1)"
                    (click)="removeQuestion(i)"
                  >
                    <ui-icon name="trash" [size]="14" />
                  </button>
                </div>
              }
            </div>
            <div class="grid gap-3 sm:grid-cols-6">
              <div class="sm:col-span-5">
                <ui-form-field [label]="'Question ' + (i + 1)" [for]="'qq-' + i">
                  <textarea
                    uiInput
                    rows="2"
                    maxlength="2000"
                    [id]="'qq-' + i"
                    [name]="'qq-' + i"
                    [(ngModel)]="q.prompt"
                  ></textarea>
                </ui-form-field>
              </div>
              <ui-form-field label="Marks" [for]="'qm-' + i">
                <input
                  uiInput
                  type="number"
                  min="1"
                  max="100"
                  [id]="'qm-' + i"
                  [name]="'qm-' + i"
                  [(ngModel)]="q.marks"
                  (ngModelChange)="bump()"
                />
              </ui-form-field>
            </div>
            @switch (q.kind) {
              @case ('true_false') {
                <div class="flex gap-4 text-sm" role="radiogroup" aria-label="Correct answer">
                  <label class="flex items-center gap-2"
                    ><input
                      type="radio"
                      class="size-4 accent-primary-600"
                      [name]="'tf-' + i"
                      [value]="true"
                      [(ngModel)]="q.answer"
                    />
                    True</label
                  >
                  <label class="flex items-center gap-2"
                    ><input
                      type="radio"
                      class="size-4 accent-primary-600"
                      [name]="'tf-' + i"
                      [value]="false"
                      [(ngModel)]="q.answer"
                    />
                    False</label
                  >
                </div>
              }
              @case ('short') {
                <ui-form-field
                  label="Accepted answers"
                  [for]="'qa-' + i"
                  hint="One per line; capitals and extra spaces don’t matter"
                >
                  <textarea
                    uiInput
                    rows="2"
                    [id]="'qa-' + i"
                    [name]="'qa-' + i"
                    [(ngModel)]="q.accepted"
                  ></textarea>
                </ui-form-field>
              }
              @default {
                <ul class="flex flex-col gap-2">
                  @for (o of q.options; track $index; let j = $index) {
                    <li class="flex items-center gap-2">
                      @if (q.kind === 'mcq') {
                        <input
                          type="radio"
                          class="size-4 accent-primary-600"
                          [name]="'qc-' + i"
                          [checked]="q.answer === j"
                          [attr.aria-label]="'Option ' + (j + 1) + ' is correct'"
                          (change)="q.answer = j"
                        />
                      } @else {
                        <input
                          type="checkbox"
                          uiCheckbox
                          [checked]="isMarked(q, j)"
                          [attr.aria-label]="'Option ' + (j + 1) + ' is correct'"
                          (change)="toggle(q, j)"
                        />
                      }
                      <input
                        uiInput
                        maxlength="500"
                        [name]="'qo-' + i + '-' + j"
                        [attr.aria-label]="'Option ' + (j + 1)"
                        [(ngModel)]="q.options[j]"
                      />
                      @if (!locked && q.options.length > 2) {
                        <button
                          uiButton
                          variant="ghost"
                          size="sm"
                          type="button"
                          [attr.aria-label]="'Remove option ' + (j + 1)"
                          (click)="removeOption(q, j)"
                        >
                          <ui-icon name="x" [size]="14" />
                        </button>
                      }
                    </li>
                  }
                </ul>
                @if (!locked && q.options.length < 10) {
                  <button
                    uiButton
                    variant="ghost"
                    size="sm"
                    icon="plus"
                    type="button"
                    class="self-start"
                    (click)="q.options.push('')"
                  >
                    Add option
                  </button>
                }
              }
            }
          </fieldset>
        } @empty {
          <p class="text-sm text-fg-muted">No questions yet. Add one below.</p>
        }
        @if (!locked) {
          <div class="flex flex-wrap gap-2">
            @for (k of kindList; track k) {
              <button
                uiButton
                variant="outline"
                size="sm"
                icon="plus"
                type="button"
                (click)="add(k)"
              >
                {{ kinds[k] }}
              </button>
            }
          </div>
        }
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        @if (!z || z.status === 'draft') {
          <button
            uiButton
            variant="outline"
            type="button"
            [loading]="saving() === 'draft'"
            [disabled]="!!saving()"
            (click)="save(false)"
          >
            Save draft
          </button>
        }
        <button
          uiButton
          type="button"
          [loading]="saving() === 'publish'"
          [disabled]="!!saving()"
          (click)="save(true)"
        >
          {{ z?.status === 'published' ? 'Save' : 'Publish' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class QuizBuilderDrawer {
  protected readonly data = inject<QuizBuilderData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Quiz>>(DialogRef);
  protected readonly z = this.data.quiz;
  protected readonly locked = (this.z?.attempt_count ?? 0) > 0;
  protected readonly kinds = QUESTION_KINDS;
  protected readonly kindList = Object.keys(QUESTION_KINDS) as QuestionKind[];
  protected readonly sections = sectionsOf(this.data.targets);
  protected readonly sectionId = signal(this.z?.section_id ?? '');
  protected readonly subjects = computed(
    () => this.sections.find((s) => s.id === this.sectionId())?.subjects ?? [],
  );
  private readonly opens = fromDueAt(this.z?.opens_at ?? new Date().toISOString());
  private readonly closes = fromDueAt(
    this.z?.closes_at ?? new Date(Date.now() + 7 * 86_400_000).toISOString(),
  );
  protected subjectId = this.z?.subject_id ?? '';
  protected title = this.z?.title ?? '';
  protected instructions = this.z?.instructions ?? '';
  protected openDate: string | null = this.opens.date;
  protected openTime = this.z ? this.opens.time : '08:00';
  protected closeDate: string | null = this.closes.date;
  protected closeTime = this.z ? this.closes.time : '20:00';
  protected duration = this.z?.duration_min?.toString() ?? '';
  protected attempts = this.z?.max_attempts ?? 1;
  protected shuffle = this.z?.shuffle ?? false;
  protected readonly questions = signal<Draft[]>((this.z?.questions ?? []).map(toDraft));
  private readonly tick = signal(0);
  protected readonly total = computed(() => {
    this.tick();
    return this.questions().reduce((t, q) => t + (Number(q.marks) || 0), 0);
  });
  protected readonly saving = signal<'draft' | 'publish' | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    if (this.z && !this.sections.some((s) => s.id === this.z!.section_id))
      this.sections.unshift({
        id: this.z.section_id,
        label: `${this.z.class_name} ${this.z.section_name}`,
        subjects: [{ id: this.z.subject_id, name: this.z.subject_name }],
      });
  }

  protected bump(): void {
    this.tick.update((n) => n + 1);
  }

  protected pickSection(id: string): void {
    this.sectionId.set(id);
    if (!this.subjects().some((j) => j.id === this.subjectId)) this.subjectId = '';
  }

  protected add(kind: QuestionKind): void {
    this.questions.update((qs) => [...qs, toDraft(blankQuestion(kind))]);
  }

  protected removeQuestion(i: number): void {
    this.questions.update((qs) => qs.filter((_, j) => j !== i));
  }

  protected move(i: number, by: number): void {
    this.questions.update((qs) => {
      const out = [...qs];
      [out[i], out[i + by]] = [out[i + by], out[i]];
      return out;
    });
  }

  protected isMarked(q: Draft, j: number): boolean {
    return (q.answer as number[]).includes(j);
  }

  protected toggle(q: Draft, j: number): void {
    const a = q.answer as number[];
    q.answer = a.includes(j) ? a.filter((x) => x !== j) : [...a, j];
  }

  protected removeOption(q: Draft, j: number): void {
    q.options.splice(j, 1);
    if (q.kind === 'mcq')
      q.answer =
        (q.answer as number) === j
          ? 0
          : (q.answer as number) > j
            ? (q.answer as number) - 1
            : q.answer;
    else q.answer = (q.answer as number[]).filter((x) => x !== j).map((x) => (x > j ? x - 1 : x));
  }

  protected async save(publish: boolean): Promise<void> {
    this.error.set(null);
    if (!this.sectionId() || !this.subjectId)
      return this.error.set('Choose a section and subject.');
    if (!this.title.trim()) return this.error.set('Enter a title.');
    if (!this.openDate || !this.closeDate)
      return this.error.set('Choose when the quiz opens and closes.');
    const opens = toDueAt(this.openDate, this.openTime);
    const closes = toDueAt(this.closeDate, this.closeTime);
    if (Date.parse(closes) <= Date.parse(opens))
      return this.error.set('The quiz must close after it opens.');
    const dur = this.duration.trim();
    if (dur && !(/^\d{1,3}$/.test(dur) && +dur >= 1 && +dur <= 300))
      return this.error.set('The time limit must be between 1 and 300 minutes.');
    const qs = this.questions().map((d) => {
      const { accepted, ...q } = d;
      return {
        ...q,
        marks: Number(q.marks),
        answer: q.kind === 'short' ? accepted.split('\n') : q.answer,
      };
    });
    for (const [i, q] of qs.entries()) {
      const p = questionProblem(q);
      if (p) return this.error.set(`Question ${i + 1}: ${p}`);
    }
    if (publish && !qs.length)
      return this.error.set('Add at least one question before publishing.');
    if (this.saving()) return;
    this.saving.set(publish ? 'publish' : 'draft');
    try {
      this.ref.close(
        await this.data.save({
          section_id: this.sectionId(),
          subject_id: this.subjectId,
          title: this.title.trim(),
          instructions: this.instructions.trim() || undefined,
          opens_at: opens,
          closes_at: closes,
          duration_min: dur ? Number(dur) : undefined,
          max_attempts: this.attempts,
          shuffle: this.shuffle,
          questions: this.locked ? undefined : qs.map(cleanQuestion),
          publish,
        }),
      );
    } catch (e) {
      const p = toProblem(e);
      this.error.set(problemMessage(p, { codes: CONTENT_ERRORS, fallback: 'Couldn’t save.' }));
    } finally {
      this.saving.set(null);
    }
  }
}
