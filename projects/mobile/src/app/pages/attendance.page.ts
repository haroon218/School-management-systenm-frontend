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
  IonBadge,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonNote,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { ChildSwitcher } from '../components/child-switcher';
import { ErrorState, LoadingState } from '../components/states';
import { Children } from '../core/children';
import { problemText } from '../core/problem';
import { FamilyApi } from '../data/family.api';
import type { MyAttendance } from '../data/family.models';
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
    IonBadge,
    IonButton,
    IonButtons,
    IonCard,
    IonCardContent,
    IonContent,
    IonHeader,
    IonIcon,
    IonItem,
    IonLabel,
    IonList,
    IonNote,
    IonTitle,
    IonToolbar,
    LoadingState,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button defaultHref="/tabs/home" />
        </ion-buttons>
        <ion-title>Attendance</ion-title>
      </ion-toolbar>
      <ion-toolbar>
        <m-child-switcher />
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="months">
        <ion-button fill="clear" aria-label="Previous month" (click)="go(-1)">
          <ion-icon slot="icon-only" name="chevron-back" aria-hidden="true" />
        </ion-button>
        <h2 data-testid="att-month">{{ label() }}</h2>
        <ion-button
          fill="clear"
          aria-label="Next month"
          [disabled]="month() >= thisMonth"
          (click)="go(1)"
        >
          <ion-icon slot="icon-only" name="chevron-forward" aria-hidden="true" />
        </ion-button>
      </div>
      @if (error(); as err) {
        <m-error title="Couldn't load attendance" [message]="err" (retry)="load()" />
      } @else if (data(); as a) {
        <ion-card>
          <ion-card-content class="summary">
            <div>
              <p class="big" data-testid="att-pct">
                {{ a.percentage === null ? '—' : (a.percentage | number: '1.0-1') + '%' }}
              </p>
              <p class="caption">this month</p>
            </div>
            <div>
              <p class="big">
                {{ a.year.percentage === null ? '—' : (a.year.percentage | number: '1.0-1') + '%' }}
              </p>
              <p class="caption">{{ a.year.academic_year?.name ?? 'this year' }}</p>
            </div>
            <div>
              <p class="big" data-testid="att-absent">{{ a.counts.absent }}</p>
              <p class="caption">{{ a.counts.absent === 1 ? 'day' : 'days' }} absent</p>
            </div>
          </ion-card-content>
        </ion-card>
        <ion-list>
          @for (d of days(); track d.date) {
            <ion-item [attr.data-testid]="'att-' + d.date">
              <ion-label>
                <h2>{{ d.date | date: 'EEE d MMM' }}</h2>
                @if (d.remarks) {
                  <p>{{ d.remarks }}</p>
                }
              </ion-label>
              <ion-badge slot="end" [color]="labels[d.status].tone">{{
                labels[d.status].label
              }}</ion-badge>
            </ion-item>
          } @empty {
            <ion-item lines="none"><ion-note>No attendance marked this month.</ion-note></ion-item>
          }
        </ion-list>
      } @else {
        <m-loading />
      }
    </ion-content>
  `,
  styles: `
    .months {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 4px 8px 0;
    }
    .months h2 {
      font-size: 17px;
      font-weight: 600;
      margin: 0;
    }
    .summary {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      text-align: center;
    }
    .big {
      font-size: 22px;
      font-weight: 700;
      color: var(--ion-text-color);
      margin: 0;
    }
    .caption {
      color: var(--ion-color-medium);
      margin: 0;
      font-size: 13px;
    }
  `,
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
  /** Latest day first. */
  protected readonly days = computed(() => [...(this.data()?.days ?? [])].reverse());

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
