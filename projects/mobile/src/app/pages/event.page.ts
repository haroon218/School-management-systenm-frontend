import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import {
  AlertController,
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { ErrorState, LoadingState } from '../components/states';
import { Children } from '../core/children';
import { problemText } from '../core/problem';
import { FamilyApi } from '../data/family.api';
import type { EventPhoto, MyEvent } from '../data/family.models';
import { consentState, eventType } from '../data/labels';

/** One event: when and where, the child's part, the consent answer and shared photos. */
@Component({
  selector: 'm-event-page',
  imports: [
    DatePipe,
    ErrorState,
    IonBackButton,
    IonButton,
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
          <ion-back-button defaultHref="/tabs/home/events" text="" />
        </ion-buttons>
        <ion-title>Event</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      @if (error(); as err) {
        <m-error title="Couldn't open the event" [message]="err" (retry)="load()" />
      } @else if (event(); as e) {
        @let t = type(e.type);
        @let c = consent(e);
        <section class="m-hero m-card hero m-rise">
          <span class="badge"><ion-icon [name]="t.icon" aria-hidden="true" />{{ t.label }}</span>
          <h1>{{ e.title }}</h1>
          <div class="when">
            <div>
              <ion-icon name="calendar-number-outline" aria-hidden="true" />
              <span>{{ e.starts_at | date: 'EEEE d MMMM' }}</span>
            </div>
            <div>
              <ion-icon name="time-outline" aria-hidden="true" />
              <span>{{ e.starts_at | date: 'h:mm a' }} – {{ e.ends_at | date: 'h:mm a' }}</span>
            </div>
            @if (e.venue) {
              <div>
                <ion-icon name="location-outline" aria-hidden="true" />
                <span>{{ e.venue }}</span>
              </div>
            }
          </div>
        </section>

        @if (e.role) {
          <div class="m-card m-row role m-rise" style="--i: 1">
            <span class="m-chip tone-primary"
              ><ion-icon name="ribbon-outline" aria-hidden="true"
            /></span>
            <span class="m-main">
              <span class="m-kicker">{{ childName() }}’s part</span>
              <strong>{{ e.role }}</strong>
            </span>
          </div>
        }
        @if (e.description) {
          <p class="about m-rise" style="--i: 2">{{ e.description }}</p>
        }

        @if (c) {
          <div class="m-section"><h3>Consent</h3></div>
          <div class="m-card consent m-rise" style="--i: 3" data-testid="consent">
            <div class="state">
              <span class="m-pill" [class]="c.tone">{{ c.label }}</span>
              @if (e.consent_due && e.can_answer) {
                <span class="m-meta">Answer by {{ e.consent_due | date: 'EEE d MMM' }}</span>
              }
            </div>
            @if (e.consent_note) {
              <p class="note">{{ e.consent_note }}</p>
            }
            @if (e.my_note) {
              <p class="mine">Your note: “{{ e.my_note }}”</p>
            }
            @if (e.can_answer) {
              <div class="actions">
                <ion-button
                  expand="block"
                  class="m-cta"
                  [fill]="e.consent_status === 'given' ? 'outline' : 'solid'"
                  [disabled]="saving() || e.consent_status === 'given'"
                  (click)="answer(e, 'given')"
                >
                  Yes, {{ childName() }} can take part
                </ion-button>
                <ion-button
                  expand="block"
                  fill="clear"
                  color="danger"
                  [disabled]="saving() || e.consent_status === 'declined'"
                  (click)="answer(e, 'declined')"
                >
                  No, not this time
                </ion-button>
              </div>
            } @else if (e.consent_status === 'pending') {
              <p class="note">
                The time to answer has passed. Ask the class teacher if you need to.
              </p>
            }
          </div>
        }

        @if (e.photo_count) {
          <div class="m-section">
            <h3>Photos</h3>
            <span class="muted">{{ e.photo_count }}</span>
          </div>
          @if (photos(); as ps) {
            <div class="gallery">
              @for (p of ps; track p.id; let i = $index) {
                <figure class="m-rise" [style.--i]="i" data-testid="photo">
                  <img [src]="p.url" [alt]="p.caption || 'Event photo'" loading="lazy" />
                  @if (p.caption) {
                    <figcaption>{{ p.caption }}</figcaption>
                  }
                </figure>
              }
            </div>
          } @else {
            <m-loading />
          }
        }
        <div class="m-pad"></div>
      } @else {
        <m-loading />
      }
    </ion-content>
  `,
  styleUrl: './event.page.css',
})
export class EventPage implements OnInit {
  readonly id = input.required<string>();
  private readonly api = inject(FamilyApi);
  private readonly children = inject(Children);
  private readonly alerts = inject(AlertController);
  protected readonly event = signal<MyEvent | null>(null);
  protected readonly photos = signal<EventPhoto[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly type = eventType;
  protected readonly consent = consentState;
  protected readonly childName = () =>
    this.children.current()?.full_name.split(' ')[0] ?? 'Your child';

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    await this.children.load();
    const child = this.children.current();
    if (!child) return;
    this.error.set(null);
    try {
      const list = await firstValueFrom(this.api.events(child.student_id));
      const e = list.find((x) => x.id === this.id());
      if (!e) {
        this.error.set('This event isn’t on your child’s list any more.');
        return;
      }
      this.event.set(e);
      if (e.photo_count && !this.photos())
        this.photos.set(await firstValueFrom(this.api.eventPhotos(e.id, child.student_id)));
    } catch (err) {
      this.error.set(problemText(err));
    }
  }

  protected async answer(e: MyEvent, decision: 'given' | 'declined'): Promise<void> {
    const child = this.children.current();
    if (!child) return;
    const alert = await this.alerts.create({
      header: decision === 'given' ? 'Give consent?' : 'Decline?',
      message:
        decision === 'given'
          ? `${this.childName()} can take part in “${e.title}”.`
          : `${this.childName()} won’t take part in “${e.title}”.`,
      inputs: [{ name: 'note', type: 'textarea', placeholder: 'A note for the school (optional)' }],
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: decision === 'given' ? 'Give consent' : 'Decline', role: 'confirm' },
      ],
    });
    await alert.present();
    const { role, data } = await alert.onDidDismiss<{ values: { note?: string } }>();
    if (role !== 'confirm') return;
    this.saving.set(true);
    try {
      await firstValueFrom(
        this.api.consent(e.id, child.student_id, decision, data?.values?.note?.trim() ?? ''),
      );
      await this.load();
    } catch (err) {
      this.error.set(problemText(err));
    } finally {
      this.saving.set(false);
    }
  }
}
