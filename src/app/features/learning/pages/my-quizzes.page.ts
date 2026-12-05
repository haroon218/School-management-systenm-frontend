import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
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
import { ChildSelect } from '../components/child-select';
import { LearningNav } from '../components/learning-nav';
import { ContentApi } from '../data-access/content.api';
import { QUIZ_STATE, type MyQuizSummary } from '../data-access/content.models';
import { FamilyChildren } from '../data-access/family-children';

/** `/learning/my/quizzes` — the child's quizzes. */
@Component({
  selector: 'app-my-quizzes-page',
  imports: [
    ChildSelect,
    DatePipe,
    LearningNav,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Quizzes"
      description="Take quizzes while they are open and see the marks."
    />
    <app-learning-nav family />

    @if (fam.error() || error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load quizzes" [description]="err">
          <button uiButton variant="outline" (click)="start()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (fam.children() && !fam.children()!.length) {
      <ui-card>
        <ui-empty-state
          icon="users"
          title="No children linked"
          description="Ask the school to link your account to your child’s record."
        />
      </ui-card>
    } @else {
      <div class="mb-4"><app-child-select (changed)="load()" /></div>
      @if (items() === null) {
        <ui-card
          ><div class="flex flex-col gap-2">
            @for (i of [1, 2, 3]; track i) {
              <ui-skeleton class="h-12" />
            }</div
        ></ui-card>
      } @else if (!items()!.length) {
        <ui-card>
          <ui-empty-state
            icon="clipboard"
            title="No quizzes yet"
            description="Quizzes the teachers publish show up here."
          />
        </ui-card>
      } @else {
        <ui-card flush>
          <ul class="divide-y divide-border">
            @for (z of items(); track z.id) {
              <li>
                <a
                  class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-surface-2"
                  [routerLink]="['/learning/my/quizzes', z.id]"
                  [queryParams]="{ student: fam.selected() }"
                  [attr.data-testid]="'my-quiz-' + z.title"
                >
                  <div class="min-w-0">
                    <p class="font-medium text-fg">{{ z.title }}</p>
                    <p class="text-xs text-fg-muted">
                      {{ z.subject_name }} · closes {{ z.closes_at | date: 'EEE d MMM, h:mm a' }} ·
                      {{ z.question_count }} questions
                      {{ z.duration_min ? '· ' + z.duration_min + ' min' : '' }}
                    </p>
                  </div>
                  <div class="flex items-center gap-2">
                    @if (z.best_score !== null) {
                      <span class="text-sm text-fg tabular-nums"
                        >{{ z.best_score }}/{{ z.total_marks }}</span
                      >
                    }
                    <ui-badge [tone]="states[z.state].tone">{{ states[z.state].label }}</ui-badge>
                  </div>
                </a>
              </li>
            }
          </ul>
        </ui-card>
        @if (cursor()) {
          <div class="mt-4 flex justify-center">
            <button uiButton variant="outline" [loading]="more()" (click)="loadMore()">
              Load more
            </button>
          </div>
        }
      }
    }
  `,
})
export class MyQuizzesPage {
  private readonly api = inject(ContentApi);
  private readonly toast = inject(ToastService);
  protected readonly fam = inject(FamilyChildren);
  protected readonly states = QUIZ_STATE;
  protected readonly items = signal<MyQuizSummary[] | null>(null);
  protected readonly cursor = signal<string | undefined>(undefined);
  protected readonly more = signal(false);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  constructor() {
    void this.start();
  }

  async start(): Promise<void> {
    this.error.set(null);
    if (await this.fam.ensure()) void this.load();
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.items.set(null);
    try {
      const p = await firstValueFrom(this.api.myQuizzes(this.fam.selected()));
      if (mine !== this.seq) return;
      this.items.set(p.data);
      this.cursor.set(p.meta.has_more ? p.meta.next_cursor : undefined);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async loadMore(): Promise<void> {
    const mine = this.seq;
    this.more.set(true);
    try {
      const p = await firstValueFrom(this.api.myQuizzes(this.fam.selected(), this.cursor()));
      if (mine !== this.seq) return;
      this.items.update((i) => [...(i ?? []), ...p.data]);
      this.cursor.set(p.meta.has_more ? p.meta.next_cursor : undefined);
    } catch (e) {
      this.toast.error("Couldn't load more", toProblem(e).detail);
    } finally {
      this.more.set(false);
    }
  }
}
