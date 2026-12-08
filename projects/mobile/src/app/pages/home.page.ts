import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonContent,
  IonIcon,
  IonRefresher,
  IonRefresherContent,
  type RefresherCustomEvent,
} from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { ChildSwitcher } from '../components/child-switcher';
import { EmptyState, ErrorState, LoadingState } from '../components/states';
import { Avatar, Ring } from '../components/ui';
import { Children } from '../core/children';
import { MoneyPipe } from '../core/money';
import { Session } from '../core/session';
import { FamilyApi } from '../data/family.api';
import type { MyAttendance, MyFees, MyHomeworkSummary, Notice } from '../data/family.models';
import { ATTENDANCE } from '../data/labels';

interface Glance {
  attendance: MyAttendance | null;
  fees: MyFees | null;
  notice: Notice | null;
  homework: MyHomeworkSummary[] | null;
}

/** Shortcuts under "Explore". */
const SHORTCUTS = [
  { label: 'Timetable', icon: 'time-outline', tone: 'tone-info', link: '/tabs/home/timetable' },
  {
    label: 'Exams',
    icon: 'calendar-number-outline',
    tone: 'tone-info',
    link: '/tabs/home/exams',
  },
  { label: 'Results', icon: 'ribbon-outline', tone: 'tone-warning', link: '/tabs/home/results' },
  { label: 'Materials', icon: 'reader-outline', tone: 'tone-teal', link: '/tabs/home/materials' },
  { label: 'Transport', icon: 'bus-outline', tone: 'tone-primary', link: '/tabs/home/transport' },
  { label: 'Library', icon: 'library-outline', tone: 'tone-pink', link: '/tabs/home/library' },
  { label: 'Events', icon: 'sparkles-outline', tone: 'tone-warning', link: '/tabs/home/events' },
  { label: 'Health', icon: 'medkit-outline', tone: 'tone-danger', link: '/tabs/home/health' },
  {
    label: 'Behaviour',
    icon: 'trophy-outline',
    tone: 'tone-success',
    link: '/tabs/home/behaviour',
  },
];

