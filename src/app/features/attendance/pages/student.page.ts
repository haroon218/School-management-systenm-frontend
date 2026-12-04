import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import {
  UiBadge,
  UiButton,
  UiCard,
  UiCardHeader,
  UiEmptyState,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
  UiStatCard,
} from '../../../shared/ui';
import { AttendanceApi } from '../data-access/attendance.api';
import { pctTone, STATUS_META, type StudentAttendance } from '../data-access/attendance.models';

/** `/attendance/students/:studentId?year=` — a student's attendance for an academic year. */
@Component({
  selector: 'app-student-attendance-page',
  imports: [
    DatePipe,
    FormsModule,
    UiBadge,
    UiButton,
    UiCard,
    UiCardHeader,
    UiEmptyState,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
    UiStatCard,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let d = data();
    <ui-page-header
      [title]="d?.full_name ?? 'Student attendance'"
      [description]="
        d ? d.admission_no + (d.academic_year ? ' · ' + d.academic_year.name : '') : ''
      "
      [breadcrumbs]="[
        { label: 'Attendance', link: '/attendance' },
        { label: 'Register', link: '/attendance/register' },
        { label: 'Student' },
      ]"
    >
      @if (d && d.years.length > 1) {
        <label class="sr-only" for="stu-year">Academic year</label>
        <select
          uiSelect
          id="stu-year"
          class="w-36!"
          [ngModel]="d.academic_year?.id"
          (ngModelChange)="setYear($event)"
        >
          @for (y of d.years; track y.id) {
            <option [value]="y.id">{{ y.name }}</option>
          }
        </select>
      }
    </ui-page-header>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load attendance" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <section class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Attendance figures">
        <ui-stat-card
          label="Attendance"
          icon="user-check"
          [tone]="
            d?.percentage == null
              ? 'primary'
              : d!.percentage! >= 90
                ? 'success'
                : d!.percentage! >= 75
                  ? 'warning'
                  : 'danger'
          "
          [loading]="!d"
          [value]="d?.percentage != null ? d!.percentage + '%' : '—'"
          [hint]="d ? d.counts.total + ' days marked' : ''"
        />
        <ui-stat-card
          label="Present"
          icon="circle-check"
          tone="success"
          [loading]="!d"
          [value]="d ? d.counts.present : '—'"
          [hint]="d ? d.counts.late + ' late · ' + d.counts.half_day + ' half day' : ''"
        />
        <ui-stat-card
          label="Absent"
          icon="circle-alert"
          tone="danger"
          [loading]="!d"
          [value]="d ? d.counts.absent : '—'"
        />
        <ui-stat-card
          label="Leave & excused"
          icon="calendar"
          tone="info"
          [loading]="!d"
          [value]="d ? d.counts.leave + d.counts.excused : '—'"
          [hint]="d ? d.counts.leave + ' leave · ' + d.counts.excused + ' excused' : ''"
        />
      </section>

      <section class="mt-6 grid gap-4 lg:grid-cols-2">
        <ui-card>
          <ui-card-header title="By month" />
          @if (!d) {
            <ui-skeleton class="h-48 w-full" />
          } @else if (!d.months.length) {
            <ui-empty-state icon="calendar-check" title="No attendance marked this year yet" />
          } @else {
            <ul class="flex flex-col gap-3">
              @for (m of d.months; track m.month) {
                <li>
                  <div class="mb-1 flex justify-between gap-3 text-sm">
                    <span class="text-fg">{{ m.month + '-01' | date: 'MMMM y' }}</span>
                    <span class="text-fg-muted tabular-nums">
                      {{ m.counts.absent }} absent ·
                      <span class="font-medium text-fg">{{ m.percentage ?? '—' }}%</span>
                    </span>
                  </div>
                  <div
                    class="h-2 rounded-full bg-surface-2"
                    role="meter"
                    aria-valuemin="0"
                    aria-valuemax="100"
                    [attr.aria-valuenow]="m.percentage"
                    [attr.aria-label]="'Attendance ' + m.month"
                  >
                    <div
                      class="h-2 rounded-full"
                      [class]="bar(m.percentage)"
                      [style.width.%]="m.percentage ?? 0"
                    ></div>
                  </div>
                </li>
              }
            </ul>
          }
        </ui-card>

        <ui-card flush>
          <div class="p-5 pb-3">
            <ui-card-header title="Recent absences" subtitle="Days not simply present" />
          </div>
          @if (!d) {
            <div class="px-5 pb-5"><ui-skeleton class="h-48 w-full" /></div>
          } @else if (!d.recent.length) {
            <ui-empty-state icon="circle-check" title="Present every day so far" />
          } @else {
            <ul class="divide-y divide-border border-t border-border">
              @for (a of d.recent; track a.date) {
                <li class="flex items-center gap-3 px-5 py-2.5">
                  <span class="w-28 shrink-0 text-sm text-fg">{{
                    a.date | date: 'EEE, MMM d'
                  }}</span>
                  <ui-badge [tone]="meta[a.status].tone">{{ meta[a.status].label }}</ui-badge>
                  <span class="min-w-0 flex-1 truncate text-sm text-fg-muted">{{
                    a.remarks ?? ''
                  }}</span>
                </li>
              }
            </ul>
          }
        </ui-card>
      </section>
    }
  `,
})
export class StudentAttendancePage {
  readonly studentId = input.required<string>();
  /** `?year=` academic year id (default the latest enrolled). */
  readonly year = input<string>();

  private readonly api = inject(AttendanceApi);
  private readonly router = inject(Router);
  protected readonly meta = STATUS_META;
  protected readonly data = signal<StudentAttendance | null>(null);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  constructor() {
    effect(() => {
      this.studentId();
      this.year();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.data.set(null);
    try {
      const d = await firstValueFrom(this.api.student(this.studentId(), this.year()));
      if (mine === this.seq) this.data.set(d);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected bar(p: number | null): string {
    const t = pctTone(p);
    return t === 'success' ? 'bg-success' : t === 'warning' ? 'bg-warning' : 'bg-danger';
  }

  protected setYear(id: string): void {
    void this.router.navigate([], { queryParams: { year: id }, replaceUrl: true });
  }
}
