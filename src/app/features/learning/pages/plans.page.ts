import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  DialogService,
  DrawerService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiIcon,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
  addDays,
  todayIso,
} from '../../../shared/ui';
import { LearningNav } from '../components/learning-nav';
import { LessonDrawer, type LessonAction, type LessonData } from '../components/lesson.drawer';
import { PlanDrawer, type PlanFormData } from '../components/plan.drawer';
import type { Target } from '../data-access/homework.models';
import { PLAN_SET } from '../data-access/homework.perms';
import { PlansApi } from '../data-access/plans.api';
import {
  PLAN_ERRORS,
  PLAN_STATUS,
  byDate,
  weekStart,
  type LessonPlan,
  type LessonPlanSummary,
  type PlanStatus,
} from '../data-access/plans.models';

/** `/learning/plans` — the week's lesson plans, marked done or skipped as they are taught. */
@Component({
  selector: 'app-plans-page',
  imports: [
    DatePipe,
    FormsModule,
    HasPermissionDirective,
    LearningNav,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Lesson plans"
      description="Plan the week’s lessons and mark them done as you teach them."
      [breadcrumbs]="[{ label: 'Learning', link: '/learning' }, { label: 'Lesson plans' }]"
    >
      <button *hasPermission="setPerm" uiButton icon="plus" (click)="edit()">Plan a lesson</button>
    </ui-page-header>
    <app-learning-nav />

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <div class="flex items-center gap-1">
        <button uiButton variant="outline" size="sm" aria-label="Previous week" (click)="shift(-7)">
          <ui-icon name="chevron-left" [size]="16" />
        </button>
        <span class="min-w-40 text-center text-sm font-medium text-fg" data-testid="week">
          {{ from() | date: 'd MMM' }} – {{ to() | date: 'd MMM y' }}
        </span>
        <button uiButton variant="outline" size="sm" aria-label="Next week" (click)="shift(7)">
          <ui-icon name="chevron-right" [size]="16" />
        </button>
        <button uiButton variant="ghost" size="sm" (click)="thisWeek()">This week</button>
      </div>
      <select
        uiSelect
        class="sm:w-64!"
        aria-label="Section and subject"
        [ngModel]="targetKey()"
        (ngModelChange)="targetKey.set($event); load()"
      >
        <option value="">All classes</option>
        @for (t of targets(); track t.section_id + t.subject_id) {
          <option [value]="t.section_id + '|' + t.subject_id">
            {{ t.class_name }} {{ t.section_name }} · {{ t.subject_name }}
          </option>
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
        <option value="planned">Planned</option>
        <option value="done">Done</option>
        <option value="skipped">Skipped</option>
      </select>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load lesson plans" [description]="err">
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
          icon="calendar"
          title="No lessons planned this week"
          description="Plan lessons and link them to the syllabus to track coverage."
        />
      </ui-card>
    } @else {
      <p class="mb-3 text-sm text-fg-muted" data-testid="week-summary">
        {{ counts().planned }} planned · {{ counts().done }} done · {{ counts().overdue }} overdue
      </p>
      <div class="flex flex-col gap-4">
        @for (d of days(); track d.date) {
          <ui-card flush>
            <h2 class="border-b border-border px-4 py-2.5 text-sm font-semibold text-fg">
              {{ d.date | date: 'EEEE d MMM' }}
              @if (d.date === today) {
                <ui-badge tone="primary" class="ml-1">Today</ui-badge>
              }
            </h2>
            <ul class="divide-y divide-border">
              @for (p of d.plans; track p.id) {
                <li
                  class="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  [attr.data-testid]="'plan-' + p.title"
                >
                  <div class="min-w-0">
                    <button
                      type="button"
                      class="text-left font-medium text-fg hover:text-primary-600"
                      (click)="open(p)"
                    >
                      {{ p.title }}
                    </button>
                    <p class="text-xs text-fg-muted">
                      {{ p.class_name }} {{ p.section_name }} · {{ p.subject_name }}
                      @if (p.unit_title) {
                        · {{ p.unit_title }}
                      }
                      · {{ p.periods }} {{ p.periods === 1 ? 'period' : 'periods' }}
                    </p>
                  </div>
                  <div class="flex items-center gap-2">
                    @if (p.overdue) {
                      <ui-badge tone="danger">Overdue</ui-badge>
                    }
                    <ui-badge [tone]="statuses[p.status].tone">{{
                      statuses[p.status].label
                    }}</ui-badge>
                  </div>
                </li>
              }
            </ul>
          </ui-card>
        }
      </div>
    }
  `,
})
export class PlansPage {
  private readonly api = inject(PlansApi);
  private readonly auth = inject(AuthService);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly setPerm = PLAN_SET;
  protected readonly statuses = PLAN_STATUS;
  protected readonly today = todayIso();
  protected readonly from = signal(weekStart(this.today));
  protected readonly to = computed(() => addDays(this.from(), 6));
  protected readonly targets = signal<Target[]>([]);
  protected readonly targetKey = signal('');
  protected readonly status = signal<PlanStatus | ''>('');
  protected readonly items = signal<LessonPlanSummary[] | null>(null);
  protected readonly days = computed(() => byDate(this.items() ?? []));
  protected readonly counts = computed(() => {
    const i = this.items() ?? [];
    return {
      planned: i.filter((p) => p.status === 'planned').length,
      done: i.filter((p) => p.status === 'done').length,
      overdue: i.filter((p) => p.overdue).length,
    };
  });
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  constructor() {
    void this.load();
    if (this.auth.canAny(PLAN_SET))
      firstValueFrom(this.api.targets()).then(
        (t) => this.targets.set(t),
        () => undefined,
      );
  }

  protected shift(days: number): void {
    this.from.set(addDays(this.from(), days));
    void this.load();
  }

  protected thisWeek(): void {
    this.from.set(weekStart(this.today));
    void this.load();
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.items.set(null);
    const [section, subject] = this.targetKey().split('|');
    try {
      const items = await firstValueFrom(
        this.api.plans({
          from: this.from(),
          to: this.to(),
          section_id: section || undefined,
          subject_id: subject || undefined,
          status: this.status() || undefined,
        }),
      );
      if (mine === this.seq) this.items.set(items);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async open(s: LessonPlanSummary): Promise<void> {
    let plan: LessonPlan;
    try {
      plan = await firstValueFrom(this.api.plan(s.id));
    } catch (e) {
      this.toast.error('Couldn’t open it', toProblem(e).detail);
      return;
    }
    this.drawer
      .open<LessonAction, LessonData, LessonDrawer>(
        LessonDrawer,
        {
          plan,
          canEdit: this.auth.canAny(PLAN_SET),
          setStatus: (st, reflection) => firstValueFrom(this.api.setStatus(s.id, st, reflection)),
        },
        '32rem',
      )
      .closed.subscribe((a) => {
        if (a === 'changed') {
          this.toast.success('Lesson updated');
          void this.load();
        } else if (a === 'edit') void this.edit(plan);
        else if (a === 'delete') void this.remove(plan);
      });
  }

  protected async edit(plan?: LessonPlan): Promise<void> {
    let targets = this.targets();
    try {
      if (!targets.length) this.targets.set((targets = await firstValueFrom(this.api.targets())));
    } catch (e) {
      this.toast.error('Couldn’t load', toProblem(e).detail);
      return;
    }
    if (!targets.length && !plan) {
      this.toast.info('You aren’t assigned to teach any class this year.');
      return;
    }
    const [section, subject] = this.targetKey().split('|');
    const preset = targets.filter((t) => t.section_id === section && t.subject_id === subject);
    this.drawer
      .open<LessonPlan, PlanFormData, PlanDrawer>(
        PlanDrawer,
        {
          targets:
            plan || !preset.length
              ? targets
              : [...preset, ...targets.filter((t) => !preset.includes(t))],
          plan,
          date: this.from() <= this.today && this.today <= this.to() ? this.today : this.from(),
          units: async (c, j) => (await firstValueFrom(this.api.syllabus(c, j))).units,
          save: (input) => firstValueFrom(this.api.savePlan(plan?.id ?? null, input)),
        },
        '36rem',
      )
      .closed.subscribe((r) => {
        if (!r) return;
        this.toast.success(plan ? 'Lesson plan saved' : 'Lesson planned');
        void this.load();
      });
  }

  protected async remove(p: LessonPlan): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `Delete “${p.title}”?`,
      message: 'The lesson plan will be removed.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.removePlan(p.id));
      this.toast.success('Lesson plan deleted');
      void this.load();
    } catch (e) {
      const pr = toProblem(e);
      this.toast.error('Couldn’t delete', PLAN_ERRORS[pr.code] ?? pr.detail);
    }
  }
}
