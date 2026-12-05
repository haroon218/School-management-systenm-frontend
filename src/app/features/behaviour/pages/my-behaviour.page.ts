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
import { UiStatCard } from '../../../shared/ui/stat-card/stat-card';
import { BehaviourApi } from '../data-access/behaviour.api';
import {
  ACTIONS,
  CATEGORIES,
  SEVERITIES,
  bError,
  label,
  severityTone,
  signed,
  type Behaviour,
  type Child,
} from '../data-access/behaviour.models';

/** `/behaviour/my` — a family's view of their child's points and the incidents the school shared. */
@Component({
  selector: 'app-my-behaviour-page',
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
    UiStatCard,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Behaviour"
      description="Merit and demerit points, and incidents the school has told you about."
    >
      @if ((children()?.length ?? 0) > 1) {
        <label class="sr-only" for="mb-child">Child</label>
        <select
          uiSelect
          id="mb-child"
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
        <ui-empty-state icon="circle-alert" title="Couldn't load behaviour" [description]="err">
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
    } @else if (data(); as b) {
      <div class="mb-4 grid grid-cols-3 gap-3">
        <ui-stat-card label="Merits" icon="award" tone="success" [value]="b.totals.merits" />
        <ui-stat-card label="Demerits" icon="warning" tone="danger" [value]="b.totals.demerits" />
        <ui-stat-card label="Net" icon="trending-up" [value]="sign(b.totals.net)" />
      </div>
      <div class="grid gap-4 lg:grid-cols-2">
        <ui-card>
          <h2 class="mb-3 text-sm font-semibold text-fg">Points (last 90 days)</h2>
          @if (!b.points.length) {
            <p class="text-sm text-fg-muted">No points in the last 90 days.</p>
          } @else {
            <ul class="divide-y divide-border text-sm">
              @for (p of b.points; track p.id) {
                <li class="flex gap-3 py-2">
                  <span
                    class="w-9 shrink-0 text-right font-semibold tabular-nums"
                    [class.text-success]="p.points > 0"
                    [class.text-danger]="p.points < 0"
                    >{{ sign(p.points) }}</span
                  >
                  <span class="flex-1">{{ p.reason }}</span>
                  <span class="text-fg-muted tabular-nums">{{ p.awarded_on | date: 'd MMM' }}</span>
                </li>
              }
            </ul>
          }
        </ui-card>
        <ui-card>
          <h2 class="mb-3 text-sm font-semibold text-fg">Incidents</h2>
          @if (!b.incidents.length) {
            <p class="text-sm text-fg-muted">The school hasn't shared any incidents.</p>
          } @else {
            <ul class="flex flex-col gap-4 text-sm">
              @for (i of b.incidents; track i.id) {
                <li [attr.data-testid]="'my-incident-' + i.category">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="font-medium text-fg">{{ cat(i.category) }}</span>
                    <ui-badge [tone]="tone(i.severity)">{{ sev(i.severity) }}</ui-badge>
                    <ui-badge [tone]="i.status === 'open' ? 'warning' : 'success'">{{
                      i.status === 'open' ? 'Being handled' : 'Resolved'
                    }}</ui-badge>
                  </div>
                  <div class="text-xs text-fg-muted">
                    {{ i.occurred_at | date: 'd MMM y' }}
                  </div>
                  <p class="mt-1">{{ i.description }}</p>
                  @for (a of i.actions ?? []; track a.id) {
                    <p class="text-fg-muted">
                      {{ act(a.action) }}
                      @if (a.starts_on) {
                        · {{ a.starts_on | date: 'd MMM' }}
                      }
                      @if (a.details) {
                        — {{ a.details }}
                      }
                    </p>
                  }
                  @if (i.resolution) {
                    <p class="mt-1 text-success">Resolved: {{ i.resolution }}</p>
                  }
                </li>
              }
            </ul>
          }
        </ui-card>
      </div>
    } @else {
      <div class="flex flex-col gap-4">
        <ui-skeleton class="h-24" />
        <ui-skeleton class="h-40" />
      </div>
    }
  `,
})
export class MyBehaviourPage {
  private readonly api = inject(BehaviourApi);
  protected readonly children = signal<Child[] | null>(null);
  protected readonly childId = signal<string | null>(null);
  protected readonly data = signal<Behaviour | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly sign = signed;
  protected readonly tone = severityTone;

  constructor() {
    void this.reload();
    effect(() => {
      const id = this.childId();
      if (id) untracked(() => void this.load(id));
    });
  }

  protected cat(c: string): string {
    return label(CATEGORIES, c);
  }

  protected sev(s: string): string {
    return label(SEVERITIES, s);
  }

  protected act(a: string): string {
    return label(ACTIONS, a);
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
      this.error.set(bError(e));
    }
  }

  private async load(id: string): Promise<void> {
    this.error.set(null);
    this.data.set(null);
    try {
      const b = await firstValueFrom(this.api.myBehaviour(id));
      if (this.childId() === id) this.data.set(b);
    } catch (e) {
      this.error.set(bError(e));
    }
  }
}
