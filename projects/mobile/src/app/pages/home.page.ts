import { DatePipe } from '@angular/common';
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
  IonBadge,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonRefresher,
  IonRefresherContent,
  IonTitle,
  IonToolbar,
  type RefresherCustomEvent,
} from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { ChildSwitcher } from '../components/child-switcher';
import { EmptyState, ErrorState, LoadingState } from '../components/states';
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

/** The family's home: who the app is showing and where to go next. */
@Component({
  selector: 'm-home-page',
  imports: [
    ChildSwitcher,
    DatePipe,
    EmptyState,
    ErrorState,
    IonBadge,
    IonCard,
    IonCardHeader,
    IonCardSubtitle,
    IonCardTitle,
    IonContent,
    IonHeader,
    IonIcon,
    IonItem,
    IonLabel,
    IonList,
    IonRefresher,
    IonRefresherContent,
    IonTitle,
    IonToolbar,
    LoadingState,
    MoneyPipe,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>{{ school() }}</ion-title>
      </ion-toolbar>
      <ion-toolbar>
        <m-child-switcher />
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)">
        <ion-refresher-content />
      </ion-refresher>
      <h1 class="greeting ion-padding-horizontal">Hello, {{ firstName() }}</h1>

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
      } @else if (children.current(); as c) {
        <ion-card data-testid="child-card">
          <ion-card-header>
            <ion-card-subtitle>
              {{
                c.class_name
                  ? c.class_name + (c.section_name ? ' ' + c.section_name : '')
                  : 'Not in a class yet'
              }}
            </ion-card-subtitle>
            <ion-card-title>{{ c.full_name }}</ion-card-title>
          </ion-card-header>
        </ion-card>
        @let g = glance();
        <ion-list inset>
          <ion-item
            button
            detail
            routerLink="/tabs/home/attendance"
            data-testid="glance-attendance"
          >
            <ion-icon slot="start" name="calendar-outline" aria-hidden="true" />
            <ion-label>
              <h2>Attendance today</h2>
              @if (g.attendance; as a) {
                <p>
                  {{
                    a.year.percentage === null
                      ? 'Nothing marked this year yet'
                      : a.year.percentage + '% this year'
                  }}
                </p>
              }
            </ion-label>
            @if (g.attendance; as a) {
              @if (a.today; as t) {
                <ion-badge slot="end" [color]="att[t].tone">{{ att[t].label }}</ion-badge>
              } @else {
                <ion-badge slot="end" color="medium">Not marked yet</ion-badge>
              }
            }
          </ion-item>
          <ion-item button detail routerLink="/tabs/fees" data-testid="glance-fees">
            <ion-icon slot="start" name="wallet-outline" aria-hidden="true" />
            <ion-label>
              <h2>Fees</h2>
              @if (g.fees; as f) {
                @if (f.balance_minor > 0) {
                  <p>
                    {{ f.balance_minor | money }} to pay{{
                      f.next_due ? ' · next due ' + (f.next_due | date: 'd MMM') : ''
                    }}
                  </p>
                } @else {
                  <p>All paid</p>
                }
              }
            </ion-label>
            @if (g.fees?.overdue_minor) {
              <ion-badge slot="end" color="danger">Overdue</ion-badge>
            }
          </ion-item>
          <ion-item button detail routerLink="/tabs/home/homework" data-testid="glance-homework">
            <ion-icon slot="start" name="book-outline" aria-hidden="true" />
            <ion-label>
              <h2>Homework</h2>
              @if (g.homework; as hw) {
                <p>{{ todo(hw) ? todo(hw) + ' to do' : 'Nothing to do' }}</p>
              }
            </ion-label>
            @if (g.homework && todo(g.homework)) {
              <ion-badge slot="end" color="primary">{{ todo(g.homework) }}</ion-badge>
            }
          </ion-item>
          <ion-item button detail routerLink="/tabs/home/timetable">
            <ion-icon slot="start" name="time-outline" aria-hidden="true" />
            <ion-label>Timetable</ion-label>
          </ion-item>
          <ion-item button detail routerLink="/tabs/home/results">
            <ion-icon slot="start" name="ribbon-outline" aria-hidden="true" />
            <ion-label>Results</ion-label>
          </ion-item>
          <ion-item button detail routerLink="/tabs/home/materials">
            <ion-icon slot="start" name="reader-outline" aria-hidden="true" />
            <ion-label>Study materials</ion-label>
          </ion-item>
          <ion-item button detail routerLink="/tabs/notices" data-testid="glance-notice">
            <ion-icon slot="start" name="megaphone-outline" aria-hidden="true" />
            <ion-label>
              <h2>Notices from school</h2>
              @if (g.notice; as n) {
                <p>{{ n.title }}</p>
              }
            </ion-label>
            @if (g.notice && !g.notice.read_at) {
              <ion-badge slot="end">New</ion-badge>
            }
          </ion-item>
        </ion-list>
      }
    </ion-content>
  `,
  styles: `
    .greeting {
      font-size: 22px;
      font-weight: 700;
      margin: 16px 0 4px;
    }
  `,
})
export class HomePage {
  protected readonly children = inject(Children);
  private readonly session = inject(Session);
  protected readonly school = computed(() => this.session.me()?.tenant?.name ?? 'School');
  protected readonly firstName = computed(() => this.session.me()?.full_name.split(' ')[0] ?? '');
  private readonly api = inject(FamilyApi);
  protected readonly att = ATTENDANCE;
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

  protected todo(hw: MyHomeworkSummary[]): number {
    return hw.filter((h) => h.status === 'pending' || h.status === 'returned').length;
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
    await e.target.complete();
  }
}
