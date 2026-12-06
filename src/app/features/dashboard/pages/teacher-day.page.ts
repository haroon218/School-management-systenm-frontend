import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import {
  UiBadge,
  UiButton,
  UiCard,
  UiCardHeader,
  UiEmptyState,
  UiIcon,
  UiPageHeader,
  UiSkeleton,
  UiStatCard,
} from '../../../shared/ui';
import {
  clockOf,
  lessonStates,
  teaching,
  type TeacherLesson,
} from '../data-access/teacher-day.models';
import { TeacherDayStore } from '../data-access/teacher-day.store';

/** `/today` — a teacher's home: today's lessons, registers to take, marks to enter, homework to mark. */
@Component({
  selector: 'app-teacher-day-page',
  imports: [
    DatePipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiCardHeader,
    UiEmptyState,
    UiIcon,
    UiPageHeader,
    UiSkeleton,
    UiStatCard,
  ],
  providers: [TeacherDayStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './teacher-day.page.html',
})
export class TeacherDayPage {
  protected readonly store = inject(TeacherDayStore);
  private readonly auth = inject(AuthService);
  /** The clock, ticking each minute so "Now" moves along the timeline. */
  private readonly now = signal(clockOf(new Date()));

  constructor() {
    const id = setInterval(() => this.now.set(clockOf(new Date())), 60_000);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
  }

  protected readonly firstName = computed(
    () => (this.store.data()?.employee?.full_name ?? this.auth.me()?.full_name ?? '').split(' ')[0],
  );
  protected readonly greeting = computed(() => {
    const h = Number(this.now().slice(0, 2));
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  });
  protected readonly states = computed(() =>
    lessonStates(this.store.data()?.lessons ?? [], this.now()),
  );
  protected readonly teachingCount = computed(
    () => teaching(this.store.data()?.lessons ?? []).length,
  );
  /** The lesson now or next, among those the teacher teaches. */
  protected readonly upNext = computed(() => {
    const d = this.store.data();
    if (!d) return null;
    const i = this.states().findIndex(
      (s, n) => (s === 'now' || s === 'next' || s === 'later') && !d.lessons[n].covered_by,
    );
    return i < 0 ? null : { lesson: d.lessons[i], now: this.states()[i] === 'now' };
  });
  protected readonly registersOpen = computed(
    () => (this.store.data()?.registers ?? []).filter((r) => !r.taken).length,
  );

  protected summary(): string {
    const d = this.store.data();
    if (!d) return 'Loading your day…';
    if (!d.employee) return 'Your teaching day';
    const date = new Date(d.as_of + 'T00:00:00').toLocaleDateString(undefined, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
    if (!d.pending) return `${date} · You're all caught up`;
    return `${date} · ${d.pending} ${d.pending === 1 ? 'thing needs' : 'things need'} you`;
  }

  protected upNextHint(): string {
    const u = this.upNext();
    if (!this.store.data()?.school_open) return 'No school today';
    if (!u) return this.teachingCount() ? 'Your last lesson is over' : 'No lessons today';
    const l = u.lesson;
    return `${u.now ? 'Now' : 'Next'}: ${l.class_name} ${l.section_name} at ${l.start_time}`;
  }

  protected registerLink(sectionId: string, periodId?: string) {
    const date = this.store.data()?.as_of;
    return periodId ? { section: sectionId, date, period: periodId } : { section: sectionId, date };
  }

  protected progress(entered: number, students: number): number {
    return students ? Math.round((entered / students) * 100) : 0;
  }

  protected dotStyle(l: TeacherLesson): string {
    return l.subject_color ? `background:${l.subject_color}` : '';
  }
}
