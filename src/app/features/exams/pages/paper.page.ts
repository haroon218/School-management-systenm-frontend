import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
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
  UiIcon,
  UiInput,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
} from '../../../shared/ui';
import {
  QuestionPickerDrawer,
  type QuestionPickerData,
} from '../components/question-picker.drawer';
import { ExamsApi } from '../data-access/exams.api';
import {
  addQuestions,
  type BlueprintSection,
  blueprintCount,
  blueprintErrors,
  type ChapterCount,
  DIFFICULTIES,
  DIFFICULTY,
  DIFFICULTY_TONE,
  emptyRule,
  firstNumber,
  marksLabel,
  metaErrors,
  moveQuestion,
  optionLetter,
  type PaperMeta,
  type PaperRule,
  type PaperSectionFull,
  paperPayload,
  paperQuestionCount,
  paperTotal,
  type QPaper,
  type QPaperStatus,
  QTYPE,
  type Question,
  QUESTION_ERRORS,
  QUESTION_TYPES,
  removeQuestion,
  replaceQuestion,
  ruleLabel,
  ruleSupply,
  type Shortfall,
  starterBlueprint,
  swapCandidates,
} from '../data-access/questions.models';
import type { IdName } from '../data-access/rules.models';

const EMPTY_META: PaperMeta = {
  name: '',
  subject_id: '',
  class_level_id: null,
  duration_minutes: 60,
  instructions: 'Answer all questions.',
};

