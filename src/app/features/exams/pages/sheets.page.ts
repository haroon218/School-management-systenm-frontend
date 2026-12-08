import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import {
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiPageHeader,
  UiSkeleton,
  ToastService,
} from '../../../shared/ui';
import { APPROVE, MANAGE } from '../data-access/exams.perms';
import { ExamsApi } from '../data-access/exams.api';
import {
  EXAM_STATUS,
  SHEET_STATUS,
  sheetsByTeacher,
  type SheetProgress,
  type SheetStatus,
} from '../data-access/exams.models';

type Show = 'todo' | 'overdue' | SheetStatus | 'all';

/** `/exams/mark-sheets?all=` — the mark sheets to fill in (yours) or review (everyone's, for approvers). */
@Component({
  selector: 'app-sheets-page',
  imports: [
    DatePipe,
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
      title="Mark sheets"
      [description]="
        everyone()
          ? 'Every paper and section in ' + (ctx.academicYear()?.name ?? 'this year')
          : 'The papers and sections you teach'
      "
      [breadcrumbs]="[{ label: 'Exams', link: '/exams' }, { label: 'Mark sheets' }]"
    />

    <div class="mb-4 flex flex-wrap items-center gap-2">
      @if (canSeeAll) {
        <div
          class="mr-2 inline-flex rounded-md border border-border p-0.5"
          role="group"
          aria-label="Whose sheets"
        >
          @for (o of [false, true]; track o) {
            <button
              type="button"
              class="rounded px-3 py-1 text-sm transition-colors"
              [class]="
                everyone() === o
                  ? 'bg-surface-3 font-medium text-fg'
                  : 'text-fg-muted hover:text-fg'
              "
              [attr.aria-pressed]="everyone() === o"
              (click)="go(o)"
            >
              {{ o ? 'Everyone' : 'Mine' }}
            </button>
          }
        </div>
      }
      @for (f of filters; track f) {
        <button
          type="button"
          class="rounded-full border px-3 py-1 text-sm transition-colors"
          [class]="
            show() === f
              ? 'border-primary-600 bg-primary-600 text-white'
              : 'border-border bg-surface text-fg hover:bg-surface-2'
          "
          [attr.aria-pressed]="show() === f"
          (click)="show.set(f)"
        >
          {{ label(f) }}
          <span class="ml-1 tabular-nums opacity-75">{{ count(f) }}</span>
        </button>
      }
      @if (everyone()) {
        <div
          class="ml-auto inline-flex rounded-md border border-border p-0.5"
          role="group"
          aria-label="Group sheets by"
        >
          @for (o of ['exam', 'teacher']; track o) {
            <button
              type="button"
              class="rounded px-3 py-1 text-sm transition-colors"
              [class]="
                by() === o ? 'bg-surface-3 font-medium text-fg' : 'text-fg-muted hover:text-fg'
              "
              [attr.aria-pressed]="by() === o"
              (click)="by.set($any(o))"
            >
              By {{ o }}
            </button>
          }
        </div>
      }
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load mark sheets" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!sheets()) {
      <ui-card><ui-skeleton class="h-64 w-full" /></ui-card>
    } @else if (!groups().length) {
      <ui-card>
        <ui-empty-state
          icon="clipboard"
          [title]="sheets()!.length ? 'Nothing here' : 'No mark sheets'"
          [description]="
            sheets()!.length
              ? 'No sheets match this filter.'
              : everyone()
                ? 'Sheets appear once exams have papers.'
                : 'Sheets appear for the sections and subjects you’re assigned to teach.'
          "
        />
      </ui-card>
    } @else {
      @for (g of groups(); track g.id) {
        <ui-card flush class="mb-4">
          <div class="flex items-center gap-3 border-b border-border px-4 py-3 sm:px-5">
            <h2 class="flex-1 text-base font-semibold text-fg">
              <a [routerLink]="['/exams', g.id]" class="hover:underline">{{ g.name }}</a>
            </h2>
            @if (g.due) {
              <span
                class="text-xs"
                [class]="g.overdue ? 'font-medium text-danger' : 'text-fg-muted'"
              >
                Marks due {{ g.due | date: 'MMM d' }}
              </span>
            }
            @if (g.subtitle) {
              <span class="text-xs text-fg-muted">{{ g.subtitle }}</span>
            }
            @if (g.status) {
              <ui-badge [tone]="examStatus[g.status].tone" dot>{{
                examStatus[g.status].label
              }}</ui-badge>
            }
            @if (g.remindable && canSeeAll) {
              <button
                uiButton
                size="sm"
                variant="outline"
                [loading]="reminding() === g.id"
                (click)="remind(g.id, g.name)"
              >
                Remind teachers
              </button>
            }
          </div>
          <ul class="divide-y divide-border">
            @for (s of g.sheets; track s.paper_id + s.section_id) {
              <li>
                <a
                  [routerLink]="['/exams/papers', s.paper_id, 'sections', s.section_id]"
                  class="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 transition-colors hover:bg-surface-2 sm:px-5"
                >
                  <span class="min-w-0 flex-1">
                    <span class="block font-medium text-fg"
                      >{{ s.subject_name }} · {{ s.class_name }} {{ s.section_name }}</span
                    >
                    <span class="block text-xs text-fg-muted">
                      @if (by() === 'teacher') {
                        {{ s.exam_name }} ·
                      }
                      {{ s.date ? (s.date | date: 'EEE, MMM d') : 'No date' }}
                      @if (everyone() && by() === 'exam' && s.teacher_name) {
                        · {{ s.teacher_name }}
                      }
                    </span>
                    @if (s.unlock_requested) {
                      <span class="mt-0.5 block text-xs text-warning"
                        >Asked to reopen{{ s.unlock_reason ? ': ' + s.unlock_reason : '' }}</span
                      >
                    }
                  </span>
                  <span class="flex w-36 items-center gap-2">
                    <span
                      class="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3"
                      aria-hidden="true"
                    >
                      <span
                        class="block h-full rounded-full bg-primary-600"
                        [style.width.%]="s.students ? (s.entered / s.students) * 100 : 0"
                      ></span>
                    </span>
                    <span class="text-xs text-fg-muted tabular-nums"
                      >{{ s.entered }}/{{ s.students }}</span
                    >
                  </span>
                  @if (s.overdue) {
                    <ui-badge tone="danger">Overdue</ui-badge>
                  } @else if (s.submitted_late) {
                    <ui-badge tone="warning">Late</ui-badge>
                  }
                  <ui-badge [tone]="sheetStatus[s.status].tone" dot class="w-24 justify-center">{{
                    sheetStatus[s.status].label
                  }}</ui-badge>
                </a>
              </li>
            }
          </ul>
        </ui-card>
      }
    }
  `,
})
export class SheetsPage {
  /** `?all=1` — everyone's sheets (approvers and exam managers). */
  readonly all = input<string>();

  protected readonly ctx = inject(TenantContext);
  private readonly api = inject(ExamsApi);
  private readonly router = inject(Router);
  protected readonly canSeeAll = inject(AuthService).canAny([...APPROVE, ...MANAGE]);
  protected readonly examStatus = EXAM_STATUS;
  protected readonly sheetStatus = SHEET_STATUS;
  protected readonly filters: Show[] = ['todo', 'overdue', 'submitted', 'approved', 'all'];
  private readonly toast = inject(ToastService);
  protected readonly by = signal<'exam' | 'teacher'>('exam');
  protected readonly reminding = signal<string | null>(null);

  protected readonly everyone = computed(() => this.canSeeAll && !!this.all());
  protected readonly sheets = signal<SheetProgress[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly show = signal<Show>('todo');
  private seq = 0;
  private switched = false;

  /** Open sheets first: the to-do list hides exams that aren't taking marks. */
  protected readonly groups = computed(() => {
    const f = this.show();
    const list = (this.sheets() ?? []).filter((s) => this.matches(s, f));
    if (this.everyone() && this.by() === 'teacher') {
      return sheetsByTeacher(list).map((t) => ({
        id: 't:' + t.teacher,
        name: t.teacher,
        status: null,
        subtitle: `${t.done}/${t.total} handed in${t.overdue ? ` · ${t.overdue} overdue` : ''}`,
        due: null as string | null,
        overdue: t.overdue > 0,
        remindable: false,
        sheets: t.sheets,
      }));
    }
    const out = new Map<
      string,
      {
        id: string;
        name: string;
        status: SheetProgress['exam_status'] | null;
        subtitle: string;
        due: string | null;
        overdue: boolean;
        remindable: boolean;
        sheets: SheetProgress[];
      }
    >();
    for (const s of list) {
      if (!out.has(s.exam_id))
        out.set(s.exam_id, {
          id: s.exam_id,
          name: s.exam_name,
          status: s.exam_status,
          subtitle: '',
          due: s.marks_due_on,
          overdue: false,
          remindable: false,
          sheets: [],
        });
      const g = out.get(s.exam_id)!;
      g.sheets.push(s);
      if (s.overdue) g.overdue = true;
    }
    // Reminders go to everyone with open sheets in this exam, not just the filtered ones.
    for (const g of out.values()) {
      g.remindable =
        this.everyone() &&
        (g.status === 'ongoing' || g.status === 'marks_entry') &&
        (this.sheets() ?? []).some((s) => s.exam_id === g.id && s.status === 'draft');
    }
    return [...out.values()];
  });

  private matches(s: SheetProgress, f: Show): boolean {
    if (f === 'all') return true;
    if (f === 'overdue') return s.overdue;
    if (f === 'todo')
      return (
        s.status === 'draft' && (s.exam_status === 'ongoing' || s.exam_status === 'marks_entry')
      );
    return s.status === f;
  }

  constructor() {
    effect(() => {
      this.ctx.branchId();
      this.ctx.academicYearId();
      this.everyone();
      untracked(() => void this.load());
    });
  }

  protected label(f: Show): string {
    return f === 'todo'
      ? 'To do'
      : f === 'all'
        ? 'All'
        : f === 'overdue'
          ? 'Overdue'
          : SHEET_STATUS[f].label;
  }

  protected count(f: Show): number {
    return (this.sheets() ?? []).filter((s) => this.matches(s, f)).length;
  }

  protected async remind(examId: string, name: string): Promise<void> {
    this.reminding.set(examId);
    try {
      const { reminded } = await firstValueFrom(this.api.remind(examId));
      if (reminded)
        this.toast.success(
          `Reminded ${reminded} ${reminded === 1 ? 'teacher' : 'teachers'}`,
          `About their open ${name} sheets.`,
        );
      else this.toast.info('Nobody to remind', `Every ${name} sheet is handed in.`);
    } catch (e) {
      this.toast.error("Couldn't send reminders", toProblem(e).detail);
    } finally {
      this.reminding.set(null);
    }
  }

  protected go(all: boolean): void {
    void this.router.navigate([], { queryParams: { all: all ? 1 : null }, replaceUrl: true });
    if (all) this.show.set('submitted');
  }

  async load(): Promise<void> {
    const branch = this.ctx.branchId();
    const year = this.ctx.academicYearId();
    if (!branch || !year) return;
    const mine = ++this.seq;
    this.error.set(null);
    this.sheets.set(null);
    try {
      const list = await firstValueFrom(this.api.sheets(branch, year, !this.everyone()));
      if (mine !== this.seq) return;
      // Approvers with nothing of their own to fill in (owners, principals) start on everyone's sheets.
      if (!list.length && !this.everyone() && this.canSeeAll && !this.switched) {
        this.switched = true;
        this.go(true);
        return;
      }
      this.sheets.set(list);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }
}
