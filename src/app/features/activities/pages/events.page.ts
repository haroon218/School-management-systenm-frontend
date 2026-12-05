import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiCheckbox, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { EventDrawer, type EventFormData } from '../components/event.drawer';
import { aError } from '../data-access/activities.models';
import { EVENTS } from '../data-access/activities.perms';
import { EventsApi } from '../data-access/events.api';
import {
  EVENT_TYPES,
  STATUS_LABEL,
  eventTypeLabel,
  statusTone,
  type EventFilter,
  type SchoolEvent,
} from '../data-access/events.models';

/** `/events` — upcoming and past school events. */
@Component({
  selector: 'app-events-page',
  imports: [
    DatePipe,
    FormsModule,
    HasPermissionDirective,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiCheckbox,
    UiEmptyState,
    UiIcon,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Events"
      description="Sports days, functions, trips and competitions: who takes part, consent and spending."
    >
      <button uiButton icon="plus" *hasPermission="eventsPerm" (click)="create()">New event</button>
    </ui-page-header>

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <div class="relative min-w-56 flex-1">
        <ui-icon
          name="search"
          [size]="16"
          class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-muted"
        />
        <input
          uiInput
          class="pl-9!"
          type="search"
          aria-label="Search events"
          placeholder="Event or venue"
          [ngModel]="q()"
          (ngModelChange)="typed($event)"
        />
      </div>
      <label class="sr-only" for="ev-when">When</label>
      <select
        uiSelect
        id="ev-when"
        class="w-32"
        [ngModel]="when()"
        (ngModelChange)="when.set($event)"
      >
        <option value="upcoming">Upcoming</option>
        <option value="past">Past</option>
        <option value="all">All</option>
      </select>
      <label class="sr-only" for="ev-type-filter">Type</label>
      <select
        uiSelect
        id="ev-type-filter"
        class="w-36"
        [ngModel]="type()"
        (ngModelChange)="type.set($event)"
      >
        <option value="">Any type</option>
        @for (t of types; track t[0]) {
          <option [value]="t[0]">{{ t[1] }}</option>
        }
      </select>
      <label class="sr-only" for="ev-status">Status</label>
      <select
        uiSelect
        id="ev-status"
        class="w-36"
        [ngModel]="status()"
        (ngModelChange)="status.set($event)"
      >
        <option value="">Any status</option>
        <option value="planned">Planned</option>
        <option value="completed">Completed</option>
        <option value="cancelled">Cancelled</option>
      </select>
      <label class="flex items-center gap-2 text-sm text-fg-muted">
        <input type="checkbox" uiCheckbox [ngModel]="mine()" (ngModelChange)="mine.set($event)" />
        I organise
      </label>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load events" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (items() === null) {
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    } @else if (!items()!.length) {
      <ui-card>
        <ui-empty-state
          icon="calendar"
          title="No events"
          [description]="
            q() || type() || status() || mine()
              ? 'Nothing matches your filters.'
              : when() === 'upcoming'
                ? 'Nothing planned yet.'
                : 'No events to show.'
          "
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <ul class="divide-y divide-border">
          @for (e of items(); track e.id) {
            <li [attr.data-testid]="'event-' + e.title">
              <a
                class="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-surface-2"
                [routerLink]="['/events', e.id]"
              >
                <div class="w-16 shrink-0 text-center">
                  <div class="text-xs text-fg-muted uppercase">
                    {{ e.starts_at | date: 'MMM' }}
                  </div>
                  <div class="text-xl font-semibold text-fg tabular-nums">
                    {{ e.starts_at | date: 'd' }}
                  </div>
                </div>
                <div class="min-w-0 flex-1">
                  <div class="font-medium text-fg">{{ e.title }}</div>
                  <div class="text-sm text-fg-muted">
                    {{ e.starts_at | date: 'EEE, h:mm a' }}
                    @if (e.venue) {
                      · {{ e.venue }}
                    }
                    · {{ label(e.type) }}
                  </div>
                </div>
                <div class="flex flex-wrap items-center gap-2 text-sm text-fg-muted">
                  <span class="tabular-nums">{{ e.student_count }} students</span>
                  @if (e.requires_consent && e.consent.pending) {
                    <ui-badge tone="warning">{{ e.consent.pending }} consent waiting</ui-badge>
                  }
                  @if (e.over_budget) {
                    <ui-badge tone="danger">Over budget</ui-badge>
                  }
                  <ui-badge [tone]="tone(e.status)">{{ statusLabel[e.status] }}</ui-badge>
                </div>
              </a>
            </li>
          }
        </ul>
      </ui-card>
    }
  `,
})
export class EventsPage implements OnDestroy {
  private readonly api = inject(EventsApi);
  private readonly tenant = inject(TenantContext);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly eventsPerm = EVENTS;
  protected readonly types = EVENT_TYPES;
  protected readonly label = eventTypeLabel;
  protected readonly tone = statusTone;
  protected readonly statusLabel = STATUS_LABEL;
  protected readonly q = signal('');
  protected readonly when = signal<EventFilter['when']>('upcoming');
  protected readonly type = signal('');
  protected readonly status = signal('');
  protected readonly mine = signal(false);
  protected readonly items = signal<SchoolEvent[] | null>(null);
  protected readonly error = signal<string | null>(null);
  private timer?: ReturnType<typeof setTimeout>;
  private seq = 0;

  constructor() {
    effect(() => {
      this.q();
      this.when();
      this.type();
      this.status();
      this.mine();
      this.tenant.academicYearId();
      untracked(() => void this.load());
    });
  }

  ngOnDestroy(): void {
    clearTimeout(this.timer);
  }

  protected typed(v: string): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.q.set(v.trim()), 300);
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.items.set(null);
    try {
      const list = await firstValueFrom(
        this.api.list(
          {
            q: this.q(),
            when: this.when(),
            type: this.type(),
            status: this.status(),
            mine: this.mine(),
          },
          this.tenant.academicYearId(),
        ),
      );
      if (mine === this.seq) this.items.set(list);
    } catch (e) {
      if (mine === this.seq) this.error.set(aError(e));
    }
  }

  protected create(): void {
    this.drawer
      .open<SchoolEvent, EventFormData>(EventDrawer, {
        yearId: this.tenant.academicYearId(),
        save: (input) => firstValueFrom(this.api.create(input)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.toast.success('Event created', saved.title);
        void this.router.navigate(['/events', saved.id]);
      });
  }
}
