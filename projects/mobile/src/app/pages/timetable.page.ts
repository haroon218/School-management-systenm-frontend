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
  IonLabel,
  IonSegment,
  IonSegmentButton,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { ChildSwitcher } from '../components/child-switcher';
import { EmptyState, ErrorState, LoadingState } from '../components/states';
import { Children } from '../core/children';
import { problemText } from '../core/problem';
import { FamilyApi } from '../data/family.api';
import type { MyTimetable, Slot, SubLesson } from '../data/family.models';
import { ymd } from '../data/labels';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** The child's class timetable, one school day at a time, with lessons another teacher covers. */
@Component({
  selector: 'm-timetable-page',
  imports: [
    ChildSwitcher,
    EmptyState,
    ErrorState,
    IonBackButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonLabel,
    IonSegment,
    IonSegmentButton,
    IonTitle,
    IonToolbar,
    LoadingState,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button defaultHref="/tabs/home" text="" />
        </ion-buttons>
        <ion-title>Timetable</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <m-child-switcher />
      @if (error(); as err) {
        <m-error title="Couldn't load the timetable" [message]="err" (retry)="load()" />
      } @else if (data(); as t) {
        @if (!t.section) {
          <m-empty
            icon="calendar-outline"
            title="Not in a class yet"
            message="The timetable shows once the school places your child in a section."
          />
        } @else if (!days().length) {
          <m-empty
            icon="calendar-outline"
            title="No timetable yet"
            message="The school hasn't published this class's timetable."
          />
        } @else {
          <ion-segment
            scrollable
            [value]="day()"
            (ionChange)="day.set(+$any($event).detail.value)"
            aria-label="Day"
          >
            @for (d of days(); track d) {
              <ion-segment-button [value]="d" [class.is-today]="d === todayWd">
                <ion-label>{{ dayName(d) }}</ion-label>
              </ion-segment-button>
            }
          </ion-segment>
          <ol class="line">
            @for (s of lessons(); track s.id; let i = $index) {
              @let cover = coverOf(s);
              @let now = isNow(s);
              <li class="m-rise" [style.--i]="i" [class.now]="now">
                <div class="time tabular">
                  <strong>{{ s.start_time }}</strong>
                  <span>{{ s.end_time }}</span>
                </div>
                <div class="rail"><span class="dot"></span></div>
                <div
                  class="m-card lesson"
                  [attr.data-testid]="'lesson-' + s.period_name"
                  [style.--c]="s.subject_color ?? 'var(--fg-subtle)'"
                >
                  <div class="top">
                    <strong>{{ s.subject_name || 'Free period' }}</strong>
                    @if (now) {
                      <span class="m-pill tone-primary">Now</span>
                    } @else if (cover) {
                      <span class="m-pill tone-warning">Cover</span>
                    }
                  </div>
                  <span class="muted">
                    {{ cover ? cover.substitute_employee_name : s.employee_name
                    }}{{ s.room_name ? ' · ' + s.room_name : '' }}
                  </span>
                  <span class="sr">{{ s.start_time }}–{{ s.end_time }}</span>
                  @if (cover) {
                    <span class="cover">Covering for {{ cover.original_employee_name }}</span>
                  }
                </div>
              </li>
            }
          </ol>
        }
      } @else {
        <m-loading />
      }
    </ion-content>
  `,
  styleUrl: './timetable.page.css',
})
export class TimetablePage {
  private readonly children = inject(Children);
  private readonly api = inject(FamilyApi);
  protected readonly data = signal<MyTimetable | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly todayWd = new Date().getDay();
  private readonly today = ymd(new Date());
  protected readonly day = signal(this.todayWd);
  /** Weekdays that have lessons. */
  protected readonly days = computed(() =>
    [...new Set((this.data()?.slots ?? []).map((s) => s.weekday))].sort((a, b) => a - b),
  );
  protected readonly lessons = computed(() =>
    (this.data()?.slots ?? []).filter((s) => s.weekday === this.day()),
  );

  constructor() {
    void this.children.load();
    effect(() => {
      if (this.children.current()) void this.load();
    });
  }

  protected dayName(d: number): string {
    return DAYS[d];
  }

  /** The cover on that lesson this week, shown only for today's lessons. */
  /** The lesson running right now (only on today's tab). */
  protected isNow(s: Slot): boolean {
    if (this.day() !== this.todayWd) return false;
    const d = new Date();
    const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    return s.start_time <= hm && hm < s.end_time;
  }

  protected coverOf(s: Slot): SubLesson | undefined {
    return this.data()?.substitutions.find((x) => x.slot.id === s.id && x.date === this.today);
  }

  async load(): Promise<void> {
    const child = this.children.current();
    if (!child) return;
    this.error.set(null);
    this.data.set(null);
    try {
      const t = await firstValueFrom(this.api.timetable(child.student_id));
      if (this.children.current()?.student_id !== child.student_id) return;
      this.data.set(t);
      const days = this.days();
      // Today if it's a school day, else the next one (or the first of the week).
      if (days.length && !days.includes(this.day()))
        this.day.set(days.find((d) => d > this.todayWd) ?? days[0]);
    } catch (e) {
      this.error.set(problemText(e));
    }
  }
}
