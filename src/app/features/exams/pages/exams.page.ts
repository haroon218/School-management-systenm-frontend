import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  DrawerService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiIcon,
  UiPageHeader,
  UiSkeleton,
} from '../../../shared/ui';
import { ExamDrawer, type ExamDrawerData } from '../components/exam.drawer';
import { MANAGE } from '../data-access/exams.perms';
import { ExamsApi } from '../data-access/exams.api';
import {
  EXAM_ERRORS,
  EXAM_STATUS,
  type ExamStatus,
  type ExamSummary,
} from '../data-access/exams.models';
import { KIND_LABEL, parentChoices } from '../data-access/reexam.models';

type Filter = 'all' | ExamStatus;

/** `/exams` — the year's exams by stage; create one and go to its date sheet. */
@Component({
  selector: 'app-exams-page',
  imports: [
    DatePipe,
    HasPermissionDirective,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Exams"
      [description]="(ctx.branch()?.name ?? '') + ' · ' + (ctx.academicYear()?.name ?? '')"
    >
      <button uiButton icon="plus" *hasPermission="manage" [loading]="opening()" (click)="create()">
        New exam
      </button>
    </ui-page-header>

    <div class="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter by stage">
      @for (f of filters; track f) {
        <button
          type="button"
          class="rounded-full border px-3 py-1 text-sm transition-colors"
          [class]="
            filter() === f
              ? 'border-primary-600 bg-primary-600 text-white'
              : 'border-border bg-surface text-fg hover:bg-surface-2'
          "
          [attr.aria-pressed]="filter() === f"
          (click)="filter.set(f)"
        >
          {{ f === 'all' ? 'All' : status[f].label }}
          @if (count(f); as n) {
            <span class="ml-1 tabular-nums opacity-75">{{ n }}</span>
          }
        </button>
      }
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load exams" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!exams()) {
      <ui-card><ui-skeleton class="h-48 w-full" /></ui-card>
    } @else if (!shown().length) {
      <ui-card>
        <ui-empty-state
          icon="clipboard"
          [title]="filter() === 'all' ? 'No exams yet' : 'No exams at this stage'"
          description="Create an exam, pick the classes sitting it and build its date sheet."
        >
          @if (filter() === 'all') {
            <button uiButton icon="plus" *hasPermission="manage" (click)="create()">
              New exam
            </button>
          }
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <ul class="divide-y divide-border">
          @for (e of shown(); track e.id) {
            <li>
              <a
                [routerLink]="['/exams', e.id]"
                class="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3.5 transition-colors hover:bg-surface-2 sm:px-5"
              >
                <span class="min-w-0 flex-1">
                  <span class="flex items-center gap-2">
                    <span class="truncate font-medium text-fg">{{ e.name }}</span>
                    @if (e.kind && e.kind !== 'regular') {
                      <ui-badge tone="info">{{ kindLabel[e.kind] }}</ui-badge>
                    }
                  </span>
                  <span class="block text-xs text-fg-muted">
                    {{ e.assessment_type_name }}{{ e.term_name ? ' · ' + e.term_name : '' }} ·
                    @if (e.start_date) {
                      {{ e.start_date | date: 'MMM d'
                      }}{{
                        e.end_date && e.end_date !== e.start_date
                          ? ' – ' + (e.end_date | date: 'MMM d, y')
                          : ''
                      }}
                    } @else {
                      Dates not set
                    }
                  </span>
                </span>
                <span class="text-xs text-fg-muted tabular-nums">
                  @if (e.kind && e.kind !== 'regular') {
                    {{ e.candidates ?? 0 }} {{ e.candidates === 1 ? 'candidate' : 'candidates' }}
                  } @else {
                    {{ e.classes }} {{ e.classes === 1 ? 'class' : 'classes' }}
                  }
                  · {{ e.papers }} {{ e.papers === 1 ? 'paper' : 'papers' }}
                </span>
                <ui-badge [tone]="status[e.status].tone" dot>{{ status[e.status].label }}</ui-badge>
                <ui-icon name="chevron-right" [size]="16" class="text-fg-subtle" />
              </a>
            </li>
          }
        </ul>
      </ui-card>
    }
  `,
})
export class ExamsPage {
  protected readonly ctx = inject(TenantContext);
  private readonly api = inject(ExamsApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly manage = MANAGE;
  protected readonly status = EXAM_STATUS;
  protected readonly kindLabel = KIND_LABEL;
  protected readonly filters: Filter[] = ['all', 'draft', 'scheduled', 'ongoing', 'marks_entry'];

  protected readonly exams = signal<ExamSummary[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly filter = signal<Filter>('all');
  protected readonly opening = signal(false);
  protected readonly shown = computed(() => {
    const f = this.filter();
    return (this.exams() ?? []).filter((e) => f === 'all' || e.status === f);
  });
  private seq = 0;

  constructor() {
    effect(() => {
      this.ctx.branchId();
      this.ctx.academicYearId();
      untracked(() => void this.load());
    });
  }

  protected count(f: Filter): number {
    const list = this.exams() ?? [];
    return f === 'all' ? list.length : list.filter((e) => e.status === f).length;
  }

  async load(): Promise<void> {
    const branch = this.ctx.branchId();
    const year = this.ctx.academicYearId();
    if (!branch || !year) return;
    const mine = ++this.seq;
    this.error.set(null);
    this.exams.set(null);
    try {
      const list = await firstValueFrom(this.api.list(branch, year));
      if (mine === this.seq) this.exams.set(list);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async create(): Promise<void> {
    const branch = this.ctx.branchId();
    const year = this.ctx.academicYearId();
    if (!branch || !year || this.opening()) return;
    this.opening.set(true);
    try {
      const lookups = await firstValueFrom(this.api.lookups(branch, year));
      let created: string | null = null;
      let reexam = false;
      const y = this.ctx.academicYear();
      this.drawer
        .open<boolean, ExamDrawerData, ExamDrawer>(
          ExamDrawer,
          {
            lookups,
            exam: null,
            parents: parentChoices(this.exams() ?? []),
            parentClasses: async (id) =>
              (await firstValueFrom(this.api.get(id))).class_list.map((c) => c.id),
            yearStart: y?.start_date,
            yearEnd: y?.end_date,
            save: async (input) => {
              const ex = await firstValueFrom(
                this.api.create({ ...input, branch_id: branch, academic_year_id: year }),
              );
              created = ex.id;
              reexam = !!ex.parent_exam_id;
            },
          },
          '36rem',
        )
        .closed.subscribe((ok) => {
          if (ok && created) {
            this.toast.success(
              'Exam created',
              reexam ? 'Now choose who sits it.' : 'Now set the dates of its papers.',
            );
            void this.router.navigate(['/exams', created]);
          }
        });
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't open the form", EXAM_ERRORS[p.code] ?? p.detail);
    } finally {
      this.opening.set(false);
    }
  }
}
