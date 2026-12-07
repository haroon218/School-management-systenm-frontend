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
} from '../../../shared/ui';
import { APPROVE, MANAGE } from '../data-access/exams.perms';
import { ExamsApi } from '../data-access/exams.api';
import {
  EXAM_STATUS,
  SHEET_STATUS,
  type SheetProgress,
  type SheetStatus,
} from '../data-access/exams.models';

type Show = 'todo' | SheetStatus | 'all';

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
            <ui-badge [tone]="examStatus[g.status].tone" dot>{{
              examStatus[g.status].label
            }}</ui-badge>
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
                      {{ s.date ? (s.date | date: 'EEE, MMM d') : 'No date' }}
                      @if (everyone() && s.teacher_name) {
                        · {{ s.teacher_name }}
                      }
                    </span>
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
  protected readonly filters: Show[] = ['todo', 'submitted', 'approved', 'all'];

  protected readonly everyone = computed(() => this.canSeeAll && !!this.all());
  protected readonly sheets = signal<SheetProgress[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly show = signal<Show>('todo');
  private seq = 0;
  private switched = false;

  /** Open sheets first: the to-do list hides exams that aren't taking marks. */
  protected readonly groups = computed(() => {
    const f = this.show();
    const keep = (s: SheetProgress) =>
      f === 'all' ||
      (f === 'todo'
        ? s.status === 'draft' && (s.exam_status === 'ongoing' || s.exam_status === 'marks_entry')
        : s.status === f);
    const out = new Map<
      string,
      { id: string; name: string; status: SheetProgress['exam_status']; sheets: SheetProgress[] }
    >();
    for (const s of (this.sheets() ?? []).filter(keep)) {
      if (!out.has(s.exam_id))
        out.set(s.exam_id, { id: s.exam_id, name: s.exam_name, status: s.exam_status, sheets: [] });
      out.get(s.exam_id)!.sheets.push(s);
    }
    return [...out.values()];
  });

  constructor() {
    effect(() => {
      this.ctx.branchId();
      this.ctx.academicYearId();
      this.everyone();
      untracked(() => void this.load());
    });
  }

  protected label(f: Show): string {
    return f === 'todo' ? 'To do' : f === 'all' ? 'All' : SHEET_STATUS[f].label;
  }

  protected count(f: Show): number {
    const list = this.sheets() ?? [];
    if (f === 'all') return list.length;
    if (f === 'todo') {
      return list.filter(
        (s) =>
          s.status === 'draft' && (s.exam_status === 'ongoing' || s.exam_status === 'marks_entry'),
      ).length;
    }
    return list.filter((s) => s.status === f).length;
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
