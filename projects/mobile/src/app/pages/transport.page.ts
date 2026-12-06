import { DatePipe } from '@angular/common';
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
import { EmptyState, ErrorState, LoadingState } from '../components/states';
import { Avatar } from '../components/ui';
import { Children } from '../core/children';
import { MoneyPipe } from '../core/money';
import { problemText } from '../core/problem';
import { FamilyApi } from '../data/family.api';
import type { Boarding, MyTransport } from '../data/family.models';

/** One school day's boarding: the morning pickup and the afternoon drop. */
export interface BoardingDay {
  date: string;
  pickup: string | null;
  drop: string | null;
}

/** Boarding marks grouped by day, newest first. */
export function boardingDays(marks: Boarding[]): BoardingDay[] {
  const byDate = new Map<string, BoardingDay>();
  for (const m of marks) {
    const d = byDate.get(m.date) ?? { date: m.date, pickup: null, drop: null };
    if (m.direction === 'pickup') d.pickup = m.status;
    else d.drop = m.status;
    byDate.set(m.date, d);
  }
  return [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date));
}

const DIRECTION: Record<string, string> = {
  both: 'Pickup and drop',
  pickup: 'Morning pickup only',
  drop: 'Afternoon drop only',
};

/** A child's school bus: route, stop, times, crew and recent boarding. */
@Component({
  selector: 'm-transport-page',
  imports: [
    Avatar,
    ChildSwitcher,
    DatePipe,
    EmptyState,
    ErrorState,
    IonBackButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonTitle,
    IonToolbar,
    LoadingState,
    MoneyPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button defaultHref="/tabs/home" text="" />
        </ion-buttons>
        <ion-title>Transport</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <m-child-switcher />
      @if (error(); as err) {
        <m-error title="Couldn't load transport" [message]="err" (retry)="load()" />
      } @else if (data(); as t) {
        @if (!t.rides.length) {
          <m-empty
            icon="bus-outline"
            title="No school transport"
            message="Your child doesn't ride a school bus. Ask the office to arrange one."
          />
        } @else {
          @for (r of t.rides; track r.route_name + r.from_date) {
            <section class="m-hero m-card ride m-rise" data-testid="ride">
              <div class="top">
                <span class="bus"><ion-icon name="bus-outline" aria-hidden="true" /></span>
                <span class="reg">{{ r.vehicle_reg }} · {{ r.vehicle_type }}</span>
              </div>
              <p class="m-kicker">{{ direction(r.direction) }}</p>
              <h2>{{ r.route_name }}</h2>
              <p class="stop">
                <ion-icon name="location-outline" aria-hidden="true" />
                <span>
                  {{ r.stop_name }}
                  @if (r.landmark) {
                    <small>{{ r.landmark }}</small>
                  }
                </span>
              </p>
              <div class="times">
                @if (r.pickup_time) {
                  <div>
                    <ion-icon name="sunny-outline" aria-hidden="true" />
                    <strong class="tabular">{{ r.pickup_time }}</strong>
                    <span>Pickup</span>
                  </div>
                }
                @if (r.drop_time) {
                  <div>
                    <ion-icon name="moon-outline" aria-hidden="true" />
                    <strong class="tabular">{{ r.drop_time }}</strong>
                    <span>Drop</span>
                  </div>
                }
              </div>
            </section>

            <div class="m-section"><h3>Crew</h3></div>
            <div class="m-stack">
              @for (c of crew(r); track c.role) {
                <div class="m-card m-row">
                  <m-avatar [name]="c.name" [size]="44" />
                  <span class="m-main">
                    <strong>{{ c.name }}</strong>
                    <span class="m-sub">{{ c.role }}</span>
                  </span>
                  @if (c.phone) {
                    <a class="call" [href]="'tel:' + c.phone" [attr.aria-label]="'Call ' + c.name">
                      <ion-icon name="call-outline" aria-hidden="true" />
                    </a>
                  }
                </div>
              }
            </div>
            <p class="fee">
              {{ r.fee_minor | money }} a month, added to the fee invoice · since
              {{ r.from_date | date: 'd MMM y' }}
            </p>
          }

          <div class="m-section">
            <h3>Boarding</h3>
            <span class="muted small">Last two weeks</span>
          </div>
          @if (days().length) {
            <div class="m-card m-lines board">
              @for (d of days(); track d.date) {
                <div class="m-line" [attr.data-testid]="'board-' + d.date">
                  <span>{{ d.date | date: 'EEE d MMM' }}</span>
                  <span class="marks">
                    <span class="m-pill" [class]="tone(d.pickup)">AM {{ word(d.pickup) }}</span>
                    <span class="m-pill" [class]="tone(d.drop)">PM {{ word(d.drop) }}</span>
                  </span>
                </div>
              }
            </div>
          } @else {
            <p class="none muted">No boarding marked yet.</p>
          }
          <div class="m-pad"></div>
        }
      } @else {
        <m-loading />
      }
    </ion-content>
  `,
  styleUrl: './transport.page.css',
})
export class TransportPage {
  private readonly children = inject(Children);
  private readonly api = inject(FamilyApi);
  protected readonly data = signal<MyTransport | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly days = computed(() => boardingDays(this.data()?.boarding ?? []));

  constructor() {
    void this.children.load();
    effect(() => {
      if (this.children.current()) void this.load();
    });
  }

  protected direction(d: string): string {
    return DIRECTION[d] ?? d;
  }

  protected crew(r: MyTransport['rides'][number]) {
    return [
      { role: 'Driver', name: r.driver_name, phone: r.driver_phone },
      { role: 'Conductor', name: r.conductor_name, phone: r.conductor_phone },
    ].filter((c) => c.name);
  }

  protected word(s: string | null): string {
    return s === 'boarded' ? 'on board' : s === 'absent' ? 'missed' : '—';
  }

  protected tone(s: string | null): string {
    return s === 'boarded' ? 'tone-success' : s === 'absent' ? 'tone-danger' : 'tone-medium';
  }

  async load(): Promise<void> {
    const child = this.children.current();
    if (!child) return;
    this.error.set(null);
    this.data.set(null);
    try {
      const t = await firstValueFrom(this.api.transport(child.student_id));
      if (this.children.current()?.student_id === child.student_id) this.data.set(t);
    } catch (e) {
      this.error.set(problemText(e));
    }
  }
}
