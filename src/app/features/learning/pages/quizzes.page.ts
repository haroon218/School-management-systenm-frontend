import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  DrawerService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
} from '../../../shared/ui';
import { LearningNav } from '../components/learning-nav';
import { QuizBuilderDrawer, type QuizBuilderData } from '../components/quiz-builder.drawer';
import { ContentApi } from '../data-access/content.api';
import type { Quiz, QuizSummary } from '../data-access/content.models';
import { sectionsOf, type Target } from '../data-access/homework.models';
import { CONTENT_SET } from '../data-access/homework.perms';

/** `/learning/quizzes` — online quizzes. */
@Component({
  selector: 'app-quizzes-page',
  imports: [
    DatePipe,
    FormsModule,
    HasPermissionDirective,
    LearningNav,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Quizzes"
      description="Short online quizzes, marked automatically."
      [breadcrumbs]="[{ label: 'Learning', link: '/learning' }, { label: 'Quizzes' }]"
    >
      <button *hasPermission="setPerm" uiButton icon="plus" (click)="create()">New quiz</button>
    </ui-page-header>
    <app-learning-nav />

    <div class="mb-4 flex flex-wrap gap-3">
      <select
        uiSelect
        class="sm:w-48!"
        aria-label="Section"
        [ngModel]="section()"
        (ngModelChange)="section.set($event); load()"
      >
        <option value="">All sections</option>
        @for (s of sections(); track s.id) {
          <option [value]="s.id">{{ s.label }}</option>
        }
      </select>
      <select
        uiSelect
        class="sm:w-40!"
        aria-label="Status"
        [ngModel]="status()"
        (ngModelChange)="status.set($event); load()"
      >
        <option value="">Any status</option>
        <option value="published">Published</option>
        <option value="draft">Draft</option>
      </select>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load quizzes" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (items() === null) {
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
          description="Quizzes you set appear here, latest first."
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <ul class="divide-y divide-border">
          @for (z of items(); track z.id) {
            <li>
              <a
                class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-surface-2"
                [routerLink]="['/learning/quizzes', z.id]"
                [attr.data-testid]="'quiz-' + z.title"
              >
                <div class="min-w-0">
                  <p class="font-medium text-fg">
                    {{ z.title }}
                    @if (z.status === 'draft') {
                      <ui-badge tone="neutral" class="ml-1">Draft</ui-badge>
                    }
                  </p>
                  <p class="text-xs text-fg-muted">
                    {{ z.class_name }} {{ z.section_name }} · {{ z.subject_name }} ·
                    {{ z.opens_at | date: 'd MMM, h:mm a' }} –
                    {{ z.closes_at | date: 'd MMM, h:mm a' }}
                  </p>
                </div>
                <span class="text-sm text-fg-muted tabular-nums">
                  {{ z.question_count }} questions · {{ z.total_marks }} marks
                  @if (z.status === 'published') {
                    · {{ z.taken_count }} of {{ z.student_count }} taken
                  }
                </span>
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
  `,
})
export class QuizzesPage {
  private readonly api = inject(ContentApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly setPerm = CONTENT_SET;
  protected readonly section = signal('');
  protected readonly status = signal('');
  protected readonly targets = signal<Target[]>([]);
  protected readonly sections = computed(() => sectionsOf(this.targets()));
  protected readonly items = signal<QuizSummary[] | null>(null);
  protected readonly cursor = signal<string | undefined>(undefined);
  protected readonly more = signal(false);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  constructor() {
    void this.load();
    firstValueFrom(this.api.targets()).then(
      (t) => this.targets.set(t),
      () => undefined,
    );
  }

  private filter() {
    return { section_id: this.section() || undefined, status: this.status() || undefined };
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.items.set(null);
    try {
      const p = await firstValueFrom(this.api.quizzes(this.filter()));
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
      const p = await firstValueFrom(this.api.quizzes({ ...this.filter(), cursor: this.cursor() }));
      if (mine !== this.seq) return;
      this.items.update((i) => [...(i ?? []), ...p.data]);
      this.cursor.set(p.meta.has_more ? p.meta.next_cursor : undefined);
    } catch (e) {
      this.toast.error("Couldn't load more", toProblem(e).detail);
    } finally {
      this.more.set(false);
    }
  }

  protected async create(): Promise<void> {
    let targets = this.targets();
    try {
      if (!targets.length) this.targets.set((targets = await firstValueFrom(this.api.targets())));
    } catch (e) {
      this.toast.error('Couldn’t load your classes', toProblem(e).detail);
      return;
    }
    if (!targets.length) {
      this.toast.info('You aren’t assigned to teach any section this year.');
      return;
    }
    this.drawer
      .open<Quiz, QuizBuilderData, QuizBuilderDrawer>(
        QuizBuilderDrawer,
        { targets, save: (input) => firstValueFrom(this.api.saveQuiz(null, input)) },
        '44rem',
      )
      .closed.subscribe((z) => {
        if (!z) return;
        this.toast.success(z.status === 'published' ? 'Quiz published' : 'Draft saved');
        void this.router.navigate(['/learning/quizzes', z.id]);
      });
  }
}
