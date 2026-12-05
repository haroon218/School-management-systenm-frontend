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
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DialogService } from '../../../shared/ui/dialog/dialog';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { AchievementDrawer, type AchievementFormData } from '../components/achievement.drawer';
import { aError } from '../data-access/activities.models';
import { ACHIEVEMENTS, HONOURS_VIEW } from '../data-access/activities.perms';
import { EventsApi } from '../data-access/events.api';
import { HonoursApi } from '../data-access/honours.api';
import {
  CATEGORIES,
  LEVELS,
  categoryLabel,
  levelLabel,
  levelTone,
  type Achievement,
} from '../data-access/honours.models';

/** `/achievements` — awards, prizes and competition results of the year. */
@Component({
  selector: 'app-achievements-page',
  imports: [
    DatePipe,
    FormsModule,
    HasPermissionDirective,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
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
      title="Achievements"
      description="Awards, prizes and competition results. Marked ones print on report cards."
    >
      <a
        uiButton
        variant="outline"
        icon="award"
        routerLink="/house-points"
        *hasPermission="viewPerm"
      >
        House points
      </a>
      <button uiButton icon="plus" *hasPermission="managePerm" (click)="open()">
        Record achievement
      </button>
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
          aria-label="Search achievements"
          placeholder="Student or achievement"
          [ngModel]="q()"
          (ngModelChange)="typed($event)"
        />
      </div>
      <label class="sr-only" for="ach-level">Level</label>
      <select
        uiSelect
        id="ach-level"
        class="w-40"
        [ngModel]="level()"
        (ngModelChange)="level.set($event)"
      >
        <option value="">Any level</option>
        @for (l of levels; track l[0]) {
          <option [value]="l[0]">{{ l[1] }}</option>
        }
      </select>
      <label class="sr-only" for="ach-category">Category</label>
      <select
        uiSelect
        id="ach-category"
        class="w-40"
        [ngModel]="category()"
        (ngModelChange)="category.set($event)"
      >
        <option value="">Any category</option>
        @for (c of categories; track c[0]) {
          <option [value]="c[0]">{{ c[1] }}</option>
        }
      </select>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load achievements" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (items() === null) {
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    } @else if (!items()!.length) {
      <ui-card>
        <ui-empty-state
          icon="award"
          title="No achievements"
          [description]="
            q() || level() || category()
              ? 'Nothing matches your filters.'
              : 'Record prizes and results as students win them.'
          "
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <ul class="divide-y divide-border">
          @for (a of items(); track a.id) {
            <li
              class="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3"
              [attr.data-testid]="'achievement-' + a.title"
            >
              <ui-icon name="trophy" [size]="18" class="shrink-0 text-warning" />
              <div class="min-w-0 flex-1">
                <div class="font-medium text-fg">
                  {{ a.title }}
                  @if (a.position) {
                    <span class="text-fg-muted">· {{ a.position }}</span>
                  }
                </div>
                <div class="text-sm text-fg-muted">
                  <a class="hover:underline" [routerLink]="['/students', a.student_id]">{{
                    a.student_name
                  }}</a>
                  · {{ a.achieved_on | date: 'd MMM y' }} · {{ catLabel(a.category) }}
                  @if (a.event_title) {
                    · {{ a.event_title }}
                  }
                </div>
              </div>
              <div class="flex items-center gap-2">
                @if (!a.show_on_report) {
                  <ui-badge>Not on report</ui-badge>
                }
                <ui-badge [tone]="tone(a.level)">{{ lvlLabel(a.level) }}</ui-badge>
                <ng-container *hasPermission="managePerm">
                  <button
                    uiButton
                    variant="ghost"
                    size="sm"
                    icon="pencil"
                    [attr.aria-label]="'Edit ' + a.title"
                    (click)="open(a)"
                  ></button>
                  <button
                    uiButton
                    variant="ghost"
                    size="sm"
                    icon="trash"
                    [attr.aria-label]="'Delete ' + a.title"
                    (click)="remove(a)"
                  ></button>
                </ng-container>
              </div>
            </li>
          }
        </ul>
      </ui-card>
    }
  `,
})
export class AchievementsPage implements OnDestroy {
  private readonly api = inject(HonoursApi);
  private readonly events = inject(EventsApi);
  private readonly tenant = inject(TenantContext);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly managePerm = ACHIEVEMENTS;
  protected readonly viewPerm = HONOURS_VIEW;
  protected readonly levels = LEVELS;
  protected readonly categories = CATEGORIES;
  protected readonly lvlLabel = levelLabel;
  protected readonly catLabel = categoryLabel;
  protected readonly tone = levelTone;
  protected readonly q = signal('');
  protected readonly level = signal('');
  protected readonly category = signal('');
  protected readonly items = signal<Achievement[] | null>(null);
  protected readonly error = signal<string | null>(null);
  private timer?: ReturnType<typeof setTimeout>;
  private seq = 0;

  constructor() {
    effect(() => {
      this.q();
      this.level();
      this.category();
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
        this.api.achievements(
          {
            q: this.q() || undefined,
            level: this.level() || undefined,
            category: this.category() || undefined,
          },
          this.tenant.academicYearId(),
        ),
      );
      if (mine === this.seq) this.items.set(list);
    } catch (e) {
      if (mine === this.seq) this.error.set(aError(e));
    }
  }

  protected async open(a?: Achievement): Promise<void> {
    const yearId = this.tenant.academicYearId();
    // Events are optional context; the drawer works without them.
    const events = await firstValueFrom(
      this.events.list({ when: 'all', type: '', status: '', q: '', mine: false }, yearId),
    ).catch(() => []);
    this.drawer
      .open<Achievement, AchievementFormData>(AchievementDrawer, {
        yearId,
        achievement: a,
        events: events
          .filter((e) => e.status !== 'cancelled')
          .map((e) => ({ id: e.id, title: e.title })),
        save: (input, title) =>
          firstValueFrom(a ? this.api.update(a.id, input, title) : this.api.create(input, title)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.toast.success(a ? 'Achievement saved' : 'Achievement recorded', saved.title);
        void this.load();
      });
  }

  protected async remove(a: Achievement): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `Delete ${a.title}?`,
      message: `It is removed from ${a.student_name}'s record and report card.`,
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.remove(a.id));
      this.toast.success('Achievement deleted');
      void this.load();
    } catch (e) {
      this.toast.error('Couldn’t delete it', aError(e));
    }
  }
}
