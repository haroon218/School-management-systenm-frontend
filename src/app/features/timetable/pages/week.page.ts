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
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import {
  type ComboOption,
  UiBadge,
  UiButton,
  UiCard,
  UiCombobox,
  UiDatePicker,
  UiEmptyState,
  UiFormField,
  UiPageHeader,
  UiSkeleton,
  addDays,
  todayIso,
} from '../../../shared/ui';
import { TimetableNav } from '../components/timetable-nav';
import { WeekGrid, type WeekCell } from '../components/week-grid';
import { TimetableApi } from '../data-access/timetable.api';
import {
  type BellSchedule,
  type Lookups,
  type Slot,
  type SubLesson,
  subjectTone,
  type Week,
  weekDates,
} from '../data-access/timetable.models';

type Kind = 'teacher' | 'room';

/**
 * `/timetable/teachers?teacher=&date=` and `/timetable/rooms?room=&date=` — one person's or room's week
 * from the timetables in effect, with cover given or taken that week (teachers).
 */
@Component({
  selector: 'app-timetable-week-page',
  imports: [
    FormsModule,
    TimetableNav,
    UiBadge,
    UiButton,
    UiCard,
    UiCombobox,
    UiDatePicker,
    UiEmptyState,
    UiFormField,
    UiPageHeader,
    UiSkeleton,
    WeekGrid,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      [title]="kind === 'teacher' ? 'Teacher timetable' : 'Room timetable'"
      [description]="heading()"
      [breadcrumbs]="[
        { label: 'Timetable', link: '/timetable' },
        { label: kind === 'teacher' ? 'Teachers' : 'Rooms' },
      ]"
    />
    <app-timetable-nav />

    <ui-card class="mb-4">
      <div class="grid items-end gap-4 sm:grid-cols-[1fr_auto]">
        <ui-form-field [label]="kind === 'teacher' ? 'Teacher' : 'Room'" for="wk-who">
          <ui-combobox
            id="wk-who"
            [placeholder]="kind === 'teacher' ? 'Search staff…' : 'Search rooms…'"
            [options]="options()"
            [ngModel]="target() ?? null"
            (ngModelChange)="pick($event)"
          />
        </ui-form-field>
        <div class="flex items-end gap-1" role="group" aria-label="Week">
          <button
            uiButton
            variant="outline"
            size="icon"
            icon="chevron-left"
            aria-label="Previous week"
            (click)="shift(-7)"
          ></button>
          <ui-form-field label="Week of" for="wk-date">
            <ui-date-picker
              id="wk-date"
              class="w-40"
              [ngModel]="day()"
              (ngModelChange)="go({ date: $event })"
            />
          </ui-form-field>
          <button
            uiButton
            variant="outline"
            size="icon"
            icon="chevron-right"
            aria-label="Next week"
            (click)="shift(7)"
          ></button>
        </div>
      </div>
    </ui-card>

    @if (!target()) {
      <ui-card>
        <ui-empty-state
          [icon]="kind === 'teacher' ? 'users' : 'school'"
          [title]="kind === 'teacher' ? 'Choose a teacher' : 'Choose a room'"
          [description]="
            kind === 'teacher'
              ? 'See their lessons for the week, including cover.'
              : 'See which sections use it through the week.'
          "
        />
      </ui-card>
    } @else if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the week" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!week() || !schedules()) {
      <ui-card><ui-skeleton class="h-96 w-full" /></ui-card>
    } @else {
      @let w = week()!;
      <p class="mb-3 text-sm text-fg-muted" role="status">
        <span class="font-semibold text-fg tabular-nums">{{ w.slots.length }}</span>
        lesson{{ w.slots.length === 1 ? '' : 's' }} a week
        @if (kind === 'teacher' && w.substitutions.length) {
          ·
          <span class="font-semibold text-fg tabular-nums">{{ w.substitutions.length }}</span> cover
          change{{ w.substitutions.length === 1 ? '' : 's' }} this week
        }
      </p>
      @if (!schedules()!.length) {
        <ui-card><ui-empty-state icon="clock" title="No bell schedule for this year" /></ui-card>
      } @else {
        <ui-card flush>
          <app-week-grid
            [schedules]="schedules()!"
            [dates]="dates()"
            [highlight]="todayDay()"
            [caption]="heading()"
          >
            <ng-template let-cell>
              @let c = asCell(cell);
              @let s = at(c);
              @let cover = coverAt(c);
              @if (s || cover) {
                @let l = (cover?.slot ?? s)!;
                <div
                  class="flex h-full min-h-14 flex-col rounded-md px-2 py-1.5"
                  [class]="tone(l.subject_id)"
                  [class.opacity-50]="cover && !covering(cover)"
                >
                  <span class="truncate text-xs font-semibold"
                    >{{ l.class_name }} · {{ l.section_name }}</span
                  >
                  <span class="truncate text-[11px] opacity-80">{{
                    l.subject_name || 'Activity'
                  }}</span>
                  <span class="truncate text-[11px] opacity-70">{{
                    kind === 'teacher' ? l.room_name : l.employee_name
                  }}</span>
                  @if (cover) {
                    <ui-badge class="mt-1 self-start" [tone]="covering(cover) ? 'info' : 'warning'">
                      {{
                        covering(cover)
                          ? 'Covering ' + cover.original_employee_name
                          : 'Covered by ' + cover.substitute_employee_name
                      }}
                    </ui-badge>
                  }
                </div>
              }
            </ng-template>
          </app-week-grid>
        </ui-card>
      }
    }
  `,
})
export class WeekPage {
  readonly teacher = input<string>();
  readonly room = input<string>();
  readonly date = input<string>();

  protected readonly kind: Kind = inject(ActivatedRoute).snapshot.data['kind'] ?? 'teacher';
  private readonly ctx = inject(TenantContext);
  private readonly api = inject(TimetableApi);
  private readonly router = inject(Router);
  protected readonly tone = subjectTone;

  protected readonly target = computed(() =>
    this.kind === 'teacher' ? this.teacher() : this.room(),
  );
  protected readonly day = computed(() => this.date() || todayIso());
  protected readonly lookups = signal<Lookups | null>(null);
  protected readonly schedules = signal<BellSchedule[] | null>(null);
  protected readonly week = signal<Week | null>(null);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  protected readonly options = computed<ComboOption[]>(() =>
    this.kind === 'teacher'
      ? (this.lookups()?.staff ?? [])
          .filter((s) => s.teaches || s.id === this.target())
          .map((s) => ({ value: s.id, label: s.full_name, hint: s.employee_code }))
      : (this.lookups()?.rooms ?? []).map((r) => ({ value: r.id, label: r.name, hint: r.code })),
  );
  protected readonly heading = computed(() => {
    const w = this.week();
    const name = w?.employee?.full_name ?? w?.room?.name ?? '';
    return w
      ? `${name} · week of ${new Date(w.week_start + 'T00:00:00Z').toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' })}`
      : '';
  });
  protected readonly dates = computed(() =>
    this.week() ? weekDates(this.week()!.week_start) : null,
  );
  protected readonly todayDay = computed(() => {
    const t = todayIso();
    const d = this.dates();
    return d && Object.values(d).includes(t) ? new Date(`${t}T00:00:00Z`).getUTCDay() : null;
  });
  private readonly byCell = computed(() => {
    const m = new Map<string, Slot>();
    for (const s of this.week()?.slots ?? []) m.set(`${s.weekday}|${s.period_id}`, s);
    return m;
  });
  private readonly coverByCell = computed(() => {
    const m = new Map<string, SubLesson>();
    for (const s of this.week()?.substitutions ?? [])
      m.set(`${s.slot.weekday}|${s.slot.period_id}`, s);
    return m;
  });

  constructor() {
    effect(() => {
      const branch = this.ctx.branchId();
      const year = this.ctx.academicYearId();
      untracked(() => {
        if (!branch || !year) return;
        this.api
          .lookups(branch, year)
          .subscribe({ next: (l) => this.lookups.set(l), error: () => this.lookups.set(null) });
        this.schedules.set(null);
        this.api
          .schedules(branch, year)
          .subscribe({ next: (s) => this.schedules.set(s), error: () => this.schedules.set([]) });
      });
    });
    effect(() => {
      this.target();
      this.day();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const id = this.target();
    const mine = ++this.seq;
    this.error.set(null);
    this.week.set(null);
    if (!id) return;
    try {
      const w = await firstValueFrom(
        this.kind === 'teacher'
          ? this.api.teacherWeek(id, this.day())
          : this.api.roomWeek(id, this.day()),
      );
      if (mine === this.seq) this.week.set(w);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected asCell = (c: unknown) => c as WeekCell;
  protected at = (c: WeekCell) => this.byCell().get(`${c.day}|${c.period.id}`);
  protected coverAt = (c: WeekCell) => this.coverByCell().get(`${c.day}|${c.period.id}`);
  protected covering = (s: SubLesson) => s.substitute_employee_id === this.target();

  protected go(q: Record<string, string | null>): void {
    void this.router.navigate([], {
      queryParams: q,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected pick(id: string | null): void {
    this.go({ [this.kind]: id || null });
  }

  protected shift(days: number): void {
    this.go({ date: addDays(this.day(), days) });
  }
}