/** The family's home: who the app is showing, how today looks and where to go next. */
@Component({
  selector: 'm-home-page',
  imports: [
    Avatar,
    ChildSwitcher,
    DatePipe,
    DecimalPipe,
    EmptyState,
    ErrorState,
    IonContent,
    IonIcon,
    IonRefresher,
    IonRefresherContent,
    LoadingState,
    MoneyPipe,
    Ring,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-content [fullscreen]="true">
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)">
        <ion-refresher-content />
      </ion-refresher>

      <header class="m-hero top">
        <div class="bar">
          <span class="school"
            ><ion-icon name="school-outline" aria-hidden="true" />{{ school() }}</span
          >
          <a
            class="bell"
            routerLink="/tabs/more/notifications"
            [attr.aria-label]="
              unread() ? 'Notifications, ' + unread() + ' unread' : 'Notifications'
            "
          >
            <ion-icon name="notifications-outline" aria-hidden="true" />
            @if (unread()) {
              <span class="dot">{{ unread() }}</span>
            }
          </a>
        </div>
        <p class="m-kicker">{{ greeting }}</p>
        <h1>Hello, {{ firstName() }}</h1>
        <m-child-switcher [onHero]="true" />

        @if (children.current(); as c) {
          <div class="child m-rise" data-testid="child-card">
            <m-avatar [name]="c.full_name" [size]="52" />
            <div class="who">
              <strong>{{ c.full_name }}</strong>
              <span>
                {{
                  c.class_name
                    ? c.class_name + (c.section_name ? ' ' + c.section_name : '')
                    : 'Not in a class yet'
                }}
              </span>
            </div>
            @if (glance().attendance; as a) {
              <span class="today" [class]="'today is-' + (a.today ? att[a.today].tone : 'medium')">
                {{ a.today ? att[a.today].label : 'Not marked' }}
              </span>
            }
          </div>
        }
      </header>

      @if (children.error(); as err) {
        <m-error
          title="Couldn't load your children"
          [message]="err"
          (retry)="children.load(true)"
        />
      } @else if (children.list() === null) {
        <m-loading />
      } @else if (!children.list()!.length) {
        <m-empty
          icon="person-circle-outline"
          title="No children linked"
          message="Ask the school office to link your account to your child."
        />
      } @else if (children.current()) {
        @let g = glance();
        <section class="glance">
          <a
            class="m-card att m-rise"
            routerLink="/tabs/home/attendance"
            data-testid="glance-attendance"
            style="--i: 1"
          >
            <m-ring
              [value]="g.attendance?.year?.percentage ?? 0"
              [size]="76"
              [stroke]="9"
              [class]="pctTone(g.attendance?.year?.percentage)"
            >
              <span class="pct">{{
                g.attendance?.year?.percentage == null
                  ? '—'
                  : (g.attendance!.year.percentage! | number: '1.0-0') + '%'
              }}</span>
            </m-ring>
            <div class="att-text">
              <p class="m-kicker">Attendance</p>
              <h2>
                @if (g.attendance; as a) {
                  {{ a.year.percentage === null ? 'Nothing marked yet' : 'Present this year' }}
                } @else {
                  &nbsp;
                }
              </h2>
              @if (g.attendance; as a) {
                <p class="muted">
                  {{ a.counts.present }} present · {{ a.counts.absent }} absent this month
                </p>
              }
            </div>
            <ion-icon class="go" name="chevron-forward" aria-hidden="true" />
          </a>

          <div class="pair">
            <a
              class="m-card tile m-rise"
              routerLink="/tabs/fees"
              data-testid="glance-fees"
              style="--i: 2"
            >
              <span
                class="m-chip sm"
                [class]="g.fees?.overdue_minor ? 'm-chip sm tone-danger' : 'm-chip sm tone-success'"
              >
                <ion-icon name="wallet-outline" aria-hidden="true" />
              </span>
              <p class="m-kicker">Fees</p>
              @if (g.fees; as f) {
                @if (f.balance_minor > 0) {
                  <strong class="val">{{ f.balance_minor | money }}</strong>
                  <span class="sub"
                    >to pay{{ f.next_due ? ' · due ' + (f.next_due | date: 'd MMM') : '' }}</span
                  >
                } @else {
                  <strong class="val">All paid</strong>
                  <span class="sub">Nothing due</span>
                }
                @if (f.overdue_minor) {
                  <span class="m-pill tone-danger flag">Overdue</span>
                }
              } @else {
                <strong class="val">&nbsp;</strong>
              }
            </a>
            <a
              class="m-card tile m-rise"
              routerLink="/tabs/home/homework"
              data-testid="glance-homework"
              style="--i: 3"
            >
              <span class="m-chip sm tone-primary"
                ><ion-icon name="book-outline" aria-hidden="true"
              /></span>
              <p class="m-kicker">Homework</p>
              @if (g.homework; as hw) {
                @if (todo(hw); as n) {
                  <strong class="val">{{ n }}<small> to do</small></strong>
                  @if (nextDue(hw); as d) {
                    <span class="sub"
                      >{{ d.subject_name }} · due {{ d.due_at | date: 'EEE d MMM' }}</span
                    >
                  }
                } @else {
                  <strong class="val">All done</strong>
                  <span class="sub">Nothing to do</span>
                }
              } @else {
                <strong class="val">&nbsp;</strong>
              }
            </a>
          </div>
        </section>

        <div class="m-section"><h3>Explore</h3></div>
        <nav class="shortcuts" aria-label="Explore">
          @for (s of shortcuts; track s.link; let i = $index) {
            <a class="sc m-rise" [routerLink]="s.link" [style.--i]="i + 4">
              <span class="m-chip" [class]="'m-chip ' + s.tone"
                ><ion-icon [name]="s.icon" aria-hidden="true"
              /></span>
              <span>{{ s.label }}</span>
            </a>
          }
        </nav>

        <div class="m-section">
          <h3>From school</h3>
          <a routerLink="/tabs/notices">See all</a>
        </div>
        <a
          class="m-card notice m-rise"
          routerLink="/tabs/notices"
          data-testid="glance-notice"
          style="--i: 8"
        >
          <span class="m-chip tone-warning"
            ><ion-icon name="megaphone-outline" aria-hidden="true"
          /></span>
          <div class="n-text">
            @if (g.notice; as n) {
              <strong>{{ n.title }}</strong>
              <span class="muted"
                >{{ n.created_by_name }} · {{ n.published_at | date: 'd MMM' }}</span
              >
            } @else {
              <strong>Notices from school</strong>
              <span class="muted">Nothing new right now</span>
            }
          </div>
          @if (g.notice && !g.notice.read_at) {
            <span class="m-pill tone-primary">New</span>
          }
        </a>
        <div class="end"></div>
      }
    </ion-content>
  `,
  styleUrl: './home.page.css',
})
export class HomePage {
  protected readonly children = inject(Children);
  private readonly session = inject(Session);
  private readonly api = inject(FamilyApi);
  protected readonly school = computed(() => this.session.me()?.tenant?.name ?? 'School');
  protected readonly firstName = computed(() => this.session.me()?.full_name.split(' ')[0] ?? '');
  protected readonly att = ATTENDANCE;
  protected readonly shortcuts = SHORTCUTS;
  protected readonly unread = signal(0);
  protected readonly greeting = greetingFor(new Date().getHours());
  /** Today's mark, dues and the latest notice; each part shows when it arrives (a failed part stays blank). */
  protected readonly glance = signal<Glance>({
    attendance: null,
    fees: null,
    notice: null,
    homework: null,
  });

  constructor() {
    void this.children.load();
    effect(() => {
      const c = this.children.current();
      if (c) void this.loadGlance(c.student_id);
    });
  }

  /** Ionic keeps the tab alive; refresh the unread count each time it shows. */
  ionViewWillEnter(): void {
    firstValueFrom(this.api.unread()).then(
      (u) => this.unread.set(u.notifications),
      () => this.unread.set(0),
    );
  }

  protected todo(hw: MyHomeworkSummary[]): number {
    return hw.filter((h) => h.status === 'pending' || h.status === 'returned').length;
  }

  /** The pending piece due soonest. */
  protected nextDue(hw: MyHomeworkSummary[]): MyHomeworkSummary | undefined {
    return hw
      .filter((h) => h.status === 'pending' || h.status === 'returned')
      .sort((a, b) => a.due_at.localeCompare(b.due_at))[0];
  }

  protected pctTone(p: number | null | undefined): string {
    if (p == null) return 'tone-medium';
    return p >= 90 ? 'tone-success' : p >= 75 ? 'tone-warning' : 'tone-danger';
  }

  private async loadGlance(studentId: string): Promise<void> {
    this.glance.set({ attendance: null, fees: null, notice: null, homework: null });
    const part = async <K extends keyof Glance>(key: K, p: Promise<Glance[K]>) => {
      try {
        const v = await p;
        if (this.children.current()?.student_id === studentId)
          this.glance.update((g) => ({ ...g, [key]: v }));
      } catch {
        /* the section stays without detail; its page shows the error */
      }
    };
    await Promise.all([
      part('attendance', firstValueFrom(this.api.attendance(studentId))),
      part('fees', firstValueFrom(this.api.fees(studentId))),
      part(
        'notice',
        firstValueFrom(this.api.notices()).then((n) => n[0] ?? null),
      ),
      part('homework', firstValueFrom(this.api.homework(studentId))),
    ]);
  }

  protected async refresh(e: RefresherCustomEvent): Promise<void> {
    await this.children.load(true);
    const c = this.children.current();
    if (c) await this.loadGlance(c.student_id);
    this.ionViewWillEnter();
    await e.target.complete();
  }
}

export function greetingFor(hour: number): string {
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}
