import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { ConsentDrawer, type ConsentFormData } from '../components/consent.drawer';
import { ActivitiesApi } from '../data-access/activities.api';
import { aError, type Child } from '../data-access/activities.models';
import { EventsApi } from '../data-access/events.api';
import {
  CONSENT_LABEL,
  consentTone,
  eventTypeLabel,
  type MyEvent,
  type Photo,
} from '../data-access/events.models';

/** `/events/my` — events a family's child takes part in: consent and shared photos. */
@Component({
  selector: 'app-my-events-page',
  imports: [
    DatePipe,
    FormsModule,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Events"
      description="Trips, sports days and functions your child takes part in."
    >
      @if ((children()?.length ?? 0) > 1) {
        <label class="sr-only" for="me-child">Child</label>
        <select
          uiSelect
          id="me-child"
          class="w-48"
          [ngModel]="childId()"
          (ngModelChange)="childId.set($event)"
        >
          @for (c of children(); track c.student_id) {
            <option [value]="c.student_id">{{ c.full_name }}</option>
          }
        </select>
      }
    </ui-page-header>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load events" [description]="err">
          <button uiButton variant="outline" (click)="reload()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (children() !== null && !children()!.length) {
      <ui-card>
        <ui-empty-state
          icon="users"
          title="No children linked"
          description="Ask the school office to link your account to your child."
        />
      </ui-card>
    } @else if (items(); as list) {
      @if (!list.length) {
        <ui-card>
          <ui-empty-state
            icon="calendar"
            title="No events"
            description="Your child isn't taking part in any events yet."
          />
        </ui-card>
      } @else {
        <div class="flex flex-col gap-4">
          @for (e of list; track e.id) {
            <ui-card [attr.data-testid]="'my-event-' + e.title">
              <div class="flex flex-wrap items-start gap-3">
                <div class="min-w-0 flex-1">
                  <h2 class="font-semibold text-fg">{{ e.title }}</h2>
                  <p class="text-sm text-fg-muted">
                    {{ label(e.type) }} · {{ e.starts_at | date: 'EEE d MMM y, h:mm a' }}
                    @if (e.venue) {
                      · {{ e.venue }}
                    }
                  </p>
                  @if (e.role) {
                    <p class="text-sm text-fg-muted">Role: {{ e.role }}</p>
                  }
                </div>
                @if (e.status === 'completed') {
                  <ui-badge tone="success">Done</ui-badge>
                }
              </div>
              @if (e.description) {
                <p class="mt-2 text-sm whitespace-pre-line">{{ e.description }}</p>
              }
              @if (e.requires_consent) {
                <div
                  class="mt-3 flex flex-wrap items-center gap-3 rounded-md bg-surface-2 px-3 py-2.5 text-sm"
                >
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-2">
                      <span class="font-medium text-fg">Consent</span>
                      @if (e.consent_status; as c) {
                        <ui-badge [tone]="cTone(c)" data-testid="my-consent">{{
                          c === 'pending' ? 'Waiting for you' : cLabel[c]
                        }}</ui-badge>
                      }
                    </div>
                    @if (e.consent_note) {
                      <p class="mt-1 text-fg-muted">{{ e.consent_note }}</p>
                    }
                    @if (e.consent_due && e.consent_status === 'pending') {
                      <p class="mt-1 text-fg-muted">
                        Please answer by {{ e.consent_due | date: 'd MMM' }}.
                      </p>
                    }
                  </div>
                  @if (e.can_answer) {
                    <button
                      uiButton
                      size="sm"
                      [variant]="e.consent_status === 'pending' ? 'primary' : 'outline'"
                      (click)="answer(e)"
                    >
                      {{ e.consent_status === 'pending' ? 'Answer' : 'Change answer' }}
                    </button>
                  }
                </div>
              }
              @if (e.photo_count) {
                <div class="mt-3">
                  @if (photos()[e.id]; as ph) {
                    <ul class="grid grid-cols-2 gap-2 md:grid-cols-4">
                      @for (p of ph; track p.id) {
                        <li>
                          <img
                            [src]="p.url"
                            [alt]="p.caption || 'Event photo'"
                            class="aspect-[4/3] w-full rounded-md bg-surface-2 object-cover"
                            loading="lazy"
                          />
                          @if (p.caption) {
                            <p class="mt-1 truncate text-xs text-fg-muted">{{ p.caption }}</p>
                          }
                        </li>
                      }
                    </ul>
                  } @else {
                    <button
                      uiButton
                      variant="outline"
                      size="sm"
                      icon="image"
                      [loading]="loadingPhotos() === e.id"
                      (click)="showPhotos(e)"
                    >
                      See {{ e.photo_count }} {{ e.photo_count === 1 ? 'photo' : 'photos' }}
                    </button>
                  }
                </div>
              }
            </ui-card>
          }
        </div>
      }
    } @else {
      <div class="flex flex-col gap-4">
        <ui-skeleton class="h-32" />
        <ui-skeleton class="h-32" />
      </div>
    }
  `,
})
export class MyEventsPage {
  private readonly activities = inject(ActivitiesApi);
  private readonly api = inject(EventsApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  protected readonly children = signal<Child[] | null>(null);
  protected readonly childId = signal<string | null>(null);
  protected readonly items = signal<MyEvent[] | null>(null);
  protected readonly photos = signal<Record<string, Photo[]>>({});
  protected readonly loadingPhotos = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly label = eventTypeLabel;
  protected readonly cTone = consentTone;
  protected readonly cLabel = CONSENT_LABEL;

  constructor() {
    void this.reload();
    effect(() => {
      const id = this.childId();
      if (id) untracked(() => void this.load(id));
    });
  }

  async reload(): Promise<void> {
    this.error.set(null);
    const id = this.childId();
    if (id) return this.load(id);
    try {
      const kids = await firstValueFrom(this.activities.myChildren());
      this.children.set(kids);
      if (kids.length) this.childId.set(kids[0].student_id);
    } catch (e) {
      this.error.set(aError(e));
    }
  }

  private async load(id: string): Promise<void> {
    this.error.set(null);
    this.items.set(null);
    this.photos.set({});
    try {
      const list = await firstValueFrom(this.api.myEvents(id));
      if (this.childId() === id) this.items.set(list);
    } catch (e) {
      this.error.set(aError(e));
    }
  }

  protected answer(e: MyEvent): void {
    const child = this.childId();
    if (!child) return;
    const name = this.children()?.find((c) => c.student_id === child)?.full_name ?? 'your child';
    this.drawer
      .open<boolean, ConsentFormData>(ConsentDrawer, {
        title: `Consent for ${e.title}`,
        description: `For ${name}. You can change your answer until the event starts.`,
        allowPending: false,
        current: e.consent_status,
        note: e.my_note,
        save: (status, note) => firstValueFrom(this.api.myConsent(e.id, child, status, note)),
      })
      .closed.subscribe((ok) => {
        if (!ok) return;
        this.toast.success('Thank you', 'Your answer was sent to the school.');
        void this.load(child);
      });
  }

  protected async showPhotos(e: MyEvent): Promise<void> {
    const child = this.childId();
    if (!child) return;
    this.loadingPhotos.set(e.id);
    try {
      const list = await firstValueFrom(this.api.myPhotos(e.id, child));
      this.photos.update((p) => ({ ...p, [e.id]: list }));
    } catch (err) {
      this.toast.error('Couldn’t load the photos', aError(err));
    } finally {
      this.loadingPhotos.set(null);
    }
  }
}
