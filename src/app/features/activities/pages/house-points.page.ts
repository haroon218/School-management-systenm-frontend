import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DialogService } from '../../../shared/ui/dialog/dialog';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { AwardDrawer, type AwardFormData } from '../components/award.drawer';
import { aError } from '../data-access/activities.models';
import { HOUSES } from '../data-access/activities.perms';
import { HonoursApi } from '../data-access/honours.api';
import { houseSwatch, type HousePoints, type HouseStanding } from '../data-access/honours.models';

/** `/house-points` — the house cup: standings and the points log. */
@Component({
  selector: 'app-house-points-page',
  imports: [
    DatePipe,
    FormsModule,
    HasPermissionDirective,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header title="House points" description="The house cup standings for the year.">
      @if (standings()?.length) {
        <button uiButton icon="plus" *hasPermission="awardPerm" (click)="award()">
          Award points
        </button>
      }
    </ui-page-header>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load house points" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!yearId()) {
      <ui-card>
        <ui-empty-state
          icon="calendar"
          title="Choose an academic year"
          description="Pick a year from the top bar to see its standings."
        />
      </ui-card>
    } @else if (standings() === null) {
      <div class="mb-6 grid gap-4 sm:grid-cols-3">
        <ui-skeleton class="h-28" />
        <ui-skeleton class="h-28" />
        <ui-skeleton class="h-28" />
      </div>
    } @else if (!standings()!.length) {
      <ui-card>
        <ui-empty-state
          icon="shield"
          title="No houses yet"
          description="Set up houses under Academics, then award points here."
        />
      </ui-card>
    } @else {
      <ol class="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Standings">
        @for (h of standings(); track h.house_id) {
          <li [attr.data-testid]="'house-' + h.name">
            <ui-card>
              <div class="flex items-center gap-2">
                <span
                  class="size-3 rounded-full"
                  [class]="swatch(h.color)"
                  aria-hidden="true"
                ></span>
                <span class="font-medium text-fg">{{ h.name }}</span>
                <span class="ml-auto text-xs text-fg-muted">#{{ h.rank }}</span>
              </div>
              <div class="mt-2 text-3xl font-semibold text-fg tabular-nums">{{ h.points }}</div>
              <div class="text-xs text-fg-muted">
                points · {{ h.students }} {{ h.students === 1 ? 'student' : 'students' }}
              </div>
              <div class="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                <div
                  class="h-full rounded-full"
                  [class]="swatch(h.color)"
                  [style.width.%]="share(h)"
                ></div>
              </div>
            </ui-card>
          </li>
        }
      </ol>

      <div class="mb-3 flex items-center justify-between gap-3">
        <h2 class="text-base font-semibold text-fg">Recent points</h2>
        <label class="sr-only" for="hp-house">House</label>
        <select
          uiSelect
          id="hp-house"
          class="w-44"
          [ngModel]="house()"
          (ngModelChange)="house.set($event)"
        >
          <option value="">All houses</option>
          @for (h of standings(); track h.house_id) {
            <option [value]="h.house_id">{{ h.name }}</option>
          }
        </select>
      </div>
      @if (log() === null) {
        <ui-card><ui-skeleton class="h-32" /></ui-card>
      } @else if (!log()!.length) {
        <ui-card>
          <ui-empty-state
            icon="award"
            title="No points yet"
            description="Awarded points show up here."
          />
        </ui-card>
      } @else {
        <ui-card flush>
          <ul class="divide-y divide-border">
            @for (p of log(); track p.id) {
              <li
                class="flex items-center gap-3 px-4 py-3"
                [attr.data-testid]="'points-' + p.reason"
              >
                <span
                  class="size-2.5 shrink-0 rounded-full"
                  [class]="swatch(p.color)"
                  aria-hidden="true"
                ></span>
                <div class="min-w-0 flex-1">
                  <div class="text-sm text-fg">
                    <span class="font-medium">{{ p.house_name }}</span> · {{ p.reason }}
                    @if (p.student_name) {
                      <span class="text-fg-muted">({{ p.student_name }})</span>
                    }
                  </div>
                  <div class="text-xs text-fg-muted">
                    {{ p.awarded_on | date: 'd MMM' }}
                    @if (p.awarded_by_name) {
                      · {{ p.awarded_by_name }}
                    }
                  </div>
                </div>
                <span
                  class="font-semibold tabular-nums"
                  [class.text-success]="p.points > 0"
                  [class.text-danger]="p.points < 0"
                  >{{ p.points > 0 ? '+' : '' }}{{ p.points }}</span
                >
                @if (p.can_remove) {
                  <button
                    uiButton
                    variant="ghost"
                    size="sm"
                    icon="rotate-ccw"
                    [attr.aria-label]="'Take back ' + p.reason"
                    (click)="takeBack(p)"
                  ></button>
                }
              </li>
            }
          </ul>
        </ui-card>
      }
    }
  `,
})
export class HousePointsPage {
  private readonly api = inject(HonoursApi);
  private readonly tenant = inject(TenantContext);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly awardPerm = HOUSES;
  protected readonly swatch = houseSwatch;
  protected readonly yearId = this.tenant.academicYearId;
  protected readonly house = signal('');
  protected readonly standings = signal<HouseStanding[] | null>(null);
  protected readonly log = signal<HousePoints[] | null>(null);
  protected readonly error = signal<string | null>(null);
  private readonly top = computed(() =>
    Math.max(1, ...(this.standings() ?? []).map((h) => h.points)),
  );
  private seq = 0;

  constructor() {
    effect(() => {
      this.yearId();
      untracked(() => void this.load());
    });
    effect(() => {
      this.house();
      untracked(() => void this.loadLog());
    });
  }

  protected share(h: HouseStanding): number {
    return Math.max(0, Math.round((h.points / this.top()) * 100));
  }

  async load(): Promise<void> {
    const y = this.yearId();
    const mine = ++this.seq;
    this.error.set(null);
    this.standings.set(null);
    if (!y) return;
    try {
      const list = await firstValueFrom(this.api.standings(y));
      if (mine === this.seq) this.standings.set(list);
      await this.loadLog();
    } catch (e) {
      if (mine === this.seq) this.error.set(aError(e));
    }
  }

  private async loadLog(): Promise<void> {
    const y = this.yearId();
    if (!y) return;
    const house = this.house();
    this.log.set(null);
    try {
      const list = await firstValueFrom(this.api.log(y, house || undefined));
      if (house === this.house()) this.log.set(list);
    } catch (e) {
      this.error.set(aError(e));
    }
  }

  protected award(): void {
    this.drawer
      .open<boolean, AwardFormData>(AwardDrawer, {
        yearId: this.yearId()!,
        houses: this.standings() ?? [],
        houseId: this.house() || undefined,
        save: (input) => firstValueFrom(this.api.award(input)),
      })
      .closed.subscribe((ok) => {
        if (!ok) return;
        this.toast.success('Points awarded');
        void this.load();
      });
  }

  protected async takeBack(p: HousePoints): Promise<void> {
    const ok = await this.dialog.confirm({
      title: 'Take back these points?',
      message: `${p.points} points to ${p.house_name} for “${p.reason}” are removed.`,
      confirmText: 'Take back',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.removePoints(p.id));
      this.toast.success('Points taken back');
      void this.load();
    } catch (e) {
      this.toast.error('Couldn’t take them back', aError(e));
    }
  }
}
