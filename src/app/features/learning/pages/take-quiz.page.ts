import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import {
  DialogService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCheckbox,
  UiEmptyState,
  UiInput,
  UiPageHeader,
  UiSkeleton,
} from '../../../shared/ui';
import { AttemptReview } from '../components/attempt-review';
import { ContentApi } from '../data-access/content.api';
import {
  CONTENT_ERRORS,
  QUIZ_STATE,
  countdown,
  type AttemptQuestion,
  type MyQuiz,
  type ResponseValue,
} from '../data-access/content.models';
import { FamilyChildren } from '../data-access/family-children';

/** `/learning/my/quizzes/:id?student=` — take a quiz for a child, or see past attempts. */
@Component({
  selector: 'app-take-quiz-page',
  imports: [
    AttemptReview,
    DatePipe,
    FormsModule,
    UiBadge,
    UiButton,
    UiCard,
    UiCheckbox,
    UiEmptyState,
    UiInput,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      [title]="z()?.title ?? 'Quiz'"
      [description]="
        z() ? z()!.subject_name + ' · ' + z()!.class_name + ' ' + z()!.section_name : ''
      "
      [breadcrumbs]="[
        { label: 'Quizzes', link: '/learning/my/quizzes' },
        { label: z()?.title ?? 'Quiz' },
      ]"
    />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the quiz" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!z()) {
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    } @else if (z()!.current; as cur) {
      <div
        class="sticky top-0 z-10 mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-surface px-4 py-3"
      >
        <span class="text-sm text-fg-muted">
          Attempt {{ cur.attempt_no }} of {{ z()!.max_attempts }} · {{ answered() }} of
          {{ cur.questions!.length }} answered ·
          <span data-testid="save-state">{{ saveState() }}</span>
        </span>
        <span
          class="font-medium tabular-nums"
          [class.text-danger]="remaining() < 60_000"
          [class.text-fg]="remaining() >= 60_000"
          role="timer"
          aria-label="Time left"
          data-testid="timer"
          >{{ clock() }}</span
        >
      </div>
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault()">
        @for (q of cur.questions!; track q.id; let i = $index) {
          <ui-card>
            <fieldset [attr.aria-label]="'Question ' + (i + 1)">
              <legend class="mb-3 text-sm font-medium text-fg">
                {{ i + 1 }}. {{ q.prompt }}
                <span class="font-normal text-fg-muted"
                  >({{ q.marks }} {{ q.marks === 1 ? 'mark' : 'marks' }})</span
                >
              </legend>
              @switch (q.kind) {
                @case ('short') {
                  <input
                    uiInput
                    maxlength="500"
                    [attr.aria-label]="'Answer to question ' + (i + 1)"
                    [ngModel]="responses()[q.id] ?? ''"
                    (ngModelChange)="answer(q.id, $event)"
                    [ngModelOptions]="{ standalone: true }"
                  />
                }
                @case ('true_false') {
                  <div class="flex gap-6 text-sm">
                    @for (v of [true, false]; track v) {
                      <label class="flex items-center gap-2">
                        <input
                          type="radio"
                          class="size-4 accent-primary-600"
                          [name]="'r-' + q.id"
                          [checked]="responses()[q.id] === v"
                          (change)="answer(q.id, v)"
                        />
                        {{ v ? 'True' : 'False' }}
                      </label>
                    }
                  </div>
                }
                @default {
                  <ul class="flex flex-col gap-2 text-sm">
                    @for (o of q.options; track $index; let j = $index) {
                      <li>
                        <label class="flex items-center gap-2">
                          @if (q.kind === 'mcq') {
                            <input
                              type="radio"
                              class="size-4 accent-primary-600"
                              [name]="'r-' + q.id"
                              [checked]="responses()[q.id] === j"
                              (change)="answer(q.id, j)"
                            />
                          } @else {
                            <input
                              type="checkbox"
                              uiCheckbox
                              [checked]="picked(q, j)"
                              (change)="toggle(q, j)"
                            />
                          }
                          {{ o }}
                        </label>
                      </li>
                    }
                  </ul>
                }
              }
            </fieldset>
          </ui-card>
        }
        <div class="flex justify-end">
          <button
            uiButton
            icon="send"
            type="button"
            [loading]="submitting()"
            (click)="submit(false)"
          >
            Submit answers
          </button>
        </div>
      </form>
    } @else {
      @let q = z()!;
      <ui-card class="mb-4">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <dl class="flex flex-col gap-2 text-sm">
            <div class="flex items-center gap-2">
              <ui-badge [tone]="states[q.state].tone" data-testid="quiz-state">{{
                states[q.state].label
              }}</ui-badge>
              <span class="text-fg-muted">
                {{ q.opens_at | date: 'EEE d MMM, h:mm a' }} –
                {{ q.closes_at | date: 'EEE d MMM, h:mm a' }}
              </span>
            </div>
            <div class="text-fg">
              {{ q.question_count }} questions · {{ q.total_marks }} marks ·
              {{ q.duration_min ? q.duration_min + ' minutes' : 'no time limit' }} ·
              {{ q.attempts.length }} of {{ q.max_attempts }}
              {{ q.max_attempts === 1 ? 'attempt' : 'attempts' }} used
            </div>
            @if (q.instructions) {
              <p class="whitespace-pre-line text-fg-muted">{{ q.instructions }}</p>
            }
          </dl>
          @if (q.can_start) {
            <button uiButton [loading]="starting()" (click)="begin()">
              {{ q.attempts.length ? 'Try again' : 'Start quiz' }}
            </button>
          }
        </div>
      </ui-card>
      @for (a of q.attempts; track a.id) {
        <ui-card class="mb-4">
          <h2
            class="mb-2 text-sm font-medium text-fg"
            [attr.data-testid]="'attempt-' + a.attempt_no"
          >
            Attempt {{ a.attempt_no }}: {{ a.score }}/{{ a.total_marks }} ·
            {{ a.submitted_at | date: 'd MMM, h:mm a' }}
          </h2>
          @if (a.questions?.length) {
            <app-attempt-review [questions]="a.questions!" />
          } @else {
            <p class="text-sm text-fg-muted">The answers are shown once the quiz closes.</p>
          }
        </ui-card>
      }
    }
  `,
})
export class TakeQuizPage {
  readonly id = input.required<string>();
  readonly student = input<string>();
  private readonly api = inject(ContentApi);
  private readonly fam = inject(FamilyChildren);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(DialogService);
  protected readonly states = QUIZ_STATE;
  protected readonly z = signal<MyQuiz | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly starting = signal(false);
  protected readonly submitting = signal(false);
  protected readonly responses = signal<Record<string, ResponseValue>>({});
  protected readonly saveState = signal('All answers saved');
  private readonly now = signal(Date.now());
  protected readonly remaining = computed(() => {
    const cur = this.z()?.current;
    return cur ? Date.parse(cur.deadline_at) - this.now() : 0;
  });
  protected readonly clock = computed(() => countdown(this.remaining()));
  protected readonly answered = computed(() => {
    const r = this.responses();
    return Object.keys(r).filter(
      (k) => r[k] !== '' && !(Array.isArray(r[k]) && !(r[k] as []).length),
    ).length;
  });
  private saveTimer?: ReturnType<typeof setTimeout>;
  private dirty = false;

  constructor() {
    const tick = setInterval(() => {
      this.now.set(Date.now());
      if (this.z()?.current && this.remaining() <= 0 && !this.submitting()) void this.submit(true);
    }, 1000);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(tick);
      clearTimeout(this.saveTimer);
      if (this.dirty) void this.flush();
    });
    effect(() => {
      this.id();
      this.student();
      untracked(() => void this.load());
    });
  }

  private studentId(): string {
    return this.student() || this.fam.selected();
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.z.set(null);
    let sid = this.studentId();
    if (!sid) sid = await this.fam.ensure();
    try {
      this.show(await firstValueFrom(this.api.myQuiz(this.id(), sid)));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  private show(z: MyQuiz): void {
    this.z.set(z);
    const r: Record<string, ResponseValue> = {};
    for (const q of z.current?.questions ?? []) if (q.response !== null) r[q.id] = q.response;
    this.responses.set(r);
    this.now.set(Date.now());
  }

  protected picked(q: AttemptQuestion, j: number): boolean {
    const v = this.responses()[q.id];
    return Array.isArray(v) && (v as number[]).includes(j);
  }

  protected toggle(q: AttemptQuestion, j: number): void {
    const v = (this.responses()[q.id] as number[] | undefined) ?? [];
    this.answer(q.id, v.includes(j) ? v.filter((x) => x !== j) : [...v, j].sort((a, b) => a - b));
  }

  protected answer(id: string, v: ResponseValue): void {
    this.responses.update((r) => ({ ...r, [id]: v }));
    this.dirty = true;
    this.saveState.set('Saving…');
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.flush(), 1200);
  }

  /** Saves the answers so far (not submitted). */
  private async flush(): Promise<void> {
    const cur = this.z()?.current;
    if (!cur || !this.dirty) return;
    this.dirty = false;
    try {
      await firstValueFrom(
        this.api.save(this.id(), cur.id, this.studentId(), this.responses(), false),
      );
      if (!this.dirty) this.saveState.set('All answers saved');
    } catch (e) {
      const p = toProblem(e);
      if (p.code === 'time_up' || p.code === 'attempt_submitted') {
        this.toast.info(CONTENT_ERRORS[p.code]);
        void this.load();
        return;
      }
      this.dirty = true;
      this.saveState.set('Not saved yet');
    }
  }

  protected async begin(): Promise<void> {
    this.starting.set(true);
    try {
      this.show(await firstValueFrom(this.api.start(this.id(), this.studentId())));
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t start the quiz', CONTENT_ERRORS[p.code] ?? p.detail);
    } finally {
      this.starting.set(false);
    }
  }

  protected async submit(timeUp: boolean): Promise<void> {
    const cur = this.z()?.current;
    if (!cur || this.submitting()) return;
    if (!timeUp) {
      const left = cur.questions!.length - this.answered();
      const ok = await this.dialog.confirm({
        title: 'Submit your answers?',
        message: left
          ? `${left} ${left === 1 ? 'question is' : 'questions are'} still unanswered. You can’t change answers after submitting.`
          : 'You can’t change answers after submitting.',
        confirmText: 'Submit',
      });
      if (!ok) return;
    }
    this.submitting.set(true);
    clearTimeout(this.saveTimer);
    this.dirty = false;
    try {
      const z = await firstValueFrom(
        this.api.save(this.id(), cur.id, this.studentId(), this.responses(), true),
      );
      const done = z.attempts.find((a) => a.id === cur.id);
      this.toast.success(
        timeUp ? 'Time is up — answers submitted' : 'Answers submitted',
        done ? `Score: ${done.score}/${done.total_marks}` : undefined,
      );
      this.show(z);
    } catch (e) {
      const p = toProblem(e);
      if (p.code === 'time_up' || p.code === 'attempt_submitted') {
        this.toast.info(CONTENT_ERRORS[p.code]);
        void this.load();
      } else {
        this.dirty = true;
        this.toast.error('Couldn’t submit', CONTENT_ERRORS[p.code] ?? p.detail);
      }
    } finally {
      this.submitting.set(false);
    }
  }
}
