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
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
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
import { ActivityDrawer, type ActivityFormData } from '../components/activity.drawer';
import { ActivitiesApi } from '../data-access/activities.api';
import {
  TYPES,
  aError,
  scheduleText,
  typeLabel,
  type Activity,
} from '../data-access/activities.models';
import { MANAGE } from '../data-access/activities.perms';

/** `/activities` — the clubs, teams and societies for the year. */
@Component({
  selector: 'app-activities-page',
  imports: [
    FormsModule,
    HasPermissionDirective,
    MoneyPipe,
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
      title="Activities"
      description="Clubs, sports teams and societies, who runs them and who has joined."
    >
      <button uiButton icon="plus" *hasPermission="managePerm" (click)="create()">
        New activity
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
          aria-label="Search activities"
          placeholder="Activity or teacher"
          [ngModel]="q()"
          (ngModelChange)="typed($event)"
        />
      </div>
      <label class="sr-only" for="ac-type-filter">Type</label>
      <select
        uiSelect
        id="ac-type-filter"
        class="w-36"
        [ngModel]="type()"
        (ngModelChange)="type.set($event)"
      >
        <option value="">Any type</option>
        @for (t of types; track t[0]) {
          <option [value]="t[0]">{{ t[1] }}</option>
        }
      </select>
      <label class="flex items-center gap-2 text-sm text-fg-muted">
        <input type="checkbox" uiCheckbox [ngModel]="mine()" (ngModelChange)="mine.set($event)" />
        Mine
      </label>
      <label class="flex items-center gap-2 text-sm text-fg-muted">
        <input
          type="checkbox"
          uiCheckbox
          [ngModel]="archived()"
          (ngModelChange)="archived.set($event)"
        />
        Show archived
      </label>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load activities" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (items() === null) {
      <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <ui-skeleton class="h-36" />
        <ui-skeleton class="h-36" />
        <ui-skeleton class="h-36" />
      </div>
    } @else if (!items()!.length) {
      <ui-card>
        <ui-empty-state
          icon="trophy"
          title="No activities"
          [description]="
            q() || type() || mine()
              ? 'Nothing matches your filters.'
              : 'Add the clubs and teams students can join.'
          "
        />
      </ui-card>
    } @else {
      <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        @for (a of items(); track a.id) {
          <a
            class="block rounded-xl focus-visible:outline-2 focus-visible:outline-primary-600"
            [routerLink]="['/activities', a.id]"
            [attr.data-testid]="'activity-' + a.name"
          >
            <ui-card class="h-full transition-colors hover:border-primary-600">
              <div class="mb-2 flex items-start justify-between gap-2">
                <h2 class="font-semibold text-fg">{{ a.name }}</h2>
                <div class="flex gap-1">
                  <ui-badge>{{ label(a.type) }}</ui-badge>
                  @if (a.status === 'archived') {
                    <ui-badge tone="warning">Archived</ui-badge>
                  }
                </div>
              </div>
              <dl class="flex flex-col gap-1 text-sm text-fg-muted">
                @if (a.incharge_name) {
                  <div>
                    <dt class="sr-only">In charge</dt>
                    <dd>{{ a.incharge_name }}</dd>
                  </div>
                }
                @if (a.schedule.length) {
                  <div>
                    <dt class="sr-only">Meets</dt>
                    <dd>{{ when(a) }}</dd>
                  </div>
                }
                <div class="flex gap-3 tabular-nums">
                  <dt class="sr-only">Members</dt>
                  <dd>
                    {{ a.member_count }}{{ a.capacity !== null ? ' / ' + a.capacity : '' }}
                    members
                  </dd>
                  @if (a.fee_minor) {
                    <dd>{{ a.fee_minor | money }}</dd>
                  }
                </div>
              </dl>
            </ui-card>
          </a>
        }
      </div>
    }
  `,
})
export class ActivitiesPage implements OnDestroy {
  private readonly api = inject(ActivitiesApi);
  private readonly tenant = inject(TenantContext);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly managePerm = MANAGE;
  protected readonly types = TYPES;
  protected readonly label = typeLabel;
  protected readonly q = signal('');
  protected readonly type = signal('');
  protected readonly mine = signal(false);
  protected readonly archived = signal(false);
  protected readonly items = signal<Activity[] | null>(null);
  protected readonly error = signal<string | null>(null);
  private timer?: ReturnType<typeof setTimeout>;
  private seq = 0;

  constructor() {
    effect(() => {
      this.q();
      this.type();
      this.mine();
      this.archived();
      this.tenant.academicYearId();
      untracked(() => void this.load());
    });
  }

  ngOnDestroy(): void {
    clearTimeout(this.timer);
  }

  protected when(a: Activity): string {
    return scheduleText(a.schedule);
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
          { q: this.q(), type: this.type(), mine: this.mine(), archived: this.archived() },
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
      .open<Activity, ActivityFormData>(ActivityDrawer, {
        yearId: this.tenant.academicYearId(),
        save: (input) => firstValueFrom(this.api.create(input)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.toast.success('Activity created', saved.name);
        void this.router.navigate(['/activities', saved.id]);
      });
  }
}
