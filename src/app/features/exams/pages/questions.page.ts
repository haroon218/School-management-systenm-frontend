import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, firstValueFrom, of } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import {
  DialogService,
  DrawerService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiFormField,
  UiInput,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
} from '../../../shared/ui';
import { QuestionDrawer, type QuestionDrawerData } from '../components/question.drawer';
import { ExamsApi } from '../data-access/exams.api';
import {
  type ChapterCount,
  DIFFICULTIES,
  DIFFICULTY,
  DIFFICULTY_TONE,
  type Difficulty,
  marksLabel,
  QTYPE,
  type Question,
  QUESTION_ERRORS,
  QUESTION_TYPES,
  type QuestionFilter,
  type QuestionList,
  type QuestionType,
} from '../data-access/questions.models';
import type { IdName } from '../data-access/rules.models';

/** `/exams/questions` — the question bank (E8). */
@Component({
  selector: 'app-questions-page',
  imports: [
    FormsModule,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiFormField,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Question bank"
      description="Questions by subject, chapter and difficulty, with answers. Papers are drawn from here."
      [breadcrumbs]="[{ label: 'Exams', link: '/exams' }, { label: 'Question bank' }]"
    >
      <a uiButton variant="outline" icon="file-text" routerLink="/exams/question-papers">
        Question papers
      </a>
      <button uiButton icon="plus" (click)="edit(null)">New question</button>
    </ui-page-header>

    <ui-card class="mb-4">
      <form
        class="grid gap-3 sm:grid-cols-2 lg:grid-cols-6"
        role="search"
        (submit)="$event.preventDefault(); load()"
      >
        <ui-form-field label="Subject" for="f-subject">
          <select
            uiSelect
            id="f-subject"
            name="subject"
            [ngModel]="filter().subject_id ?? ''"
            (ngModelChange)="setFilter({ subject_id: $event || undefined, chapter: undefined })"
          >
            <option value="">All subjects</option>
            @for (s of subjects(); track s.id) {
              <option [value]="s.id">{{ s.name }}</option>
            }
          </select>
        </ui-form-field>
        <ui-form-field label="Chapter" for="f-chapter">
          <select
            uiSelect
            id="f-chapter"
            name="chapter"
            [disabled]="!filter().subject_id"
            [ngModel]="filter().chapter ?? ''"
            (ngModelChange)="setFilter({ chapter: $event || undefined })"
          >
            <option value="">
              {{ filter().subject_id ? 'All chapters' : 'Choose a subject' }}
            </option>
            @for (c of chapters(); track c.chapter) {
              <option [value]="c.chapter">{{ c.chapter || 'No chapter' }} ({{ c.count }})</option>
            }
          </select>
        </ui-form-field>
        <ui-form-field label="Class level" for="f-level">
          <select
            uiSelect
            id="f-level"
            name="level"
            [ngModel]="filter().class_level_id ?? ''"
            (ngModelChange)="setFilter({ class_level_id: $event || undefined })"
          >
            <option value="">Any</option>
            @for (l of levels(); track l.id) {
              <option [value]="l.id">{{ l.name }}</option>
            }
          </select>
        </ui-form-field>
        <ui-form-field label="Type" for="f-type">
          <select
            uiSelect
            id="f-type"
            name="type"
            [ngModel]="filter().type ?? ''"
            (ngModelChange)="setFilter({ type: $event })"
          >
            <option value="">All types</option>
            @for (t of types; track t) {
              <option [value]="t">{{ typeLabel[t] }}</option>
            }
          </select>
        </ui-form-field>
        <ui-form-field label="Difficulty" for="f-diff">
          <select
            uiSelect
            id="f-diff"
            name="difficulty"
            [ngModel]="filter().difficulty ?? ''"
            (ngModelChange)="setFilter({ difficulty: $event })"
          >
            <option value="">Any</option>
            @for (d of difficulties; track d) {
              <option [value]="d">{{ diffLabel[d] }}</option>
            }
          </select>
        </ui-form-field>
        <ui-form-field label="Status" for="f-status">
          <select
            uiSelect
            id="f-status"
            name="status"
            [ngModel]="filter().status || 'active'"
            (ngModelChange)="setFilter({ status: $event })"
          >
            <option value="active">Active</option>
            <option value="archived">Archived</option>
            <option value="all">All</option>
          </select>
        </ui-form-field>
        <ui-form-field class="sm:col-span-2 lg:col-span-6" label="Search" for="f-q">
          <div class="flex gap-2">
            <input
              uiInput
              id="f-q"
              name="q"
              type="search"
              class="flex-1"
              placeholder="Words in the question or topic"
              [ngModel]="search()"
              (ngModelChange)="search.set($event)"
            />
            <button uiButton type="submit" variant="outline" icon="search">Search</button>
          </div>
        </ui-form-field>
      </form>
    </ui-card>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the questions" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!list()) {
      <ui-card><ui-skeleton class="h-64 w-full" /></ui-card>
    } @else if (!list()!.items.length) {
      <ui-card>
        <ui-empty-state
          icon="file-text"
          [title]="filtered() ? 'No questions match' : 'The question bank is empty'"
          [description]="
            filtered()
              ? 'Try another chapter, type or difficulty.'
              : 'Add questions with their answers, then build papers from them.'
          "
        >
          <button uiButton variant="outline" icon="plus" (click)="edit(null)">
            Add a question
          </button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <p class="mb-2 text-sm text-fg-muted" aria-live="polite">{{ summary() }}</p>
      <ui-card flush>
        <table class="w-full text-sm">
          <caption class="sr-only">
            Questions
          </caption>
          <thead>
            <tr class="border-b border-border text-left text-xs text-fg-muted">
              <th scope="col" class="px-4 py-2 font-medium sm:pl-5">Question</th>
              <th scope="col" class="hidden px-2 py-2 font-medium md:table-cell">Type</th>
              <th scope="col" class="px-2 py-2 font-medium">Difficulty</th>
              <th scope="col" class="px-2 py-2 text-right font-medium">Marks</th>
              <th scope="col" class="hidden px-2 py-2 text-right font-medium sm:table-cell">
                Papers
              </th>
              <th scope="col" class="px-4 py-2 sm:pr-5"><span class="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            @for (q of list()!.items; track q.id) {
              <tr class="border-b border-border align-top last:border-0">
                <td class="px-4 py-2.5 sm:pl-5">
                  <p class="line-clamp-2 text-fg">{{ q.body }}</p>
                  <p class="mt-0.5 text-xs text-fg-muted">
                    {{ q.subject_name }}
                    @if (q.chapter) {
                      · {{ q.chapter }}
                    }
                    @if (q.topic) {
                      · {{ q.topic }}
                    }
                    @if (q.class_level_name) {
                      · {{ q.class_level_name }}
                    }
                    @if (q.status === 'archived') {
                      · <span class="text-warning">Archived</span>
                    }
                  </p>
                </td>
                <td class="hidden px-2 py-2.5 whitespace-nowrap text-fg-muted md:table-cell">
                  {{ typeLabel[q.type] }}
                </td>
                <td class="px-2 py-2.5">
                  <ui-badge [tone]="diffTone[q.difficulty]">{{ diffLabel[q.difficulty] }}</ui-badge>
                </td>
                <td class="px-2 py-2.5 text-right tabular-nums">{{ marks(q.marks) }}</td>
                <td class="hidden px-2 py-2.5 text-right text-fg-muted tabular-nums sm:table-cell">
                  {{ q.used_in || '—' }}
                </td>
                <td class="px-4 py-2.5 text-right whitespace-nowrap sm:pr-5">
                  <button
                    uiButton
                    variant="ghost"
                    size="icon"
                    icon="pencil"
                    [attr.aria-label]="'Edit question: ' + q.body"
                    (click)="edit(q)"
                  ></button>
                  <button
                    uiButton
                    variant="ghost"
                    size="icon"
                    icon="trash"
                    [attr.aria-label]="'Delete question: ' + q.body"
                    (click)="remove(q)"
                  ></button>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </ui-card>
      @if (list()!.truncated) {
        <p class="mt-2 text-xs text-fg-muted">
          Showing the first 500. Narrow the filters to see the rest.
        </p>
      }
    }
  `,
})
export class QuestionsPage {
  private readonly api = inject(ExamsApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly types = QUESTION_TYPES;
  protected readonly typeLabel = QTYPE;
  protected readonly difficulties = DIFFICULTIES;
  protected readonly diffLabel = DIFFICULTY;
  protected readonly diffTone = DIFFICULTY_TONE;
  protected readonly marks = marksLabel;

  protected readonly subjects = signal<IdName[]>([]);
  protected readonly levels = signal<IdName[]>([]);
  protected readonly chapters = signal<ChapterCount[]>([]);
  protected readonly list = signal<QuestionList | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly filter = signal<QuestionFilter>({});
  protected readonly search = signal('');

  protected readonly filtered = computed(() => {
    const f = this.filter();
    return (
      !!(f.subject_id || f.chapter || f.class_level_id || f.type || f.difficulty || f.q) ||
      (!!f.status && f.status !== 'active')
    );
  });

  protected readonly summary = computed(() => {
    const items = this.list()?.items ?? [];
    const by = (d: Difficulty) => items.filter((q) => q.difficulty === d).length;
    const n = items.length;
    return `${n} question${n === 1 ? '' : 's'} · ${by('easy')} easy, ${by('medium')} medium, ${by('hard')} hard`;
  });

  constructor() {
    void firstValueFrom(this.api.subjects().pipe(catchError(() => of([] as IdName[])))).then((s) =>
      this.subjects.set(s),
    );
    void firstValueFrom(this.api.classLevels().pipe(catchError(() => of([] as IdName[])))).then(
      (l) => this.levels.set(l),
    );
    void this.load();
  }

  protected setFilter(x: Partial<QuestionFilter>): void {
    const subjectChanged = 'subject_id' in x && x.subject_id !== this.filter().subject_id;
    this.filter.update((f) => ({ ...f, ...x }));
    if (subjectChanged) void this.loadChapters();
    void this.load();
  }

  private async loadChapters(): Promise<void> {
    const s = this.filter().subject_id;
    this.chapters.set([]);
    if (!s) return;
    const c = await firstValueFrom(
      this.api.chapters(s).pipe(catchError(() => of([] as ChapterCount[]))),
    );
    if (this.filter().subject_id === s) this.chapters.set(c);
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.list.set(null);
    const f: QuestionFilter = { ...this.filter(), q: this.search().trim() || undefined };
    this.filter.set(f);
    try {
      this.list.set(await firstValueFrom(this.api.questions(f)));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected edit(q: Question | null): void {
    const f = this.filter();
    this.drawer
      .open<boolean, QuestionDrawerData, QuestionDrawer>(
        QuestionDrawer,
        {
          question: q,
          subjects: this.subjects(),
          levels: this.levels(),
          chapters: this.chapters()
            .map((c) => c.chapter)
            .filter(Boolean),
          defaults: {
            subject_id: f.subject_id ?? '',
            class_level_id: f.class_level_id ?? null,
            chapter: f.chapter ?? '',
            ...(f.type ? { type: f.type as QuestionType } : {}),
            ...(f.difficulty ? { difficulty: f.difficulty as Difficulty } : {}),
          },
          save: async (input) => {
            await firstValueFrom(this.api.saveQuestion(q?.id ?? null, input));
          },
        },
        '40rem',
      )
      .closed.subscribe((ok) => {
        if (!ok) return;
        this.toast.success(q ? 'Question saved' : 'Question added');
        void this.load();
        void this.loadChapters();
      });
  }

  protected async remove(q: Question): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: 'Delete this question?',
      message: q.used_in
        ? `It is used in ${q.used_in} paper${q.used_in === 1 ? '' : 's'}, so it will be archived instead: those papers still print it, and it won't be drawn into new ones.`
        : 'It will be removed from the bank.',
      confirmText: q.used_in ? 'Archive' : 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      const r = await firstValueFrom(this.api.deleteQuestion(q.id));
      this.toast.success(r.outcome === 'archived' ? 'Question archived' : 'Question deleted');
      void this.load();
      void this.loadChapters();
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't delete the question", QUESTION_ERRORS[p.code] ?? p.detail);
    }
  }
}