/** `/exams/question-papers/new` and `/:id` — build a paper from a blueprint, then adjust it (E8). */
@Component({
  selector: 'app-paper-page',
  imports: [
    FormsModule,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiFormField,
    UiIcon,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      [title]="isNew() ? 'New question paper' : meta().name || 'Question paper'"
      [description]="
        isNew()
          ? 'Set out the sections, draw questions from the bank, then adjust and save.'
          : 'Draft papers can be changed; a final paper keeps its questions as they were.'
      "
      [breadcrumbs]="[
        { label: 'Exams', link: '/exams' },
        { label: 'Question papers', link: '/exams/question-papers' },
        { label: isNew() ? 'New' : meta().name || 'Paper' },
      ]"
    >
      @if (savedId(); as sid) {
        <a
          uiButton
          variant="outline"
          icon="printer"
          [routerLink]="['/exams/question-papers', sid, 'print']"
        >
          Print
        </a>
      }
    </ui-page-header>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the paper" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (loading()) {
      <ui-card><ui-skeleton class="h-72 w-full" /></ui-card>
    } @else {
      @if (status() === 'final') {
        <div
          class="mb-4 flex flex-wrap items-center gap-3 rounded-md border border-border bg-surface-2 px-4 py-3 text-sm"
        >
          <ui-icon name="lock" [size]="16" class="text-fg-muted" />
          <span class="flex-1 text-fg">
            This paper is final. Its questions stay as they were when it was made final.
          </span>
          <button uiButton variant="outline" size="sm" [loading]="saving()" (click)="save('draft')">
            Move back to draft
          </button>
        </div>
      }
      @if (missing()) {
        <p role="status" class="mb-4 rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">
          {{ missing() }} question{{ missing() === 1 ? ' is' : 's are' }} no longer in the bank and
          {{ missing() === 1 ? 'was' : 'were' }} left out.
        </p>
      }

      <fieldset [disabled]="locked()" class="contents">
        <ui-card class="mb-4">
          <h2 class="mb-3 text-base font-semibold text-fg">Details</h2>
          <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <ui-form-field
              class="sm:col-span-2"
              label="Name"
              for="p-name"
              required
              [error]="mErr('name')"
            >
              <input
                uiInput
                id="p-name"
                name="name"
                maxlength="120"
                placeholder="e.g. Class 5 Maths – unit test 2"
                [ngModel]="meta().name"
                (ngModelChange)="patchMeta({ name: $event })"
              />
            </ui-form-field>
            <ui-form-field label="Subject" for="p-subject" required [error]="mErr('subject_id')">
              <select
                uiSelect
                id="p-subject"
                name="subject"
                [ngModel]="meta().subject_id"
                (ngModelChange)="setSubject($event, meta().class_level_id)"
              >
                <option value="">Choose…</option>
                @for (s of subjects(); track s.id) {
                  <option [value]="s.id">{{ s.name }}</option>
                }
              </select>
            </ui-form-field>
            <ui-form-field label="Class level" for="p-level">
              <select
                uiSelect
                id="p-level"
                name="level"
                [ngModel]="meta().class_level_id ?? ''"
                (ngModelChange)="setSubject(meta().subject_id, $event || null)"
              >
                <option value="">Any class level</option>
                @for (l of levels(); track l.id) {
                  <option [value]="l.id">{{ l.name }}</option>
                }
              </select>
            </ui-form-field>
            <ui-form-field label="Time (minutes)" for="p-time" [error]="mErr('duration_minutes')">
              <input
                uiInput
                id="p-time"
                name="time"
                type="number"
                min="0"
                max="600"
                [ngModel]="meta().duration_minutes"
                (ngModelChange)="patchMeta({ duration_minutes: num($event) })"
              />
            </ui-form-field>
            <ui-form-field
              class="sm:col-span-2 lg:col-span-3"
              label="Instructions to students"
              for="p-ins"
              [error]="mErr('instructions')"
            >
              <textarea
                uiInput
                id="p-ins"
                name="instructions"
                rows="2"
                maxlength="1000"
                [ngModel]="meta().instructions"
                (ngModelChange)="patchMeta({ instructions: $event })"
              ></textarea>
            </ui-form-field>
          </div>
        </ui-card>

        <ui-card class="mb-4">
          <div class="mb-3 flex flex-wrap items-center gap-3">
            <div class="flex-1">
              <h2 class="text-base font-semibold text-fg">Blueprint</h2>
              <p class="text-sm text-fg-muted">
                How many questions of each kind each section takes. Narrow rules are filled first;
                questions used in fewer papers come first.
              </p>
            </div>
            <span class="text-sm text-fg-muted tabular-nums">{{ wanted() }} questions</span>
          </div>

          @if (!meta().subject_id) {
            <p class="mb-3 text-sm text-fg-muted">Choose the subject to see what the bank holds.</p>
          } @else if (poolLoaded()) {
            <p class="mb-3 text-sm text-fg-muted">
              The bank has {{ pool().length }} active question{{
                pool().length === 1 ? '' : 's'
              }}
              for this subject{{ meta().class_level_id ? ' and class level' : '' }}.
              @if (!pool().length) {
                <a class="text-primary-600 hover:underline" routerLink="/exams/questions"
                  >Add some</a
                >.
              }
            </p>
          }

          <div class="flex flex-col gap-4">
            @for (s of blueprint(); track $index; let si = $index) {
              <div class="rounded-md border border-border p-3">
                <div class="mb-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
                  <ui-form-field
                    label="Section"
                    [for]="'bs-t' + si"
                    [error]="bErr('s' + si + '.title')"
                  >
                    <input
                      uiInput
                      [id]="'bs-t' + si"
                      [name]="'bs-t' + si"
                      maxlength="80"
                      [ngModel]="s.title"
                      (ngModelChange)="patchSection(si, { title: $event })"
                    />
                  </ui-form-field>
                  <ui-form-field label="Section instructions" [for]="'bs-i' + si">
                    <input
                      uiInput
                      [id]="'bs-i' + si"
                      [name]="'bs-i' + si"
                      maxlength="300"
                      placeholder="Optional"
                      [ngModel]="s.instructions"
                      (ngModelChange)="patchSection(si, { instructions: $event })"
                    />
                  </ui-form-field>
                  <button
                    uiButton
                    variant="ghost"
                    size="icon"
                    icon="trash"
                    class="self-end"
                    [disabled]="blueprint().length <= 1"
                    [attr.aria-label]="'Remove section ' + (s.title || si + 1)"
                    (click)="removeSection(si)"
                  ></button>
                </div>
                <table class="w-full text-sm">
                  <caption class="sr-only">
                    Rules for
                    {{
                      s.title || 'section ' + (si + 1)
                    }}
                  </caption>
                  <thead>
                    <tr class="text-left text-xs text-fg-muted">
                      <th scope="col" class="pb-1 font-medium">Type</th>
                      <th scope="col" class="pb-1 pl-2 font-medium">Difficulty</th>
                      <th scope="col" class="hidden pb-1 pl-2 font-medium sm:table-cell">
                        Chapter
                      </th>
                      <th scope="col" class="pb-1 pl-2 font-medium">How many</th>
                      <th scope="col"><span class="sr-only">Remove</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (r of s.rules; track $index; let ri = $index) {
                      <tr>
                        <td class="py-1">
                          <select
                            uiSelect
                            [name]="'r-type' + si + '-' + ri"
                            aria-label="Type"
                            [ngModel]="r.type"
                            (ngModelChange)="patchRule(si, ri, { type: $event })"
                          >
                            <option value="">Any type</option>
                            @for (t of types; track t) {
                              <option [value]="t">{{ typeLabel[t] }}</option>
                            }
                          </select>
                        </td>
                        <td class="py-1 pl-2">
                          <select
                            uiSelect
                            [name]="'r-diff' + si + '-' + ri"
                            aria-label="Difficulty"
                            [ngModel]="r.difficulty"
                            (ngModelChange)="patchRule(si, ri, { difficulty: $event })"
                          >
                            <option value="">Any</option>
                            @for (d of difficulties; track d) {
                              <option [value]="d">{{ diffLabel[d] }}</option>
                            }
                          </select>
                        </td>
                        <td class="hidden py-1 pl-2 sm:table-cell">
                          <select
                            uiSelect
                            [name]="'r-ch' + si + '-' + ri"
                            aria-label="Chapter"
                            [ngModel]="r.chapter"
                            (ngModelChange)="patchRule(si, ri, { chapter: $event })"
                          >
                            <option value="">Any chapter</option>
                            @for (c of chapters(); track c.chapter) {
                              @if (c.chapter) {
                                <option [value]="c.chapter">{{ c.chapter }}</option>
                              }
                            }
                          </select>
                        </td>
                        <td class="py-1 pl-2">
                          <div class="flex items-center gap-2">
                            <input
                              uiInput
                              class="w-20"
                              type="number"
                              min="1"
                              max="100"
                              aria-label="How many"
                              [name]="'r-n' + si + '-' + ri"
                              [attr.aria-invalid]="!!bErr('s' + si + '.r' + ri + '.count')"
                              [ngModel]="r.count"
                              (ngModelChange)="patchRule(si, ri, { count: num($event) })"
                            />
                            @if (poolLoaded()) {
                              <span
                                class="text-xs whitespace-nowrap"
                                [class.text-fg-muted]="supply(r) >= r.count"
                                [class.text-warning]="supply(r) < r.count"
                              >
                                of {{ supply(r) }}
                              </span>
                            }
                          </div>
                        </td>
                        <td class="py-1 pl-1 text-right">
                          <button
                            uiButton
                            variant="ghost"
                            size="icon"
                            icon="x"
                            [disabled]="s.rules.length <= 1"
                            aria-label="Remove rule"
                            (click)="removeRule(si, ri)"
                          ></button>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
                <button
                  uiButton
                  variant="ghost"
                  size="sm"
                  icon="plus"
                  class="mt-1"
                  [disabled]="s.rules.length >= 10"
                  (click)="addRule(si)"
                >
                  Add rule
                </button>
              </div>
            }
          </div>
          @if (bErr('sections'); as e) {
            <p role="alert" class="mt-2 text-sm text-danger">{{ e }}</p>
          }
          <div class="mt-4 flex flex-wrap gap-2">
            <button
              uiButton
              variant="outline"
              icon="plus"
              [disabled]="blueprint().length >= 10"
              (click)="addSection()"
            >
              Add section
            </button>
            <span class="flex-1"></span>
            @if (paperCount()) {
              <button
                uiButton
                variant="outline"
                icon="rotate-ccw"
                [loading]="drawing()"
                (click)="draw(true)"
              >
                Draw again
              </button>
            }
            <button uiButton [loading]="drawing()" (click)="draw(false)">
              {{ paperCount() ? 'Redraw from blueprint' : 'Draw questions' }}
            </button>
          </div>
        </ui-card>
      </fieldset>

      @if (shortfalls().length) {
        <div role="status" class="mb-4 rounded-md bg-warning-soft px-4 py-3 text-sm text-warning">
          <p class="font-medium">The bank couldn't fill every rule:</p>
          <ul class="mt-1 list-disc pl-5">
            @for (s of shortfalls(); track s.section + '-' + s.rule) {
              <li>
                {{ blueprint()[s.section]?.title || 'Section ' + (s.section + 1) }}:
                {{ shortLabel(s) }} — found {{ s.found }} of {{ s.wanted }}
              </li>
            }
          </ul>
        </div>
      }

      <section aria-labelledby="paper-h" class="mb-24">
        <div class="mb-3 flex items-center gap-3">
          <h2 id="paper-h" class="flex-1 text-base font-semibold text-fg">Paper</h2>
          <span class="text-sm text-fg-muted tabular-nums">
            {{ paperCount() }} question{{ paperCount() === 1 ? '' : 's' }} ·
            {{ marks(total()) }} marks
          </span>
        </div>
        @if (!sections().length) {
          <ui-card>
            <ui-empty-state
              icon="file-text"
              title="No questions yet"
              description="Choose the subject and draw questions from the blueprint. You can then reorder, swap or remove them."
            />
          </ui-card>
        } @else {
          <div class="flex flex-col gap-4">
            @for (s of sections(); track $index; let si = $index) {
              <ui-card>
                <div class="mb-2 flex items-baseline gap-3 border-b border-border pb-2">
                  <h3 class="flex-1 font-semibold text-fg">{{ s.title }}</h3>
                  <span class="text-sm text-fg-muted tabular-nums">{{ marks(s.marks) }} marks</span>
                  @if (!locked()) {
                    <button uiButton variant="ghost" size="sm" icon="plus" (click)="pick(si)">
                      Add questions
                    </button>
                  }
                </div>
                @if (s.instructions) {
                  <p class="mb-2 text-sm text-fg-muted italic">{{ s.instructions }}</p>
                }
                @if (!s.questions.length) {
                  <p class="py-3 text-sm text-fg-muted">No questions in this section.</p>
                }
                <ol class="flex flex-col divide-y divide-border">
                  @for (q of s.questions; track q.id; let qi = $index; let last = $last) {
                    <li class="flex gap-3 py-2.5">
                      <span class="w-6 shrink-0 text-sm font-semibold text-fg tabular-nums">
                        {{ number(si) + qi }}.
                      </span>
                      <div class="min-w-0 flex-1">
                        <p class="text-sm whitespace-pre-line text-fg">{{ q.body }}</p>
                        @if (q.type === 'mcq') {
                          <p class="mt-1 grid gap-x-4 text-sm text-fg-muted sm:grid-cols-2">
                            @for (o of q.options; track $index; let oi = $index) {
                              <span [class.text-success]="o.correct"
                                >({{ letter(oi) }}) {{ o.text }}</span
                              >
                            }
                          </p>
                        }
                        <p class="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-fg-muted">
                          <span>{{ typeLabel[q.type] }}</span>
                          <ui-badge [tone]="diffTone[q.difficulty]">{{
                            diffLabel[q.difficulty]
                          }}</ui-badge>
                          @if (q.chapter) {
                            <span>{{ q.chapter }}</span>
                          }
                          @if (q.status === 'archived') {
                            <ui-badge tone="warning">Archived</ui-badge>
                          }
                        </p>
                      </div>
                      <span class="shrink-0 text-sm text-fg-muted tabular-nums"
                        >[{{ marks(q.marks) }}]</span
                      >
                      @if (!locked()) {
                        <span class="flex shrink-0 items-start">
                          <button
                            uiButton
                            variant="ghost"
                            size="icon"
                            icon="arrow-up"
                            [disabled]="qi === 0"
                            [attr.aria-label]="'Move question ' + (number(si) + qi) + ' up'"
                            (click)="move(si, qi, -1)"
                          ></button>
                          <button
                            uiButton
                            variant="ghost"
                            size="icon"
                            icon="arrow-down"
                            [disabled]="last"
                            [attr.aria-label]="'Move question ' + (number(si) + qi) + ' down'"
                            (click)="move(si, qi, 1)"
                          ></button>
                          <button
                            uiButton
                            variant="ghost"
                            size="icon"
                            icon="rotate-ccw"
                            [attr.aria-label]="
                              'Swap question ' + (number(si) + qi) + ' for another'
                            "
                            (click)="swap(si, qi)"
                          ></button>
                          <button
                            uiButton
                            variant="ghost"
                            size="icon"
                            icon="x"
                            [attr.aria-label]="'Remove question ' + (number(si) + qi)"
                            (click)="remove(si, qi)"
                          ></button>
                        </span>
                      }
                    </li>
                  }
                </ol>
              </ui-card>
            }
          </div>
        }
      </section>

      @if (!locked()) {
        <div
          class="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-2 border-t border-border bg-surface px-4 py-3 sm:-mx-6 sm:px-6"
        >
          <span class="mr-auto text-sm text-fg-muted">
            @if (dirty()) {
              Unsaved changes
            } @else if (savedId()) {
              Saved as draft
            }
          </span>
          <button uiButton variant="outline" [loading]="saving()" (click)="save('draft')">
            Save draft
          </button>
          <button uiButton icon="lock" [loading]="saving()" (click)="save('final')">
            Make final
          </button>
        </div>
      }
    }
  `,
})
export class PaperPage {
  /** Route param: a paper id, or undefined on /new. */
  readonly id = input<string>();

  private readonly api = inject(ExamsApi);
  private readonly router = inject(Router);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly types = QUESTION_TYPES;
  protected readonly typeLabel = QTYPE;
  protected readonly difficulties = DIFFICULTIES;
  protected readonly diffLabel = DIFFICULTY;
  protected readonly diffTone = DIFFICULTY_TONE;
  protected readonly marks = marksLabel;
  protected readonly letter = optionLetter;

  protected readonly subjects = signal<IdName[]>([]);
  protected readonly levels = signal<IdName[]>([]);
  protected readonly meta = signal<PaperMeta>({ ...EMPTY_META });
  protected readonly blueprint = signal<BlueprintSection[]>(starterBlueprint());
  protected readonly sections = signal<PaperSectionFull[]>([]);
  protected readonly status = signal<QPaperStatus>('draft');
  protected readonly savedId = signal<string | null>(null);
  protected readonly missing = signal(0);
  protected readonly shortfalls = signal<Shortfall[]>([]);
  protected readonly pool = signal<Question[]>([]);
  protected readonly poolLoaded = signal(false);
  protected readonly chapters = signal<ChapterCount[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly drawing = signal(false);
  protected readonly saving = signal(false);
  protected readonly dirty = signal(false);
  private readonly tried = signal(false);
  private seed: number | null = null;

  protected readonly isNew = computed(() => !this.id() || this.id() === 'new');
  protected readonly locked = computed(() => this.status() === 'final');
  protected readonly wanted = computed(() => blueprintCount(this.blueprint()));
  protected readonly paperCount = computed(() => paperQuestionCount(this.sections()));
  protected readonly total = computed(() => paperTotal(this.sections()));
  private readonly mErrors = computed(() => metaErrors(this.meta()));
  private readonly bErrors = computed(() => blueprintErrors(this.blueprint()));

  constructor() {
    void firstValueFrom(this.api.subjects().pipe(catchError(() => of([] as IdName[])))).then((s) =>
      this.subjects.set(s),
    );
    void firstValueFrom(this.api.classLevels().pipe(catchError(() => of([] as IdName[])))).then(
      (l) => this.levels.set(l),
    );
    queueMicrotask(() => void this.load());
  }

  async load(): Promise<void> {
    if (this.isNew()) return;
    this.error.set(null);
    this.loading.set(true);
    try {
      this.apply(await firstValueFrom(this.api.questionPaper(this.id()!)));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    } finally {
      this.loading.set(false);
    }
  }

  private apply(p: QPaper): void {
    this.meta.set({
      name: p.name,
      subject_id: p.subject_id,
      class_level_id: p.class_level_id,
      duration_minutes: p.duration_minutes,
      instructions: p.instructions,
    });
    if (p.blueprint.length) this.blueprint.set(p.blueprint);
    this.sections.set(p.sections);
    this.status.set(p.status);
    this.missing.set(p.missing);
    this.savedId.set(p.id);
    this.dirty.set(false);
    void this.loadPool();
  }

  protected mErr(k: keyof PaperMeta): string | null {
    return this.tried() ? (this.mErrors()[k] ?? null) : null;
  }

  protected bErr(k: string): string | null {
    return this.tried() ? (this.bErrors()[k] ?? null) : null;
  }

  protected num(v: unknown): number {
    return v === '' || v == null ? NaN : +v;
  }

  protected number(si: number): number {
    return firstNumber(this.sections(), si);
  }

  /** The blueprint's own wording for a rule the bank couldn't fill. */
  protected shortLabel(s: Shortfall): string {
    const r = this.blueprint()[s.section]?.rules[s.rule];
    return r ? ruleLabel(r) : s.label;
  }

  protected supply(r: PaperRule): number {
    return ruleSupply(r, this.pool());
  }

  protected patchMeta(x: Partial<PaperMeta>): void {
    this.meta.update((m) => ({ ...m, ...x }));
    this.dirty.set(true);
  }

  /** Questions must be of the paper's subject: a new subject starts the paper over. */
  protected async setSubject(subjectId: string, levelId: string | null): Promise<void> {
    const m = this.meta();
    const subjectChanged = subjectId !== m.subject_id;
    if (subjectChanged && this.paperCount()) {
      const ok = await this.dialogs.confirm({
        title: 'Change the subject?',
        message: 'The questions drawn so far are from the old subject and will be cleared.',
        confirmText: 'Change subject',
      });
      if (!ok) {
        // Re-emit the old value so the select snaps back.
        this.meta.set({ ...m });
        return;
      }
      this.sections.set([]);
      this.shortfalls.set([]);
    }
    this.patchMeta({ subject_id: subjectId, class_level_id: levelId });
    if (subjectChanged) {
      // Chapters differ between subjects.
      this.blueprint.update((b) =>
        b.map((s) => ({ ...s, rules: s.rules.map((r) => ({ ...r, chapter: '' })) })),
      );
    }
    void this.loadPool();
  }

  private async loadPool(): Promise<void> {
    const { subject_id, class_level_id } = this.meta();
    this.poolLoaded.set(false);
    this.pool.set([]);
    this.chapters.set([]);
    if (!subject_id) return;
    const [list, ch] = await Promise.all([
      firstValueFrom(
        this.api
          .questions({ subject_id, class_level_id: class_level_id ?? undefined })
          .pipe(catchError(() => of({ items: [] as Question[], truncated: false }))),
      ),
      firstValueFrom(
        this.api
          .chapters(subject_id, class_level_id)
          .pipe(catchError(() => of([] as ChapterCount[]))),
      ),
    ]);
    if (this.meta().subject_id !== subject_id) return;
    this.pool.set(list.items);
    this.chapters.set(ch);
    this.poolLoaded.set(true);
  }

  protected patchSection(si: number, x: Partial<BlueprintSection>): void {
    this.blueprint.update((b) => b.map((s, i) => (i === si ? { ...s, ...x } : s)));
    // Section titles and instructions print on the paper too.
    if (('title' in x || 'instructions' in x) && this.sections()[si]) {
      this.sections.update((ps) =>
        ps.map((s, i) =>
          i === si
            ? {
                ...s,
                ...(x.title !== undefined ? { title: x.title } : {}),
                ...(x.instructions !== undefined ? { instructions: x.instructions } : {}),
              }
            : s,
        ),
      );
    }
    this.dirty.set(true);
  }

  protected patchRule(si: number, ri: number, x: Partial<PaperRule>): void {
    this.blueprint.update((b) =>
      b.map((s, i) =>
        i === si ? { ...s, rules: s.rules.map((r, j) => (j === ri ? { ...r, ...x } : r)) } : s,
      ),
    );
    this.dirty.set(true);
  }

  protected addRule(si: number): void {
    this.blueprint.update((b) =>
      b.map((s, i) => (i === si ? { ...s, rules: [...s.rules, emptyRule()] } : s)),
    );
  }

  protected removeRule(si: number, ri: number): void {
    this.blueprint.update((b) =>
      b.map((s, i) => (i === si ? { ...s, rules: s.rules.filter((_, j) => j !== ri) } : s)),
    );
  }

  protected addSection(): void {
    const n = this.blueprint().length;
    this.blueprint.update((b) => [
      ...b,
      { title: `Section ${String.fromCharCode(65 + n)}`, instructions: '', rules: [emptyRule()] },
    ]);
    if (this.sections().length) {
      this.sections.update((s) => [
        ...s,
        {
          title: `Section ${String.fromCharCode(65 + n)}`,
          instructions: '',
          marks: 0,
          questions: [],
        },
      ]);
    }
    this.dirty.set(true);
  }

  protected removeSection(si: number): void {
    this.blueprint.update((b) => b.filter((_, i) => i !== si));
    this.sections.update((s) => s.filter((_, i) => i !== si));
    this.dirty.set(true);
  }

  /** Draws the paper from the blueprint; `fresh` uses a new seed, otherwise the last draw repeats. */
  protected async draw(fresh: boolean): Promise<void> {
    this.tried.set(true);
    if (this.mErrors().subject_id || Object.keys(this.bErrors()).length) return;
    if (this.paperCount() && !fresh) {
      const ok = await this.dialogs.confirm({
        title: 'Redraw the paper?',
        message: 'Changes you made to the questions are replaced by a new draw from the blueprint.',
        confirmText: 'Redraw',
      });
      if (!ok) return;
    }
    this.drawing.set(true);
    try {
      const { subject_id, class_level_id } = this.meta();
      const g = await firstValueFrom(
        this.api.generatePaper({
          subject_id,
          class_level_id,
          seed: fresh ? null : this.seed,
          sections: this.blueprint(),
        }),
      );
      this.seed = g.seed;
      this.sections.set(g.sections);
      this.shortfalls.set(g.shortfalls);
      this.missing.set(0);
      this.dirty.set(true);
      if (!g.shortfalls.length)
        this.toast.success(`${paperQuestionCount(g.sections)} questions drawn`);
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't draw the paper", QUESTION_ERRORS[p.code] ?? p.detail);
    } finally {
      this.drawing.set(false);
    }
  }

  protected move(si: number, qi: number, by: -1 | 1): void {
    this.sections.update((s) => moveQuestion(s, si, qi, by));
    this.dirty.set(true);
  }

  protected remove(si: number, qi: number): void {
    this.sections.update((s) => removeQuestion(s, si, qi));
    this.dirty.set(true);
  }

  protected swap(si: number, qi: number): void {
    const q = this.sections()[si]?.questions[qi];
    if (!q) return;
    const next = swapCandidates(this.sections(), q, this.pool())[0];
    if (!next) {
      this.toast.info(
        'No other question to swap in',
        `The bank has no other unused ${DIFFICULTY[q.difficulty].toLowerCase()} ${QTYPE[q.type].toLowerCase()} question for this subject.`,
      );
      return;
    }
    this.sections.update((s) => replaceQuestion(s, si, qi, next));
    this.dirty.set(true);
  }

  protected pick(si: number): void {
    const used = new Set(this.sections().flatMap((s) => s.questions.map((q) => q.id)));
    this.drawer
      .open<Question[] | null, QuestionPickerData, QuestionPickerDrawer>(
        QuestionPickerDrawer,
        {
          section: this.sections()[si]?.title || 'section',
          pool: this.pool().filter((q) => !used.has(q.id)),
        },
        '36rem',
      )
      .closed.subscribe((qs) => {
        if (!qs?.length) return;
        this.sections.update((s) => addQuestions(s, si, qs));
        this.dirty.set(true);
      });
  }

  protected async save(status: QPaperStatus): Promise<void> {
    this.tried.set(true);
    if (Object.keys(this.mErrors()).length) {
      this.toast.error('Check the details', Object.values(this.mErrors())[0]);
      return;
    }
    if (!this.paperCount()) {
      this.toast.error('The paper has no questions', 'Draw questions from the blueprint first.');
      return;
    }
    if (status === 'final' && this.status() !== 'final') {
      const ok = await this.dialogs.confirm({
        title: 'Make this paper final?',
        message:
          'Its questions are kept as they are now, even if they change in the bank. You can move it back to draft later.',
        confirmText: 'Make final',
      });
      if (!ok) return;
    }
    this.saving.set(true);
    try {
      const body = paperPayload(this.meta(), this.sections(), this.blueprint(), status);
      const p = await firstValueFrom(this.api.saveQuestionPaper(this.savedId(), body));
      const created = !this.savedId();
      this.apply(p);
      this.toast.success(
        status === 'final' ? 'Paper is final' : created ? 'Paper saved' : 'Paper saved as draft',
      );
      if (created)
        void this.router.navigate(['/exams/question-papers', p.id], { replaceUrl: true });
    } catch (e) {
      const p = toProblem(e);
      this.toast.error(
        "Couldn't save the paper",
        p.errors?.[0]?.message ?? QUESTION_ERRORS[p.code] ?? p.detail,
      );
    } finally {
      this.saving.set(false);
    }
  }
}
