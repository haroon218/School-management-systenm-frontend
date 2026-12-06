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
  IonBackButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonTitle,
  IonToolbar,
  type ViewWillEnter,
} from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { ChildSwitcher } from '../components/child-switcher';
import { EmptyState, ErrorState, LoadingState } from '../components/states';
import { Children } from '../core/children';
import { problemText } from '../core/problem';
import { FamilyApi } from '../data/family.api';
import type { MyEvent } from '../data/family.models';
import { consentState, eventType } from '../data/labels';

/** Trips, sports days and other events the child takes part in. */
@Component({
  selector: 'm-events-page',
  imports: [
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
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button defaultHref="/tabs/home" text="" />
        </ion-buttons>
        <ion-title>Events</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <m-child-switcher />
      @if (error(); as err) {
        <m-error title="Couldn't load events" [message]="err" (retry)="load()" />
      } @else if (list(); as l) {
        @if (!l.length) {
          <m-empty
            icon="sparkles-outline"
            title="No events yet"
            message="Trips, sports days and shows your child is part of appear here."
          />
        } @else {
          @for (g of groups(); track g.title) {
            @if (g.items.length) {
              <div class="m-section">
                <h3>{{ g.title }}</h3>
              </div>
              <div class="m-stack">
                @for (e of g.items; track e.id; let i = $index) {
                  @let t = type(e.type);
                  @let c = consent(e);
                  <a
                    class="m-card m-row ev m-rise"
                    [class.past]="g.past"
                    [style.--i]="i"
                    [routerLink]="['/tabs/home/events', e.id]"
                    [attr.data-testid]="'event-' + e.title"
                  >
                    <span class="date" [class]="t.tone">
                      <strong>{{ e.starts_at | date: 'd' }}</strong>
                      <span>{{ e.starts_at | date: 'MMM' }}</span>
                    </span>
                    <span class="m-main">
                      <span class="m-kicker kind"
                        ><ion-icon [name]="t.icon" aria-hidden="true" />{{ t.label }}</span
                      >
                      <strong>{{ e.title }}</strong>
                      <span class="m-sub"
                        >{{ e.starts_at | date: 'EEE, h:mm a' }} · {{ e.venue }}</span
                      >
                      @if (c || e.photo_count) {
                        <span class="tags">
                          @if (c) {
                            <span class="m-pill" [class]="c.tone">{{ c.label }}</span>
                          }
                          @if (e.photo_count) {
                            <span class="m-pill plain tone-info">
                              <ion-icon name="images-outline" aria-hidden="true" />{{
                                e.photo_count
                              }}
                              photos
                            </span>
                          }
                        </span>
                      }
                    </span>
                    <ion-icon class="m-go" name="chevron-forward" aria-hidden="true" />
                  </a>
                }
              </div>
            }
          }
          <div class="m-pad"></div>
        }
      } @else {
        <m-loading />
      }
    </ion-content>
  `,
  styles: `
    .ev {
      align-items: flex-start;
    }
    .past {
      opacity: 0.85;
    }
    .date {
      flex: none;
      width: 52px;
      padding: 8px 0;
      border-radius: 14px;
      display: flex;
      flex-direction: column;
      align-items: center;
      background: var(--chip-bg);
      color: var(--chip-fg);
    }
    .date strong {
      font-size: 20px;
      font-weight: 800;
      line-height: 1.1;
    }
    .date span {
      font-size: 11.5px;
      font-weight: 700;
      text-transform: uppercase;
    }
    .kind {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 11px;
    }
    .tags {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 8px;
    }
  `,
})
export class EventsPage implements ViewWillEnter {
  private readonly children = inject(Children);
  private readonly api = inject(FamilyApi);
  protected readonly list = signal<MyEvent[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly type = eventType;
  protected readonly consent = consentState;
  protected readonly groups = computed(() => {
    const now = new Date().toISOString();
    const l = this.list() ?? [];
    return [
      { title: 'Coming up', past: false, items: l.filter((e) => e.ends_at >= now) },
      {
        title: 'Past',
        past: true,
        items: l.filter((e) => e.ends_at < now).reverse(),
      },
    ];
  });

  constructor() {
    void this.children.load();
    effect(() => {
      if (this.children.current()) void this.load();
    });
  }

  /** Consent may have changed on the event page. */
  ionViewWillEnter(): void {
    if (this.list()) void this.load(false);
  }

  async load(blank = true): Promise<void> {
    const child = this.children.current();
    if (!child) return;
    this.error.set(null);
    if (blank) this.list.set(null);
    try {
      const l = await firstValueFrom(this.api.events(child.student_id));
      if (this.children.current()?.student_id === child.student_id) this.list.set(l);
    } catch (e) {
      this.error.set(problemText(e));
    }
  }
}
