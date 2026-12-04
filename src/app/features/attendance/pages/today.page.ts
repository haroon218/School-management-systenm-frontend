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
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  type TableColumn,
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
import { AttendanceNav, MARK } from '../components/attendance-nav';
import { AttendanceApi } from '../data-access/attendance.api';
import {
  closedLabel,
  type Daily,
  type DailySection,
  pctTone,
} from '../data-access/attendance.models';

type Row = DailySection & { actions?: never };

/** `/attendance` — the branch's registers for a day: who has marked, who hasn't, and the totals. */
@Component({
  selector: 'app-attendance-today-page',
  imports: [
    AttendanceNav,
    DatePipe,
    FormsModule,
    HasPermissionDirective,
    RouterLink,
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
      title="Attendance"
      [description]="(ctx.branch()?.name ?? '') + ' · ' + (day() | date: 'EEEE, MMMM d')"
      [breadcrumbs]="[{ label: 'Attendance' }]"
    >
      <label class="sr-only" for="att-date">Date</label>
      <ui-date-picker
        id="att-date"
        class="w-40"
        [max]="today"
        [ngModel]="day()"
        (ngModelChange)="setDate($event)"
      />
      <a
        uiButton
        icon="user-check"
        routerLink="/attendance/mark"
        [queryParams]="{ date: day() }"
        *hasPermission="mark"
        >Mark attendance</a
      >
    </ui-page-header>
    <app-attendance-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load attendance" [description]="err">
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
          <ui-icon name="calendar" [size]="16" />
          School closed — {{ closed(d!.closed_reason) }}. Registers taken anyway still count.
        </div>
      }
      <section class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Attendance figures">
        <ui-stat-card
          label="Present"
          icon="user-check"
          tone="success"
          [loading]="!d"
          [value]="d?.percentage != null ? d!.percentage + '%' : '—'"
          [hint]="
            d
              ? d.totals.total
                ? d.totals.total + (d.totals.total === 1 ? ' student' : ' students') + ' marked'
                : 'Nothing marked yet'
              : ''
          "
        />
        <ui-stat-card
          label="Registers taken"
          icon="clipboard"
          tone="info"
          [loading]="!d"
          [value]="d ? d.sections_marked + ' / ' + d.sections_total : '—'"
          [hint]="d ? pending(d) : ''"
        />
        <ui-stat-card
          label="Absent"
          icon="users"
          tone="danger"
          [loading]="!d"
          [value]="d ? d.totals.absent : '—'"
          [hint]="d ? d.totals.leave + ' on leave · ' + d.totals.excused + ' excused' : ''"
        />
        <ui-stat-card
          label="Late"
          icon="clock"
          tone="warning"
          [loading]="!d"
          [value]="d ? d.totals.late : '—'"
          [hint]="d ? d.totals.half_day + ' half day' : ''"
        />
      </section>

      <ui-card flush class="mt-6">
        <ui-data-table
          [columns]="columns"
          [rows]="rows()"
          [loading]="!d"
          trackBy="section_id"
          clickable
          (rowClick)="open($any($event))"
        >
          <ng-template uiCell="class_name" let-row>
            <p class="font-medium text-fg">{{ r(row).class_name }} · {{ r(row).section_name }}</p>
            <p class="text-xs text-fg-muted">
              {{ r(row).students }} {{ r(row).students === 1 ? 'student' : 'students' }}
            </p>
          </ng-template>
          <ng-template uiCell="marked" let-row>
            @if (r(row).marked) {
              <ui-badge tone="success" dot>Taken</ui-badge>
              @if (r(row).taken_at) {
                <p class="mt-0.5 text-xs text-fg-muted">{{ r(row).taken_at | date: 'h:mm a' }}</p>
              }
            } @else {
              <ui-badge tone="warning" dot>Not taken</ui-badge>
            }
          </ng-template>
          <ng-template uiCell="counts" let-row>
            @if (r(row).marked) {
              <span class="text-sm text-fg tabular-nums">
                {{ r(row).counts.present + r(row).counts.late }} in ·
                <span [class.text-danger]="r(row).counts.absent"
                  >{{ r(row).counts.absent }} absent</span
                >
              </span>
            } @else {
              <span class="text-fg-subtle">—</span>
            }
          </ng-template>
          <ng-template uiCell="percentage" let-row>
            @if (r(row).percentage != null) {
              <ui-badge [tone]="tone(r(row).percentage)">{{ r(row).percentage }}%</ui-badge>
            } @else {
              <span class="text-fg-subtle">—</span>
            }
          </ng-template>
          <ng-template uiCell="actions" let-row>
            <span class="flex justify-end gap-1">
              <a
                uiButton
                variant="ghost"
                size="sm"
                routerLink="/attendance/register"
                [queryParams]="{ section: r(row).section_id, month: day().slice(0, 7) }"
                (click)="$event.stopPropagation()"
                class="max-sm:hidden!"
                >Register</a
              >
              <a
                uiButton
                [variant]="r(row).marked ? 'outline' : 'primary'"
                size="sm"
                routerLink="/attendance/mark"
                [queryParams]="{ section: r(row).section_id, date: day() }"
                (click)="$event.stopPropagation()"
                *hasPermission="mark"
                >{{ r(row).marked ? 'Edit' : 'Mark' }}</a
              >
            </span>
          </ng-template>
          <ui-empty-state
            empty
            icon="school"
            title="No sections on this date"
            description="Sections appear here once the academic year covering this date has classes and sections."
          />
        </ui-data-table>
      </ui-card>
    }
  `,
})
export class TodayPage {
  /** `?date=YYYY-MM-DD` (default today). */
  readonly date = input<string>();

  protected readonly ctx = inject(TenantContext);
  private readonly api = inject(AttendanceApi);
  private readonly router = inject(Router);
  protected readonly mark = MARK;
  protected readonly today = todayIso();
  protected readonly closed = closedLabel;
  protected readonly tone = pctTone;
  protected readonly r = (row: unknown) => row as Row;

  protected readonly day = computed(() => this.date() || this.today);
  protected readonly data = signal<Daily | null>(null);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  protected readonly columns: TableColumn<Row>[] = [
    { key: 'class_name', header: 'Section' },
    { key: 'marked', header: 'Register' },
    { key: 'counts', header: 'Present · absent', class: 'hidden md:table-cell' },
    { key: 'percentage', header: 'Attendance', align: 'right' },
    { key: 'actions', header: '', align: 'right' },
  ];
  /** Untaken registers first, then in class order. */
  protected readonly rows = computed<Row[]>(() =>
    [...(this.data()?.sections ?? [])].sort((a, b) => Number(a.marked) - Number(b.marked)),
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
      const d = await firstValueFrom(this.api.daily(branch, this.day()));
      if (mine === this.seq) this.data.set(d);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected pending(d: Daily): string {
    const left = d.sections_total - d.sections_marked;
    return left ? `${left} still to take` : d.sections_total ? 'All taken' : '';
  }

  protected setDate(d: string | null): void {
    void this.router.navigate([], {
      queryParams: { date: d && d !== this.today ? d : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected open(row: Row): void {
    void this.router.navigate(['/attendance/register'], {
      queryParams: { section: row.section_id, month: this.day().slice(0, 7) },
    });
  }
}
