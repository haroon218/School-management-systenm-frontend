import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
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
import { Children } from '../core/children';
import { problemText } from '../core/problem';
import { FamilyApi } from '../data/family.api';
import type { Behaviour } from '../data/family.models';

const SEVERITY: Record<string, string> = {
  minor: 'tone-warning',
  moderate: 'tone-danger',
  major: 'tone-danger',
};

const ACTION: Record<string, string> = {
  warning: 'Warning',
  detention: 'Detention',
  parent_meeting: 'Meeting with parents',
  community_service: 'Community service',
  suspension: 'Suspension',
  other: 'Other',
};

/** "dishonesty" → "Dishonesty". */
export const titleCase = (s: string) =>
  s ? s[0].toUpperCase() + s.slice(1).replace(/_/g, ' ') : s;

/** Merit and demerit points, and the incidents the school chose to share. */
@Component({
  selector: 'm-behaviour-page',
  imports: [
    ChildSwitcher,
    DatePipe,
    ErrorState,
    IonBackButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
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
        <ion-title>Behaviour</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <m-child-switcher />
      @if (error(); as err) {
        <m-error title="Couldn't load behaviour" [message]="err" (retry)="load()" />
      } @else if (data(); as b) {
        <section class="m-hero m-card hero m-rise">
          <div class="star"><ion-icon name="trophy-outline" aria-hidden="true" /></div>
          <div>
            <p class="m-kicker">Points</p>
            <p class="m-figure net" data-testid="net-points">
              {{ b.totals.net > 0 ? '+' : '' }}{{ b.totals.net }}
            </p>
          </div>
          <div class="split">
            <span
              ><strong>+{{ b.totals.merits }}</strong> merits</span
            >
            <span
              ><strong>−{{ b.totals.demerits }}</strong> demerits</span
            >
          </div>
        </section>

        <div class="m-section">
          <h3>Recent points</h3>
          <span class="muted small">Last 90 days</span>
        </div>
        @if (b.points.length) {
          <div class="m-card m-lines">
            @for (p of b.points; track p.id) {
              <div class="m-line pt" [attr.data-testid]="'points-' + p.id">
                <span class="badge" [class]="p.points > 0 ? 'tone-success' : 'tone-danger'">
                  {{ p.points > 0 ? '+' : '−' }}{{ abs(p.points) }}
                </span>
                <span class="why">
                  {{ p.reason }}
                  <small>{{ p.awarded_by_name }} · {{ p.awarded_on | date: 'd MMM' }}</small>
                </span>
              </div>
            }
          </div>
        } @else {
          <p class="none muted">No points in the last 90 days.</p>
        }

        @if (b.incidents.length) {
          <div class="m-section"><h3>Incidents</h3></div>
          <div class="m-stack">
            @for (i of b.incidents; track i.id) {
              <div class="m-card inc" [attr.data-testid]="'incident-' + i.id">
                <div class="i-top">
                  <span class="m-pill" [class]="severity[i.severity]"
                    >{{ title(i.severity) }} · {{ title(i.category) }}</span
                  >
                  <span
                    class="m-pill plain"
                    [class]="i.status === 'resolved' ? 'tone-success' : 'tone-medium'"
                  >
                    {{ i.status === 'resolved' ? 'Resolved' : 'Open' }}
                  </span>
                </div>
                <p class="what">{{ i.description }}</p>
                <span class="m-meta"
                  >{{ i.occurred_at | date: 'EEE d MMM'
                  }}{{ i.location ? ' · ' + i.location : '' }}</span
                >
                @for (a of i.actions; track a.id) {
                  <p class="act">
                    <strong>{{ action[a.action] ?? a.action }}</strong> {{ a.details }}
                  </p>
                }
                @if (i.resolution) {
                  <p class="res">{{ i.resolution }}</p>
                }
              </div>
            }
          </div>
        }
        <div class="m-pad"></div>
      } @else {
        <m-loading />
      }
    </ion-content>
  `,
  styleUrl: './behaviour.page.css',
})
export class BehaviourPage {
  private readonly children = inject(Children);
  private readonly api = inject(FamilyApi);
  protected readonly data = signal<Behaviour | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly severity = SEVERITY;
  protected readonly action = ACTION;
  protected readonly title = titleCase;
  protected readonly abs = Math.abs;

  constructor() {
    void this.children.load();
    effect(() => {
      if (this.children.current()) void this.load();
    });
  }

  async load(): Promise<void> {
    const child = this.children.current();
    if (!child) return;
    this.error.set(null);
    this.data.set(null);
    try {
      const b = await firstValueFrom(this.api.behaviour(child.student_id));
      if (this.children.current()?.student_id === child.student_id) this.data.set(b);
    } catch (e) {
      this.error.set(problemText(e));
    }
  }
}
