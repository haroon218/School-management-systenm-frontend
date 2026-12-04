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
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  DrawerService,
  type TableColumn,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiDatePicker,
  UiEmptyState,
  UiIcon,
  UiPageHeader,
  UiStatCard,
  todayIso,
} from '../../../shared/ui';
import { CoverDrawer, type CoverDrawerData } from '../components/cover.drawer';
import { SUBS, TimetableNav } from '../components/timetable-nav';
import { TimetableApi } from '../data-access/timetable.api';
import {
  type DayLesson,
  type SubstitutionDay,
  TIMETABLE_ERRORS,
} from '../data-access/timetable.models';

type Row = DayLesson & {
  id: string;
  time?: never;
  lesson?: never;
  teacher?: never;
  cover?: never;
  actions?: never;
};

/** `/timetable/substitutions?date=` — the cover board: absent teachers' lessons and who takes them. */
@Component({
  selector: 'app-substitutions-page',
  imports: [
    DatePipe,
    FormsModule,
    HasPermissionDirective,
    TimetableNav,
    UiBadge,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiDatePicker,
    UiEmptyState,
    UiIcon,
    UiPageHeader,
    UiStatCard,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Substitutions"
      [description]="(ctx.branch()?.name ?? '') + ' · ' + (day() | date: 'EEEE, MMMM d')"
      [breadcrumbs]="[{ label: 'Timetable', link: '/timetable' }, { label: 'Substitutions' }]"
    >
      <label class="sr-only" for="sub-date">Date</label>
      <ui-date-picker
        id="sub-date"
        class="w-40"
        [ngModel]="day()"
        (ngModelChange)="setDate($event)"
      />
    </ui-page-header>
    <app-timetable-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load the cover board"
          [description]="err"
        >
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      @let d = data();
      @if (d?.closed_reason) {
        <div
          class="mb-4 flex items-center gap-2 rounded-lg border border-border bg-surface-2 px-4 py-3 text-sm text-fg-muted"
          role="status"
        >
          <ui-icon name="calendar" [size]="16" /> School closed — no lessons need cover.
        </div>
      }
      <section class="grid gap-4 sm:grid-cols-3" aria-label="Cover figures">
        <ui-stat-card
          label="Teachers away"
          icon="users"
          tone="warning"
          [loading]="!d"
          [value]="d ? d.absent.length : '—'"
          [hint]="d ? 'From staff attendance' : ''"
        />
        <ui-stat-card
          label="Lessons to cover"
          icon="clock"
          tone="info"
          [loading]="!d"
          [value]="d ? needing(d) : '—'"
          [hint]="d ? d.lessons.length + ' affected' : ''"
        />
        <ui-stat-card
          label="Covered"
          icon="circle-check"
          tone="success"
          [loading]="!d"
          [value]="d ? covered(d) : '—'"
          [hint]="
            d && d.lessons.length ? (needing(d) ? needing(d) + ' still open' : 'All covered') : ''
          "
        />
      </section>

      @if (d && d.absent.length) {
        <ul class="mt-4 flex flex-wrap gap-2" aria-label="Teachers away">
          @for (a of d.absent; track a.employee_id) {
            <li
              class="flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-sm"
            >
              <span class="font-medium text-fg">{{ a.full_name }}</span>
              <ui-badge [tone]="a.status === 'leave' ? 'info' : 'danger'">{{
                a.status === 'leave' ? 'Leave' : 'Absent'
              }}</ui-badge>
              <span class="text-xs text-fg-muted tabular-nums"
                >{{ a.covered }}/{{ a.lessons }} covered</span
              >
            </li>
          }
        </ul>
      }

      <ui-card flush class="mt-4">
        <ui-data-table [columns]="columns" [rows]="rows()" [loading]="!d" trackBy="id">
          <ng-template uiCell="time" let-row>
            <p class="font-medium text-fg">{{ r(row).slot.period_name }}</p>
            <p class="text-xs text-fg-muted tabular-nums">
              {{ r(row).slot.start_time }}–{{ r(row).slot.end_time }}
            </p>
          </ng-template>
          <ng-template uiCell="lesson" let-row>
            <p class="font-medium text-fg">
              {{ r(row).slot.class_name }} · {{ r(row).slot.section_name }}
            </p>
            <p class="text-xs text-fg-muted">
              {{ r(row).slot.subject_name || 'Activity'
              }}{{ r(row).slot.room_name ? ' · ' + r(row).slot.room_name : '' }}
            </p>
          </ng-template>
          <ng-template uiCell="teacher" let-row>
            <span class="text-fg">{{ r(row).slot.employee_name || '—' }}</span>
          </ng-template>
          <ng-template uiCell="cover" let-row>
            @if (r(row).substitution; as sub) {
              <ui-badge tone="success" dot>{{ sub.substitute_employee_name }}</ui-badge>
            } @else {
              <ui-badge tone="warning" dot>Needs cover</ui-badge>
            }
          </ng-template>
          <ng-template uiCell="actions" let-row>
            <span class="flex justify-end gap-1" *hasPermission="subs">
              @if (r(row).substitution; as sub) {
                <button uiButton variant="ghost" size="sm" (click)="remove(sub.id)">Remove</button>
                <button uiButton variant="outline" size="sm" (click)="cover(r(row))">Change</button>
              } @else {
                <button uiButton size="sm" (click)="cover(r(row))">Find cover</button>
              }
            </span>
          </ng-template>
          <ui-empty-state
            empty
            icon="circle-check"
            [title]="d?.absent?.length ? 'Nothing to cover' : 'No teachers away'"
            [description]="
              d?.absent?.length
                ? 'The absent teachers have no lessons today.'
                : 'Lessons appear here when staff attendance marks a teacher absent or on leave.'
            "
          />
        </ui-data-table>
      </ui-card>
    }
  `,
})
export class SubstitutionsPage {
  readonly date = input<string>();

  protected readonly ctx = inject(TenantContext);
  private readonly api = inject(TimetableApi);
  private readonly router = inject(Router);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  protected readonly subs = SUBS;
  protected readonly r = (row: unknown) => row as Row;

  protected readonly day = computed(() => this.date() || todayIso());
  protected readonly data = signal<SubstitutionDay | null>(null);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  protected readonly columns: TableColumn<Row>[] = [
    { key: 'time', header: 'Period' },
    { key: 'lesson', header: 'Lesson' },
    { key: 'teacher', header: 'Teacher', class: 'hidden md:table-cell' },
    { key: 'cover', header: 'Cover' },
    { key: 'actions', header: '', align: 'right' },
  ];
  protected readonly rows = computed<Row[]>(() =>
    (this.data()?.lessons ?? []).map((l) => ({ ...l, id: l.slot.id })),
  );

  constructor() {
    effect(() => {
      this.ctx.branchId();
      this.day();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const branch = this.ctx.branchId();
    if (!branch) return;
    const mine = ++this.seq;
    this.error.set(null);
    this.data.set(null);
    try {
      const d = await firstValueFrom(this.api.substitutionDay(branch, this.day()));
      if (mine === this.seq) this.data.set(d);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected needing = (d: SubstitutionDay) => d.lessons.filter((l) => !l.substitution).length;
  protected covered = (d: SubstitutionDay) => d.lessons.filter((l) => l.substitution).length;

  protected setDate(d: string | null): void {
    void this.router.navigate([], {
      queryParams: { date: d && d !== todayIso() ? d : null },
      replaceUrl: true,
    });
  }

  protected cover(lesson: DayLesson): void {
    this.drawer
      .open<SubstitutionDay, CoverDrawerData, CoverDrawer>(
        CoverDrawer,
        { lesson, date: this.day() },
        '30rem',
      )
      .closed.subscribe((day) => {
        if (!day) return;
        this.data.set(day);
        this.toast.success('Cover arranged');
      });
  }

  protected async remove(id: string): Promise<void> {
    try {
      this.data.set(await firstValueFrom(this.api.removeSubstitution(id)));
      this.toast.success('Cover removed');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't remove the cover", TIMETABLE_ERRORS[p.code] ?? p.detail);
    }
  }
}
