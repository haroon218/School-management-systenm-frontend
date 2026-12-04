import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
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
  UiPageHeader,
  UiSkeleton,
} from '../../../shared/ui';
import { ScheduleDrawer, type ScheduleDrawerData } from '../components/schedule.drawer';
import { MANAGE, TimetableNav } from '../components/timetable-nav';
import { TimetableApi } from '../data-access/timetable.api';
import {
  type BellSchedule,
  minutes,
  TIMETABLE_ERRORS,
  WEEK_ORDER,
  WEEKDAY_SHORT,
} from '../data-access/timetable.models';

/** `/timetable/bell-schedules` — the periods of the school day, per set of weekdays. */
@Component({
  selector: 'app-bell-schedules-page',
  imports: [
    HasPermissionDirective,
    TimetableNav,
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
      title="Bell schedules"
      [description]="(ctx.branch()?.name ?? '') + ' · ' + (ctx.academicYear()?.name ?? '')"
      [breadcrumbs]="[{ label: 'Timetable', link: '/timetable' }, { label: 'Bell schedules' }]"
    >
      <button
        uiButton
        icon="plus"
        *hasPermission="manage"
        [disabled]="!schedules()"
        (click)="edit(null)"
      >
        New schedule
      </button>
    </ui-page-header>
    <app-timetable-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load bell schedules"
          [description]="err"
        >
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!schedules()) {
      <div class="grid gap-4 lg:grid-cols-2">
        <ui-card><ui-skeleton class="h-72 w-full" /></ui-card>
        <ui-card><ui-skeleton class="h-72 w-full" /></ui-card>
      </div>
    } @else if (!schedules()!.length) {
      <ui-card>
        <ui-empty-state
          icon="clock"
          title="No bell schedule yet"
          description="Add the periods of the school day. Days with different timings (a short Friday) get their own schedule."
        >
          <button uiButton icon="plus" *hasPermission="manage" (click)="edit(null)">
            New schedule
          </button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <div class="grid gap-4 lg:grid-cols-2">
        @for (s of schedules(); track s.id) {
          <ui-card>
            <div class="mb-3 flex items-start justify-between gap-3">
              <div>
                <h2 class="text-base font-semibold text-fg">{{ s.name }}</h2>
                <p class="mt-1 flex flex-wrap gap-1">
                  @for (d of order; track d) {
                    @if (s.weekdays.includes(d)) {
                      <ui-badge tone="primary">{{ short[d] }}</ui-badge>
                    }
                  }
                </p>
              </div>
              <span class="flex gap-1" *hasPermission="manage">
                <button
                  uiButton
                  variant="ghost"
                  size="icon"
                  icon="pencil"
                  [attr.aria-label]="'Edit ' + s.name"
                  (click)="edit(s)"
                ></button>
                <button
                  uiButton
                  variant="ghost"
                  size="icon"
                  icon="trash"
                  [attr.aria-label]="'Delete ' + s.name"
                  (click)="remove(s)"
                ></button>
              </span>
            </div>
            <table class="w-full text-sm">
              <caption class="sr-only">
                {{
                  s.name
                }}
                periods
              </caption>
              <thead>
                <tr class="border-b border-border text-xs text-fg-muted">
                  <th scope="col" class="py-1.5 text-left font-medium">Period</th>
                  <th scope="col" class="py-1.5 text-left font-medium">Time</th>
                  <th scope="col" class="py-1.5 text-right font-medium">Minutes</th>
                </tr>
              </thead>
              <tbody>
                @for (p of s.periods; track p.id) {
                  <tr
                    class="border-b border-border last:border-0"
                    [class.text-fg-muted]="p.is_break"
                  >
                    <th
                      scope="row"
                      class="py-1.5 text-left font-normal"
                      [class.text-fg]="!p.is_break"
                      [class.italic]="p.is_break"
                    >
                      {{ p.name }}
                    </th>
                    <td class="py-1.5 tabular-nums">{{ p.start_time }}–{{ p.end_time }}</td>
                    <td class="py-1.5 text-right tabular-nums">
                      {{ length(p.start_time, p.end_time) }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
            <p class="mt-3 text-xs text-fg-muted">
              {{ lessons(s) }} lesson periods · {{ s.periods[0]?.start_time }}–{{
                s.periods.at(-1)?.end_time
              }}
            </p>
          </ui-card>
        }
      </div>
    }
  `,
})
export class BellSchedulesPage {
  protected readonly ctx = inject(TenantContext);
  private readonly api = inject(TimetableApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly manage = MANAGE;
  protected readonly order = WEEK_ORDER;
  protected readonly short = WEEKDAY_SHORT;

  protected readonly schedules = signal<BellSchedule[] | null>(null);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  constructor() {
    effect(() => {
      this.ctx.branchId();
      this.ctx.academicYearId();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const branch = this.ctx.branchId();
    const year = this.ctx.academicYearId();
    if (!branch || !year) return;
    const mine = ++this.seq;
    this.error.set(null);
    this.schedules.set(null);
    try {
      const s = await firstValueFrom(this.api.schedules(branch, year));
      if (mine === this.seq) this.schedules.set(s);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected length = (a: string, b: string) => minutes(b) - minutes(a);
  protected lessons = (s: BellSchedule) => s.periods.filter((p) => !p.is_break).length;

  protected edit(s: BellSchedule | null): void {
    const branch = this.ctx.branchId()!;
    const year = this.ctx.academicYearId()!;
    const taken = (this.schedules() ?? []).filter((o) => o.id !== s?.id).flatMap((o) => o.weekdays);
    this.drawer
      .open<boolean, ScheduleDrawerData, ScheduleDrawer>(
        ScheduleDrawer,
        {
          schedule: s,
          taken,
          save: async (input) => {
            const saved = await firstValueFrom(
              this.api.saveSchedule(s?.id ?? null, {
                ...input,
                branch_id: branch,
                academic_year_id: year,
              }),
            );
            this.schedules.update((list) =>
              s
                ? (list ?? []).map((x) => (x.id === saved.id ? saved : x))
                : [...(list ?? []), saved],
            );
          },
        },
        '36rem',
      )
      .closed.subscribe((ok) => ok && this.toast.success(s ? 'Schedule saved' : 'Schedule added'));
  }

  protected async remove(s: BellSchedule): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Delete ${s.name}?`,
      message: 'Schedules used by a timetable or an attendance register can’t be deleted.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.deleteSchedule(s.id));
      this.schedules.update((list) => (list ?? []).filter((x) => x.id !== s.id));
      this.toast.success('Schedule deleted');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't delete the schedule", TIMETABLE_ERRORS[p.code] ?? p.detail);
    }
  }
}
