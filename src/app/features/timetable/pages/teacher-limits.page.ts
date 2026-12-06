import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { firstValueFrom, forkJoin } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import {
  DrawerService,
  type TabItem,
  ToastService,
  UiAvatar,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiIcon,
  UiInput,
  UiPageHeader,
  UiSkeleton,
  UiStatCard,
  UiTabs,
} from '../../../shared/ui';
import { LimitsDrawer, type LimitsDrawerData } from '../components/limits.drawer';
import { MANAGE, TimetableNav } from '../components/timetable-nav';
import { TimetableApi } from '../data-access/timetable.api';
import {
  type BellSchedule,
  type ConstraintInput,
  gridDays,
  loadSummary,
  type TeacherConstraint,
  TIMETABLE_ERRORS,
  WEEKDAY_NAMES,
  WEEKDAY_SHORT,
} from '../data-access/timetable.models';

type View = 'teaching' | 'limited' | 'over' | 'all';

/** `/timetable/limits` — each teacher's daily maximum and unavailable periods, which the generator respects. */
@Component({
  selector: 'app-teacher-limits-page',
  imports: [
    TimetableNav,
    UiAvatar,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiInput,
    UiPageHeader,
    UiSkeleton,
    UiStatCard,
    UiTabs,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Timetable"
      [description]="
        'Teacher limits · ' +
        (ctx.branch()?.name ?? '') +
        ' — the generator and clash checks follow them.'
      "
      [breadcrumbs]="[{ label: 'Timetable', link: '/timetable' }, { label: 'Teacher limits' }]"
    />
    <app-timetable-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load teacher limits"
          [description]="err"
        >
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      @let s = stats();
      <section class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Summary">
        <ui-stat-card
          label="Teaching staff"
          icon="users"
          [value]="s ? s.teaching : '—'"
          [loading]="!s"
          [hint]="s ? s.lessons + ' lessons a week' : ''"
        />
        <ui-stat-card
          label="With a daily max"
          icon="clock"
          tone="info"
          [value]="s ? s.limited : '—'"
          [loading]="!s"
          hint="Most periods a day"
        />
        <ui-stat-card
          label="Unavailable periods"
          icon="calendar"
          tone="warning"
          [value]="s ? s.unavailable : '—'"
          [loading]="!s"
          [hint]="s ? 'Across ' + s.withOff + ' teacher' + (s.withOff === 1 ? '' : 's') : ''"
        />
        <ui-stat-card
          label="Over their limit"
          icon="warning"
          [tone]="s && s.over ? 'danger' : 'success'"
          [value]="s ? s.over : '—'"
          [loading]="!s"
          [hint]="s && s.over ? 'Move lessons to clear the clash' : 'Everyone’s within limits'"
        />
      </section>

      <ui-card class="mt-6" flush>
        <div
          class="flex flex-col gap-3 border-b border-border px-4 pt-2 sm:flex-row sm:items-center sm:justify-between"
        >
          <ui-tabs [tabs]="tabs()" [active]="view()" (activeChange)="view.set($any($event))" />
          <label class="relative mb-2 block w-full max-w-xs">
            <span class="sr-only">Search staff</span>
            <ui-icon
              name="search"
              [size]="15"
              class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-subtle"
            />
            <input
              uiInput
              type="search"
              class="pl-9"
              placeholder="Name or employee code"
              [value]="q()"
              (input)="q.set($any($event.target).value)"
            />
          </label>
        </div>

        @if (!rows()) {
          <div class="flex flex-col gap-3 p-4">
            @for (i of [1, 2, 3, 4]; track i) {
              <ui-skeleton class="h-16 rounded-lg" />
            }
          </div>
        } @else if (!visible().length) {
          <ui-empty-state
            icon="users"
            [title]="q() ? 'No staff match' : 'Nobody here'"
            [description]="
              q()
                ? 'Try part of a name or an employee code.'
                : view() === 'over'
                  ? 'No teacher is over their daily maximum.'
                  : 'Set a limit and the teacher shows here.'
            "
          />
        } @else {
          <ul class="divide-y divide-border" data-testid="teacher-limits">
            @for (t of visible(); track t.employee_id) {
              @let sum = summary(t);
              <li
                class="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-3 px-4 py-3.5 transition-colors hover:bg-surface-2/60 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,0.9fr)_auto]"
              >
                <div class="flex min-w-0 items-center gap-3">
                  <ui-avatar [name]="t.full_name" [size]="36" />
                  <div class="min-w-0">
                    <p class="flex items-center gap-2 truncate text-sm font-medium text-fg">
                      {{ t.full_name }}
                      @if (!t.teaches) {
                        <ui-badge tone="neutral">Non-teaching</ui-badge>
                      }
                    </p>
                    <p class="truncate text-xs text-fg-muted">
                      {{ t.employee_code }}{{ t.note ? ' · ' + t.note : '' }}
                    </p>
                  </div>
                </div>

                <div
                  class="order-last col-span-2 flex items-end gap-1.5 md:order-none md:col-span-1"
                  role="img"
                  [attr.aria-label]="loadLabel(t)"
                >
                  @for (d of days(); track d) {
                    @let n = t.load[d];
                    @let hot = t.max_periods_per_day != null && n > t.max_periods_per_day;
                    <div
                      class="flex w-7 flex-col items-center gap-1"
                      [attr.title]="names[d] + ': ' + n + ' lesson' + (n === 1 ? '' : 's')"
                    >
                      <div
                        class="relative flex h-10 w-full items-end overflow-hidden rounded-sm bg-surface-2"
                      >
                        <div
                          class="w-full rounded-t-sm transition-all"
                          [class]="
                            hot ? 'bg-danger' : offOn(t, d) ? 'bg-warning' : 'bg-primary-500'
                          "
                          [style.height.%]="(n / scale()) * 100"
                        ></div>
                        @if (t.max_periods_per_day != null) {
                          <div
                            class="absolute inset-x-0 border-t border-dashed border-fg-muted"
                            [style.bottom.%]="(t.max_periods_per_day / scale()) * 100"
                          ></div>
                        }
                      </div>
                      <span class="text-[10px] leading-none text-fg-subtle">{{ short[d] }}</span>
                    </div>
                  }
                </div>

                <div class="hidden flex-wrap items-center gap-1.5 md:flex">
                  @if (t.max_periods_per_day != null) {
                    <ui-badge [tone]="sum.over ? 'danger' : 'info'">
                      Max {{ t.max_periods_per_day }}/day
                    </ui-badge>
                  } @else {
                    <span class="text-xs text-fg-subtle">No daily max</span>
                  }
                  @if (t.unavailable.length) {
                    <ui-badge tone="warning">{{ t.unavailable.length }} unavailable</ui-badge>
                  }
                  <span class="basis-full text-xs text-fg-muted tabular-nums"
                    >{{ sum.week }} a week · busiest {{ sum.peak }}</span
                  >
                </div>

                @if (canEdit()) {
                  <button
                    uiButton
                    variant="outline"
                    size="sm"
                    icon="pencil"
                    [attr.aria-label]="'Edit limits for ' + t.full_name"
                    (click)="edit(t)"
                  >
                    Edit
                  </button>
                }
              </li>
            }
          </ul>
        }
      </ui-card>
    }
  `,
})
export class TeacherLimitsPage {
  protected readonly ctx = inject(TenantContext);
  private readonly auth = inject(AuthService);
  private readonly api = inject(TimetableApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);

  protected readonly names = WEEKDAY_NAMES;
  protected readonly short = WEEKDAY_SHORT;
  protected readonly rows = signal<TeacherConstraint[] | null>(null);
  protected readonly schedules = signal<BellSchedule[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly view = signal<View>('teaching');
  protected readonly q = signal('');
  protected readonly canEdit = computed(() => this.auth.canAny(MANAGE));
  private seq = 0;

  protected readonly days = computed(() => {
    const d = gridDays(this.schedules());
    return d.length ? d : [1, 2, 3, 4, 5, 6];
  });
  /** One scale for every row's bars so teachers compare at a glance. */
  protected readonly scale = computed(() =>
    Math.max(1, ...(this.rows() ?? []).flatMap((t) => [...t.load, t.max_periods_per_day ?? 0])),
  );
  protected readonly stats = computed(() => {
    const r = this.rows();
    if (!r) return null;
    const teaching = r.filter((t) => t.teaches);
    const withOff = r.filter((t) => t.unavailable.length);
    return {
      teaching: teaching.length,
      lessons: r.reduce((n, t) => n + loadSummary(t).week, 0),
      limited: r.filter((t) => t.max_periods_per_day != null).length,
      unavailable: withOff.reduce((n, t) => n + t.unavailable.length, 0),
      withOff: withOff.length,
      over: r.filter((t) => loadSummary(t).over).length,
    };
  });
  protected readonly tabs = computed<TabItem[]>(() => {
    const r = this.rows() ?? [];
    const n = (v: View) => r.filter((t) => this.inView(t, v)).length;
    return [
      { id: 'teaching', label: 'Teaching', count: n('teaching') },
      { id: 'limited', label: 'With limits', count: n('limited') },
      { id: 'over', label: 'Over limit', count: n('over') },
      { id: 'all', label: 'All staff', count: r.length },
    ];
  });
  protected readonly visible = computed(() => {
    const q = this.q().trim().toLowerCase();
    return (this.rows() ?? []).filter(
      (t) =>
        this.inView(t, this.view()) &&
        (!q || t.full_name.toLowerCase().includes(q) || t.employee_code.toLowerCase().includes(q)),
    );
  });

  constructor() {
    effect(() => {
      this.ctx.branchId();
      this.ctx.academicYearId();
      untracked(() => void this.load());
    });
  }

  private inView(t: TeacherConstraint, v: View): boolean {
    switch (v) {
      case 'teaching':
        return t.teaches || loadSummary(t).week > 0;
      case 'limited':
        return t.max_periods_per_day != null || t.unavailable.length > 0;
      case 'over':
        return loadSummary(t).over;
      default:
        return true;
    }
  }

  async load(): Promise<void> {
    const branch = this.ctx.branchId();
    const year = this.ctx.academicYearId();
    const mine = ++this.seq;
    this.error.set(null);
    this.rows.set(null);
    if (!branch || !year) return;
    try {
      const [rows, schedules] = await firstValueFrom(
        forkJoin([this.api.teacherConstraints(branch, year), this.api.schedules(branch, year)]),
      );
      if (mine !== this.seq) return;
      this.schedules.set(schedules);
      this.rows.set(rows);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected summary = loadSummary;

  protected offOn(t: TeacherConstraint, day: number): boolean {
    return t.unavailable.some((u) => u.weekday === day);
  }

  protected loadLabel(t: TeacherConstraint): string {
    const parts = this.days().map((d) => `${this.short[d]} ${t.load[d]}`);
    const max = t.max_periods_per_day != null ? `, max ${t.max_periods_per_day} a day` : '';
    return `Lessons per day: ${parts.join(', ')}${max}`;
  }

  protected edit(t: TeacherConstraint): void {
    const year = this.ctx.academicYearId();
    if (!year) return;
    if (!this.schedules().length) {
      this.toast.error('No bell schedule yet', 'Set up the periods of the school day first.');
      return;
    }
    this.drawer
      .open<ConstraintInput, LimitsDrawerData, LimitsDrawer>(
        LimitsDrawer,
        { teacher: t, schedules: this.schedules(), academicYearId: year },
        '34rem',
      )
      .closed.subscribe((input) => input && void this.save(t, input));
  }

  private async save(t: TeacherConstraint, input: ConstraintInput): Promise<void> {
    try {
      const next = await firstValueFrom(this.api.setTeacherConstraint(t.employee_id, input));
      this.rows.update((r) => r?.map((x) => (x.employee_id === next.employee_id ? next : x)) ?? r);
      const s = loadSummary(next);
      if (s.over)
        this.toast.success(
          `Limits saved for ${next.full_name}`,
          'Some days are already over the maximum — they show as clashes in the section timetables.',
        );
      else this.toast.success(`Limits saved for ${next.full_name}`);
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't save the limits", TIMETABLE_ERRORS[p.code] ?? p.detail);
    }
  }
}
