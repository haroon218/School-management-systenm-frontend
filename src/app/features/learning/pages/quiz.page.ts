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
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import {
  DialogService,
  DrawerService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiPageHeader,
  UiSkeleton,
} from '../../../shared/ui';
import { AttemptsDrawer, type AttemptsData } from '../components/attempts.drawer';
import { QuizBuilderDrawer, type QuizBuilderData } from '../components/quiz-builder.drawer';
import { ContentApi } from '../data-access/content.api';
import {
  CONTENT_ERRORS,
  QUESTION_KINDS,
  describeResponse,
  type Quiz,
  type QuizRosterEntry,
} from '../data-access/content.models';
import { problemMessage } from '../../../core/http/problem';

/** `/learning/quizzes/:id` — a quiz, its questions and how the class did. */
@Component({
  selector: 'app-quiz-page',
  imports: [DatePipe, UiBadge, UiButton, UiCard, UiEmptyState, UiPageHeader, UiSkeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      [title]="z()?.title ?? 'Quiz'"
      [description]="
        z() ? z()!.class_name + ' ' + z()!.section_name + ' · ' + z()!.subject_name : ''
      "
      [breadcrumbs]="[
        { label: 'Learning', link: '/learning' },
        { label: 'Quizzes', link: '/learning/quizzes' },
        { label: z()?.title ?? 'Quiz' },
      ]"
    >
      @if (z()?.can_edit) {
        @if (!z()!.attempt_count) {
          <button uiButton variant="ghost" icon="trash" (click)="remove()">Delete</button>
        }
        <button uiButton variant="outline" icon="pencil" (click)="edit()">Edit</button>
        @if (z()!.status === 'draft') {
          <button uiButton icon="send" [loading]="publishing()" (click)="publish()">Publish</button>
        }
      }
    </ui-page-header>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load this quiz" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!z()) {
      <ui-card><ui-skeleton class="h-32" /></ui-card>
    } @else {
      @let q = z()!;
      <div class="grid gap-4 lg:grid-cols-3">
        <div class="flex flex-col gap-4">
          <ui-card>
            <dl class="flex flex-col gap-3 text-sm">
              <div>
                <dt class="text-fg-muted">Status</dt>
                <dd>
                  @if (q.status === 'published') {
                    <ui-badge tone="success">Published</ui-badge>
                  } @else {
                    <ui-badge tone="neutral">Draft · families can’t see it yet</ui-badge>
                  }
                </dd>
              </div>
              <div>
                <dt class="text-fg-muted">Open</dt>
                <dd class="text-fg">
                  {{ q.opens_at | date: 'EEE d MMM, h:mm a' }} –
                  {{ q.closes_at | date: 'EEE d MMM, h:mm a' }}
                </dd>
              </div>
              <div>
                <dt class="text-fg-muted">Limits</dt>
                <dd class="text-fg" data-testid="quiz-limits">
                  {{ q.duration_min ? q.duration_min + ' minutes' : 'No time limit' }} ·
                  {{ q.max_attempts }} {{ q.max_attempts === 1 ? 'attempt' : 'attempts' }}
                  {{ q.shuffle ? '· shuffled' : '' }}
                </dd>
              </div>
              <div>
                <dt class="text-fg-muted">Marks</dt>
                <dd class="text-fg">{{ q.total_marks }} from {{ q.question_count }} questions</dd>
              </div>
              @if (q.instructions) {
                <div>
                  <dt class="text-fg-muted">Instructions</dt>
                  <dd class="whitespace-pre-line text-fg">{{ q.instructions }}</dd>
                </div>
              }
            </dl>
          </ui-card>
          <ui-card>
            <h2 class="mb-3 font-medium text-fg">Questions</h2>
            <ol class="flex flex-col gap-3 text-sm">
              @for (x of q.questions; track $index; let i = $index) {
                <li>
                  <p class="text-fg">{{ i + 1 }}. {{ x.prompt }}</p>
                  <p class="text-xs text-fg-muted">
                    {{ kinds[x.kind] }} · {{ x.marks }} {{ x.marks === 1 ? 'mark' : 'marks' }} ·
                    answer: {{ answer(x) }}
                  </p>
                </li>
              } @empty {
                <li class="text-fg-muted">No questions yet.</li>
              }
            </ol>
          </ui-card>
        </div>

        <ui-card class="lg:col-span-2" flush>
          <div
            class="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3"
          >
            <h2 class="font-medium text-fg">Results</h2>
            @if (roster(); as r) {
              <span class="text-sm text-fg-muted" data-testid="quiz-taken">
                {{ taken() }} of {{ r.length }} taken
              </span>
            }
          </div>
          @if (q.status === 'draft') {
            <ui-empty-state
              icon="send"
              title="Not published yet"
              description="Publish the quiz so families can take it."
            />
          } @else if (rosterError(); as err) {
            <ui-empty-state icon="circle-alert" title="Couldn't load results" [description]="err">
              <button uiButton variant="outline" (click)="loadRoster()">Try again</button>
            </ui-empty-state>
          } @else if (!roster()) {
            <div class="flex flex-col gap-2 p-4">
              @for (i of [1, 2, 3]; track i) {
                <ui-skeleton class="h-10" />
              }
            </div>
          } @else if (!roster()!.length) {
            <ui-empty-state icon="users" title="No students in this section" description="" />
          } @else {
            <ul class="divide-y divide-border">
              @for (r of roster(); track r.student_id) {
                <li
                  class="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5"
                  [attr.data-testid]="'res-' + r.full_name"
                >
                  <div class="min-w-0">
                    <p class="text-sm font-medium text-fg">{{ r.full_name }}</p>
                    <p class="text-xs text-fg-muted">
                      {{ r.roll_no ? 'Roll ' + r.roll_no : r.admission_no }} · {{ r.attempts }}
                      {{ r.attempts === 1 ? 'attempt' : 'attempts' }}
                    </p>
                  </div>
                  <div class="flex items-center gap-3">
                    @if (r.in_progress) {
                      <ui-badge tone="warning">In progress</ui-badge>
                    }
                    @if (r.best_score !== null) {
                      <span class="text-sm font-medium text-fg tabular-nums"
                        >{{ r.best_score }}/{{ q.total_marks }}</span
                      >
                    } @else if (!r.in_progress) {
                      <ui-badge tone="neutral">Not taken</ui-badge>
                    }
                    @if (r.attempts) {
                      <button uiButton variant="outline" size="sm" (click)="attempts(r)">
                        Answers
                      </button>
                    }
                  </div>
                </li>
              }
            </ul>
          }
        </ui-card>
      </div>
    }
  `,
})
export class QuizPage {
  readonly id = input.required<string>();
  private readonly api = inject(ContentApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly kinds = QUESTION_KINDS;
  protected readonly z = signal<Quiz | null>(null);
  protected readonly roster = signal<QuizRosterEntry[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly rosterError = signal<string | null>(null);
  protected readonly publishing = signal(false);

  constructor() {
    effect(() => {
      this.id();
      untracked(() => void this.load());
    });
  }

  protected taken(): number {
    return (this.roster() ?? []).filter((r) => r.attempts > 0).length;
  }

  protected answer(x: Quiz['questions'][number]): string {
    return describeResponse(x, x.answer);
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.z.set(null);
    this.roster.set(null);
    try {
      const z = await firstValueFrom(this.api.quiz(this.id()));
      this.z.set(z);
      if (z.status === 'published') void this.loadRoster();
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  async loadRoster(): Promise<void> {
    this.rosterError.set(null);
    this.roster.set(null);
    try {
      this.roster.set(await firstValueFrom(this.api.results(this.id())));
    } catch (e) {
      this.rosterError.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async edit(): Promise<void> {
    let targets;
    try {
      targets = await firstValueFrom(this.api.targets());
    } catch (e) {
      this.toast.error('Couldn’t load your classes', toProblem(e).detail);
      return;
    }
    const before = this.z()!.status;
    this.drawer
      .open<Quiz, QuizBuilderData, QuizBuilderDrawer>(
        QuizBuilderDrawer,
        {
          targets,
          quiz: this.z()!,
          save: (input) => firstValueFrom(this.api.saveQuiz(this.id(), input)),
        },
        '44rem',
      )
      .closed.subscribe((z) => {
        if (!z) return;
        this.toast.success(
          z.status === 'published' && before === 'draft' ? 'Quiz published' : 'Saved',
        );
        void this.load();
      });
  }

  protected async publish(): Promise<void> {
    this.publishing.set(true);
    try {
      await firstValueFrom(this.api.publishQuiz(this.id()));
      this.toast.success('Quiz published', 'Families can take it while it is open.');
      void this.load();
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t publish', problemMessage(p, { codes: CONTENT_ERRORS }));
    } finally {
      this.publishing.set(false);
    }
  }

  protected async remove(): Promise<void> {
    const ok = await this.dialog.confirm({
      title: 'Delete this quiz?',
      message: 'The quiz and its questions are removed.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.removeQuiz(this.id()));
      this.toast.success('Quiz deleted');
      void this.router.navigate(['/learning/quizzes']);
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t delete', CONTENT_ERRORS[p.code] ?? p.detail);
    }
  }

  protected attempts(r: QuizRosterEntry): void {
    this.drawer.open<void, AttemptsData, AttemptsDrawer>(
      AttemptsDrawer,
      {
        name: r.full_name,
        load: () => firstValueFrom(this.api.studentAttempts(this.id(), r.student_id)),
      },
      '36rem',
    );
  }
}
