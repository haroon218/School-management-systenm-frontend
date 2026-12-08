import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import {
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCheckbox,
  UiEmptyState,
  UiIcon,
  UiInput,
  UiSelect,
  UiSkeleton,
} from '../../../shared/ui';
import { ExamsApi } from '../data-access/exams.api';
import type { ExamDetail } from '../data-access/exams.models';
import { OUTCOME } from '../data-access/results.models';
import {
  type CandidateList,
  type ExamKind,
  type PoolFilter,
  type PoolStudent,
  REEXAM_ERRORS,
  candidateCounts,
  candidatePayload,
  candidatesDirty,
  filterPool,
  pickable,
  toggleStudent,
  toggleSubject,
} from '../data-access/reexam.models';

const PAGE = 100;

/** The Candidates tab of a supplementary or improvement exam: who re-sits which subjects (E5). */
@Component({
  selector: 'app-candidates-panel',
  imports: [
    FormsModule,
    UiBadge,
    UiButton,
    UiCard,
    UiCheckbox,
    UiEmptyState,
    UiIcon,
    UiInput,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let c = list();
    @if (error(); as err) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load the candidates"
          [description]="err"
        >
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!c) {
      <ui-card><ui-skeleton class="h-64 w-full" /></ui-card>
    } @else {
      @let n = counts();
      <ui-card class="mb-4">
        <div class="flex flex-wrap items-center gap-3">
          <p class="min-w-0 flex-1 text-sm text-fg-muted">
            <span class="font-semibold text-fg tabular-nums">{{ n.students }}</span>
            {{ n.students === 1 ? 'student' : 'students' }} ·
            <span class="font-semibold text-fg tabular-nums">{{ n.papers }}</span>
            {{ n.papers === 1 ? 'paper' : 'papers' }} to sit · re-running
            <span class="font-medium text-fg">{{ c.parent_name }}</span>
            @if (c.compartment) {
              ({{ c.compartment }} with a compartment result)
            }
          </p>
          @if (editable()) {
            <span class="flex flex-wrap gap-2">
              @if (kind() === 'supplementary' && c.compartment) {
                <button
                  uiButton
                  variant="outline"
                  size="sm"
                  icon="users"
                  [disabled]="dirty()"
                  [loading]="busy() === 'parent'"
                  (click)="fromParent()"
                >
                  Enter all compartment students
                </button>
              }
              @if (dirty()) {
                <button uiButton variant="ghost" size="sm" (click)="discard()">Discard</button>
              }
              <button
                uiButton
                size="sm"
                icon="check"
                [disabled]="!dirty()"
                [loading]="busy() === 'save'"
                (click)="save()"
              >
                Save candidates
              </button>
            </span>
          }
        </div>
        @if (!c.editable) {
          <p class="mt-3 flex items-start gap-2 border-t border-border pt-3 text-sm text-fg-muted">
            <ui-icon name="lock" [size]="16" class="mt-0.5 shrink-0" />
            Candidates are fixed once the exam is under way. Move it back to scheduled to change
            them.
          </p>
        } @else if (problem(); as p) {
          <p role="alert" class="mt-3 border-t border-border pt-3 text-sm text-danger">{{ p }}</p>
        }
      </ui-card>

      @if (!c.students.length) {
        <ui-card>
          <ui-empty-state
            icon="users"
            [title]="
              kind() === 'supplementary'
                ? 'No compartment students'
                : 'No results in the earlier exam'
            "
            [description]="
              kind() === 'supplementary'
                ? 'Nobody in these classes has a compartment result in ' +
                  c.parent_name +
                  '. Students who failed outright don’t sit a supplementary exam.'
                : 'Compute the results of ' + c.parent_name + ' for these classes first.'
            "
          />
        </ui-card>
      } @else {
        <div class="mb-3 flex flex-wrap items-end gap-3">
          <input
            uiInput
            type="search"
            class="w-full sm:w-64"
            placeholder="Search name, admission or roll no"
            aria-label="Search students"
            [ngModel]="q()"
            (ngModelChange)="q.set($event); limit.set(page)"
          />
          @if (classes().length > 1) {
            <select
              uiSelect
              class="w-full sm:w-44"
              aria-label="Class"
              [ngModel]="classId()"
              (ngModelChange)="classId.set($event); limit.set(page)"
            >
              <option value="">All classes</option>
              @for (k of classes(); track k.id) {
                <option [value]="k.id">{{ k.name }}</option>
              }
            </select>
          }
          <select
            uiSelect
            class="w-full sm:w-44"
            aria-label="Show"
            [ngModel]="only()"
            (ngModelChange)="only.set($event); limit.set(page)"
          >
            <option value="all">Everyone</option>
            <option value="entered">Entered</option>
            <option value="not_entered">Not entered</option>
          </select>
        </div>
        <ui-card flush>
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead class="bg-surface-2 text-left text-xs text-fg-muted">
                <tr>
                  <th class="w-10 px-4 py-2.5"><span class="sr-only">Entered</span></th>
                  <th class="px-3 py-2.5 font-medium">Student</th>
                  <th class="px-3 py-2.5 font-medium whitespace-nowrap">Earlier result</th>
                  <th class="px-3 py-2.5 font-medium">
                    {{
                      kind() === 'supplementary'
                        ? 'Failed subjects to re-sit'
                        : 'Subjects to re-sit'
                    }}
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-border">
                @for (s of shown(); track s.enrollment_id) {
                  <tr [class.bg-surface-2]="s.chosen.length > 0">
                    <td class="px-4 py-3 align-top">
                      <input
                        type="checkbox"
                        uiCheckbox
                        [attr.aria-label]="'Enter ' + s.full_name"
                        [checked]="s.chosen.length > 0"
                        [disabled]="!editable()"
                        (change)="student(s.enrollment_id)"
                      />
                    </td>
                    <td class="px-3 py-3 align-top">
                      <span class="block font-medium text-fg">{{ s.full_name }}</span>
                      <span class="block text-xs text-fg-muted">
                        {{ s.class_name }}{{ s.section_name ? ' ' + s.section_name : '' }}
                        @if (s.roll_no) {
                          · Roll {{ s.roll_no }}
                        }
                        · {{ s.admission_no }}
                      </span>
                    </td>
                    <td class="px-3 py-3 align-top whitespace-nowrap">
                      <ui-badge [tone]="outcome[s.result].tone">{{
                        outcome[s.result].label
                      }}</ui-badge>
                      <span class="ml-1 text-xs text-fg-muted tabular-nums"
                        >{{ s.percentage }}%</span
                      >
                    </td>
                    <td class="px-3 py-3 align-top">
                      <span class="flex flex-wrap gap-1.5">
                        @for (sj of pick(s); track sj.id) {
                          @let on = s.chosen.includes(sj.id);
                          <button
                            type="button"
                            class="rounded-full border px-2.5 py-0.5 text-xs transition-colors disabled:cursor-default"
                            [class]="
                              on
                                ? 'border-primary-600 bg-primary-600 text-white'
                                : 'border-border text-fg hover:bg-surface-2'
                            "
                            [attr.aria-pressed]="on"
                            [disabled]="!editable()"
                            (click)="subject(s.enrollment_id, sj.id)"
                          >
                            {{ sj.name }}
                            @if (kind() === 'improvement' && failed(s, sj.id)) {
                              <span [class]="on ? 'text-white' : 'text-danger'">· failed</span>
                            }
                          </button>
                        } @empty {
                          <span class="text-xs text-fg-muted">No marked subjects</span>
                        }
                      </span>
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="4" class="px-4 py-8 text-center text-sm text-fg-muted">
                      No students match.
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          @if (filtered().length > shown().length) {
            <div class="border-t border-border px-4 py-3 text-center">
              <button uiButton variant="ghost" size="sm" (click)="limit.set(limit() + page)">
                Show more ({{ filtered().length - shown().length }} left)
              </button>
            </div>
          }
        </ui-card>
      }
    }
  `,
})
export class CandidatesPanel {
  readonly exam = input.required<ExamDetail>();
  readonly canManage = input(false);
  /** Saving may add papers to the date sheet; the page reloads the exam. */
  readonly changed = output<void>();

  private readonly api = inject(ExamsApi);
  private readonly toast = inject(ToastService);

  protected readonly outcome = OUTCOME;
  protected readonly page = PAGE;
  protected readonly list = signal<CandidateList | null>(null);
  protected readonly students = signal<PoolStudent[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly problem = signal<string | null>(null);
  protected readonly busy = signal<'save' | 'parent' | null>(null);
  protected readonly q = signal('');
  protected readonly classId = signal('');
  protected readonly only = signal<NonNullable<PoolFilter['only']>>('all');
  protected readonly limit = signal(PAGE);
  private seq = 0;

  protected readonly kind = computed<ExamKind>(() => this.list()?.kind ?? 'supplementary');
  protected readonly editable = computed(() => this.canManage() && !!this.list()?.editable);
  protected readonly counts = computed(() => candidateCounts(this.students()));
  protected readonly dirty = computed(() =>
    candidatesDirty(this.list()?.students ?? [], this.students()),
  );
  protected readonly classes = computed(() => {
    const seen = new Map<string, string>();
    for (const s of this.list()?.students ?? []) seen.set(s.class_id, s.class_name);
    return [...seen].map(([id, name]) => ({ id, name }));
  });
  protected readonly filtered = computed(() =>
    filterPool(this.students(), { q: this.q(), classId: this.classId(), only: this.only() }),
  );
  protected readonly shown = computed(() => this.filtered().slice(0, this.limit()));

  constructor() {
    effect(() => {
      this.exam().id;
      this.exam().status;
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    try {
      const c = await firstValueFrom(this.api.candidates(this.exam().id));
      if (mine !== this.seq) return;
      this.apply(c);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  private apply(c: CandidateList): void {
    this.list.set(c);
    this.students.set(c.students.map((s) => ({ ...s, chosen: [...s.chosen] })));
    this.problem.set(null);
  }

  protected pick(s: PoolStudent) {
    return pickable(this.kind(), s);
  }

  protected failed(s: PoolStudent, id: string): boolean {
    return s.failed_subjects.some((x) => x.id === id);
  }

  protected student(id: string): void {
    this.students.update((l) => toggleStudent(this.kind(), l, id));
  }

  protected subject(enrollment: string, subject: string): void {
    this.students.update((l) => toggleSubject(l, enrollment, subject));
  }

  protected discard(): void {
    const c = this.list();
    if (c) this.apply(c);
  }

  protected async save(): Promise<void> {
    await this.run('save', () =>
      this.api.saveCandidates(this.exam().id, candidatePayload(this.students())),
    );
  }

  protected async fromParent(): Promise<void> {
    await this.run('parent', () => this.api.candidatesFromParent(this.exam().id));
  }

  private async run(
    what: 'save' | 'parent',
    call: () => ReturnType<ExamsApi['candidates']>,
  ): Promise<void> {
    this.busy.set(what);
    this.problem.set(null);
    try {
      const c = await firstValueFrom(call());
      this.apply(c);
      this.toast.success(
        'Candidates saved',
        `${c.candidates} ${c.candidates === 1 ? 'student' : 'students'} entered. Date their papers on the date sheet.`,
      );
      this.changed.emit();
    } catch (e) {
      const p = toProblem(e);
      const field = p.errors?.[0]?.message;
      this.problem.set(REEXAM_ERRORS[p.code] ?? field ?? p.detail ?? 'Something went wrong.');
    } finally {
      this.busy.set(null);
    }
  }
}
