import { DatePipe, DecimalPipe } from '@angular/common';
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
import type { Health, InfirmaryVisit } from '../data/family.models';

const OUTCOME: Record<InfirmaryVisit['outcome'], { label: string; tone: string }> = {
  returned_to_class: { label: 'Back to class', tone: 'tone-success' },
  rested: { label: 'Rested', tone: 'tone-info' },
  sent_home: { label: 'Sent home', tone: 'tone-warning' },
  referred: { label: 'Referred', tone: 'tone-danger' },
};

/** What the school knows about a child's health, and recent visits to the infirmary. */
@Component({
  selector: 'm-health-page',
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
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button defaultHref="/tabs/home" text="" />
        </ion-buttons>
        <ion-title>Health</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <m-child-switcher />
      @if (error(); as err) {
        <m-error title="Couldn't load the health record" [message]="err" (retry)="load()" />
      } @else if (data(); as h) {
        <section class="m-card summary m-rise">
          <div class="blood" data-testid="blood-group">
            <strong>{{ h.student.blood_group || '—' }}</strong>
            <span>Blood</span>
          </div>
          <div class="m-main">
            <span class="m-kicker">Health record</span>
            <strong>{{ h.student.name }}</strong>
            @if (h.updated_at) {
              <span class="m-sub">Updated {{ h.updated_at | date: 'd MMM y' }}</span>
            }
          </div>
        </section>

        <div class="m-card facts m-rise" style="--i: 1">
          <div class="fact">
            <span class="m-kicker">Allergies</span>
            <div class="chips" data-testid="allergies">
              @for (a of h.allergies; track a) {
                <span class="m-pill plain tone-danger">{{ a }}</span>
              } @empty {
                <span class="none">None recorded</span>
              }
            </div>
          </div>
          <div class="fact">
            <span class="m-kicker">Conditions</span>
            <div class="chips">
              @for (c of h.conditions; track c) {
                <span class="m-pill plain tone-warning">{{ c }}</span>
              } @empty {
                <span class="none">None recorded</span>
              }
            </div>
          </div>
          @if (h.medications) {
            <div class="fact">
              <span class="m-kicker">Medication</span>
              <p>{{ h.medications }}</p>
            </div>
          }
          @if (h.dietary_notes) {
            <div class="fact">
              <span class="m-kicker">Diet</span>
              <p>{{ h.dietary_notes }}</p>
            </div>
          }
        </div>
        <p class="fix">Something out of date? Tell the school office so they can update it.</p>

        @if (h.doctor_name) {
          <div class="m-section"><h3>Family doctor</h3></div>
          <div class="m-stack">
            <div class="m-card m-row">
              <span class="m-chip tone-teal"
                ><ion-icon name="medkit-outline" aria-hidden="true"
              /></span>
              <span class="m-main">
                <strong>{{ h.doctor_name }}</strong>
                <span class="m-sub">{{ h.doctor_phone }}</span>
              </span>
              @if (h.doctor_phone) {
                <a
                  class="call"
                  [href]="'tel:' + h.doctor_phone"
                  [attr.aria-label]="'Call ' + h.doctor_name"
                >
                  <ion-icon name="call-outline" aria-hidden="true" />
                </a>
              }
            </div>
          </div>
        }

        <div class="m-section">
          <h3>Infirmary visits</h3>
          <span class="muted small">Last 90 days</span>
        </div>
        @if (h.visits.length) {
          <div class="m-stack">
            @for (v of h.visits; track v.id) {
              <div class="m-card visit" [attr.data-testid]="'visit-' + v.id">
                <div class="v-top">
                  <span class="m-meta when">{{ v.visited_at | date: 'EEE d MMM, h:mm a' }}</span>
                  <span class="m-pill" [class]="outcome[v.outcome].tone">{{
                    outcome[v.outcome].label
                  }}</span>
                </div>
                <strong>{{ v.complaint }}</strong>
                <p>
                  {{ v.treatment }}{{ v.medication_given ? ' · ' + v.medication_given : '' }}
                  @if (v.temperature_dc) {
                    · {{ v.temperature_dc / 10 | number: '1.1-1' }} °C
                  }
                </p>
                <span class="m-meta">
                  {{ v.attended_by_name }}{{ v.guardian_informed ? ' · you were told' : '' }}
                </span>
              </div>
            }
          </div>
        } @else {
          <p class="fix">No visits to the infirmary recently.</p>
        }

        @if (h.vaccinations.length) {
          <div class="m-section"><h3>Vaccinations</h3></div>
          <div class="m-card m-lines">
            @for (v of h.vaccinations; track v.id) {
              <div class="m-line">
                <span
                  >{{ v.vaccine }}<small>{{ v.dose }}</small></span
                >
                <span>{{ v.given_on | date: 'd MMM y' }}</span>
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
  styleUrl: './health.page.css',
})
export class HealthPage {
  private readonly children = inject(Children);
  private readonly api = inject(FamilyApi);
  protected readonly data = signal<Health | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly outcome = OUTCOME;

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
      const h = await firstValueFrom(this.api.health(child.student_id));
      if (this.children.current()?.student_id === child.student_id)
        this.data.set({
          ...h,
          allergies: h.allergies ?? [],
          conditions: h.conditions ?? [],
          vaccinations: h.vaccinations ?? [],
          visits: h.visits ?? [],
        });
    } catch (e) {
      this.error.set(problemText(e));
    }
  }
}
