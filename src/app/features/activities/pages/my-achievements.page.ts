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
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ActivitiesApi } from '../data-access/activities.api';
import { aError, type Child } from '../data-access/activities.models';
import { HonoursApi } from '../data-access/honours.api';
import {
  categoryLabel,
  levelLabel,
  levelTone,
  type Achievement,
} from '../data-access/honours.models';

/** `/achievements/my` — a family's view of their child's achievements. */
@Component({
  selector: 'app-my-achievements-page',
  imports: [
    DatePipe,
    FormsModule,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header title="Achievements" description="Prizes and results your child has won.">
      @if ((children()?.length ?? 0) > 1) {
        <label class="sr-only" for="mach-child">Child</label>
        <select
          uiSelect
          id="mach-child"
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
        <ui-empty-state icon="circle-alert" title="Couldn't load achievements" [description]="err">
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
            icon="award"
            title="No achievements yet"
            description="Prizes and results the school records show up here."
          />
        </ui-card>
      } @else {
        <ui-card flush>
          <ul class="divide-y divide-border">
            @for (a of list; track a.id) {
              <li
                class="flex items-start gap-3 px-4 py-3"
                [attr.data-testid]="'my-achievement-' + a.title"
              >
                <ui-icon name="trophy" [size]="18" class="mt-0.5 shrink-0 text-warning" />
                <div class="min-w-0 flex-1">
                  <div class="font-medium text-fg">
                    {{ a.title }}
                    @if (a.position) {
                      <span class="text-fg-muted">· {{ a.position }}</span>
                    }
                  </div>
                  <div class="text-sm text-fg-muted">
                    {{ a.achieved_on | date: 'd MMM y' }} · {{ catLabel(a.category) }} ·
                    {{ a.year_name }}
                  </div>
                  @if (a.description) {
                    <p class="mt-1 text-sm text-fg">{{ a.description }}</p>
                  }
                </div>
                <ui-badge [tone]="tone(a.level)">{{ lvlLabel(a.level) }}</ui-badge>
              </li>
            }
          </ul>
        </ui-card>
      }
    } @else {
      <ui-card><ui-skeleton class="h-32" /></ui-card>
    }
  `,
})
export class MyAchievementsPage {
  private readonly activities = inject(ActivitiesApi);
  private readonly api = inject(HonoursApi);
  protected readonly children = signal<Child[] | null>(null);
  protected readonly childId = signal<string | null>(null);
  protected readonly items = signal<Achievement[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly lvlLabel = levelLabel;
  protected readonly catLabel = categoryLabel;
  protected readonly tone = levelTone;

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
    try {
      const list = await firstValueFrom(this.api.mine(id));
      if (this.childId() === id) this.items.set(list);
    } catch (e) {
      this.error.set(aError(e));
    }
  }
}
