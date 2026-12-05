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
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ActivitiesApi } from '../data-access/activities.api';
import {
  aError,
  scheduleText,
  typeLabel,
  type Child,
  type Membership,
} from '../data-access/activities.models';

/** `/activities/my` — the clubs and teams a family's child belongs to. */
@Component({
  selector: 'app-my-activities-page',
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
    <ui-page-header title="Activities" description="Clubs and teams your child has joined.">
      @if ((children()?.length ?? 0) > 1) {
        <label class="sr-only" for="ma-child">Child</label>
        <select
          uiSelect
          id="ma-child"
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
        <ui-empty-state icon="circle-alert" title="Couldn't load activities" [description]="err">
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
            icon="trophy"
            title="No activities"
            description="Your child hasn't joined any clubs or teams this year."
          />
        </ui-card>
      } @else {
        <div class="grid gap-4 md:grid-cols-2">
          @for (m of list; track m.member_id) {
            <ui-card [attr.data-testid]="'my-activity-' + m.name">
              <div class="mb-2 flex items-start justify-between gap-2">
                <h2 class="font-semibold text-fg">{{ m.name }}</h2>
                <ui-badge>{{ label(m.type) }}</ui-badge>
              </div>
              <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                @if (m.role) {
                  <dt class="text-fg-muted">Role</dt>
                  <dd>{{ m.role }}</dd>
                }
                @if (m.schedule.length) {
                  <dt class="text-fg-muted">Meets</dt>
                  <dd>{{ when(m) }}</dd>
                }
                @if (m.venue) {
                  <dt class="text-fg-muted">Venue</dt>
                  <dd>{{ m.venue }}</dd>
                }
                @if (m.incharge_name) {
                  <dt class="text-fg-muted">Teacher</dt>
                  <dd>{{ m.incharge_name }}</dd>
                }
                <dt class="text-fg-muted">Joined</dt>
                <dd>{{ m.joined_on | date: 'd MMM y' }}</dd>
              </dl>
            </ui-card>
          }
        </div>
      }
    } @else {
      <div class="grid gap-4 md:grid-cols-2">
        <ui-skeleton class="h-32" />
        <ui-skeleton class="h-32" />
      </div>
    }
  `,
})
export class MyActivitiesPage {
  private readonly api = inject(ActivitiesApi);
  protected readonly children = signal<Child[] | null>(null);
  protected readonly childId = signal<string | null>(null);
  protected readonly items = signal<Membership[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly label = typeLabel;

  constructor() {
    void this.reload();
    effect(() => {
      const id = this.childId();
      if (id) untracked(() => void this.load(id));
    });
  }

  protected when(m: Membership): string {
    return scheduleText(m.schedule);
  }

  async reload(): Promise<void> {
    this.error.set(null);
    const id = this.childId();
    if (id) return this.load(id);
    try {
      const kids = await firstValueFrom(this.api.myChildren());
      this.children.set(kids);
      if (kids.length) this.childId.set(kids[0].student_id);
    } catch (e) {
      this.error.set(aError(e));
    }
  }

  private async load(id: string): Promise<void> {
    this.error.set(null);
    this.items.set(null);
    try {
      const list = await firstValueFrom(this.api.myActivities(id));
      if (this.childId() === id) this.items.set(list);
    } catch (e) {
      this.error.set(aError(e));
    }
  }
}
