import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import {
  IonBackButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { ChildSwitcher } from '../components/child-switcher';
import { ErrorState, LoadingState } from '../components/states';
import { Ring } from '../components/ui';
import { Children } from '../core/children';
import { problemText } from '../core/problem';
import { FamilyApi } from '../data/family.api';
import type { AttendanceStatus, MyAttendance } from '../data/family.models';
import { ATTENDANCE, monthLabel, shiftMonth, todayISO } from '../data/labels';

/** A child's attendance one month at a time, with the year's figure. */
@Component({
  selector: 'm-attendance-page',
  imports: [
    ChildSwitcher,
    DatePipe,
    DecimalPipe,
    ErrorState,
    IonBackButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonTitle,
    IonToolbar,
    LoadingState,
    Ring,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button defaultHref="/tabs/home" text="" />
        </ion-buttons>
        <ion-title>Attendance</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <m-child-switcher />
      <div class="months">
        <button type="button" class="nav" aria-label="Previous month" (click)="go(-1)">
          <ion-icon name="chevron-back" aria-hidden="true" />
        </button>
        <h2 data-testid="att-month">{{ label() }}</h2>
        <button
          type="button"
          class="nav"
          aria-label="Next month"
          [disabled]="month() >= thisMonth"
          (click)="go(1)"
        >
          <ion-icon name="chevron-forward" aria-hidden="true" />
        </button>
      </div>
      @if (error(); as err) {
        <m-error title="Couldn't load attendance" [message]="err" (retry)="load()" />
      } @else if (data(); as a) {
        <section class="m-card summary m-rise">
          <m-ring
            [value]="a.percentage ?? 0"
            [size]="96"
            [stroke]="10"
            [class]="tone(a.percentage)"
          >
            <span class="pct" data-testid="att-pct">{{
              a.percentage === null ? '—' : (a.percentage | number: '1.0-1') + '%'
            }}</span>
          </m-ring>
          <div class="facts">
            <div>
              <strong class="tabular">{{ a.counts.present }}</strong><span>Present</span>
            </div>
            <div>
              <strong class="tabular" data-testid="att-absent">{{ a.counts.absent }}</strong><span
                >Absent</span
              >
            </div>
            <div>
              <strong class="tabular">{{ a.counts.late + a.counts.half_day }}</strong><span
                >Late</span
              >
            </div>
            <div>
              <strong class="tabular">{{
                a.year.percentage === null ? '—' : (a.year.percentage | number: '1.0-0') + '%'
              }}</strong>
              <span>{{ a.year.academic_year?.name ?? 'This year' }}</span>
            </div>
          </div>
        </section>

        <section class="m-card cal m-rise" style="--i: 1" aria-label="Calendar">
          <div class="wk">
            @for (w of weekdays; track $index) {
              <span>{{ w }}</span>
            }
          </div>
          <div class="grid">
            @for (c of cells(); track $index) {
              @if (c) {
                <span
                  class="day"
                  [class]="c.status ? 'day is-' + labels[c.status].tone : 'day'"
                  [class.today]="c.date === today"
                  [class.future]="c.date > today"
                  [attr.data-testid]="c.status ? 'att-' + c.date : null"
                  [attr.title]="c.status ? labels[c.status].label : null"
                  >{{ c.n }}</span
                >
              } @else {
                <span></span>
              }
            }
          </div>
          <div class="key">
            <span class="is-success">Present</span>
            <span class="is-danger">Absent</span>
            <span class="is-warning">Late</span>
            <span class="is-medium">Leave</span>
          </div>
        </section>

        @if (notes().length) {
          <div class="m-section"><h3>Days to note</h3></div>
          <div class="notes">
            @for (d of notes(); track d.date) {
              <div class="m-card note">
                <span class="m-chip sm" [class]="'tone-' + labels[d.status].tone">
                  <ion-icon name="calendar-outline" aria-hidden="true" />
                </span>
                <span class="main">
                  <strong>{{ d.date | date: 'EEEE d MMM' }}</strong>
                  @if (d.remarks) {
                    <span class="muted">{{ d.remarks }}</span>
                  }
                </span>
                <span class="m-pill" [class]="'tone-' + labels[d.status].tone">{{
                  labels[d.status].label
                }}</span>
              </div>
            }
          </div>
        } @else if (!a.days.length) {
          <p class="none muted">No attendance marked this month.</p>
        }
        <div class="pad"></div>
      } @else {
        <m-loading />
      }
    </ion-content>
  `,
  styleUrl: './attendance.page.css',
})
export class AttendancePage {
  private readonly children = inject(Children);
  private readonly api = inject(FamilyApi);
  protected readonly thisMonth = todayISO().slice(0, 7);
  protected readonly month = signal(this.thisMonth);
  protected readonly data = signal<MyAttendance | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly labels = ATTENDANCE;
  protected readonly label = computed(() => monthLabel(this.month()));
  protected readonly today = todayISO();
  protected readonly weekdays = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  /** The month as calendar cells, Monday first; blanks before the 1st. */
  protected readonly cells = computed(() => calendarCells(this.month(), this.data()?.days ?? []));
  /** Days that weren't a plain "present", latest first. */
  protected readonly notes = computed(() =>
    [...(this.data()?.days ?? [])].filter((d) => d.status !== 'present').reverse(),
  );

  protected tone(p: number | null): string {
    if (p === null) return 'tone-medium';
    return p >= 90 ? 'tone-success' : p >= 75 ? 'tone-warning' : 'tone-danger';
  }

  constructor() {
    void this.children.load();
    effect(() => {
      if (this.children.current() && this.month()) void this.load();
    });
  }

  protected go(by: number): void {
    this.month.update((m) => shiftMonth(m, by));
  }

  async load(): Promise<void> {
    const child = this.children.current();
    if (!child) return;
    const month = this.month();
    this.error.set(null);
    this.data.set(null);
    try {
      const a = await firstValueFrom(this.api.attendance(child.student_id, month));
      if (this.children.current()?.student_id === child.student_id && this.month() === month)
        this.data.set(a);
    } catch (e) {
      this.error.set(problemText(e));
    }
  }
}

export interface CalendarCell {
  n: number;
  date: string;
  status: AttendanceStatus | null;
}

/** Cells for a "YYYY-MM" month, Monday first, with `null` padding before the 1st. */
export function calendarCells(
  month: string,
  days: { date: string; status: AttendanceStatus }[],
): (CalendarCell | null)[] {
  const [y, m] = month.split('-').map(Number);
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const count = new Date(y, m, 0).getDate();
  const byDate = new Map(days.map((d) => [d.date, d.status]));
  const cells: (CalendarCell | null)[] = Array.from({ length: lead }, () => null);
  for (let n = 1; n <= count; n++) {
    const date = `${month}-${String(n).padStart(2, '0')}`;
    cells.push({ n, date, status: byDate.get(date) ?? null });
  }
  return cells;
}
