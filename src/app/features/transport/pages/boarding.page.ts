import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { TransportNav } from '../components/transport-nav';
import { TransportApi } from '../data-access/transport.api';
import {
  trError,
  type Boarding,
  type BoardStatus,
  type Route,
  type TripDirection,
} from '../data-access/transport.models';

/** `/transport/boarding?route=` — who got on the bus, per route, day and direction. */
@Component({
  selector: 'app-boarding-page',
  imports: [
    DatePipe,
    FormsModule,
    TransportNav,
    UiButton,
    UiCard,
    UiDatePicker,
    UiEmptyState,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Boarding"
      description="Mark who boarded each trip. Parents see the last two weeks."
      [breadcrumbs]="[{ label: 'Transport', link: '/transport/routes' }, { label: 'Boarding' }]"
    />
    <app-transport-nav />

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <label class="sr-only" for="bd-route">Route</label>
      <select
        uiSelect
        id="bd-route"
        class="w-60"
        [ngModel]="routeId()"
        (ngModelChange)="routeId.set($event)"
      >
        <option [ngValue]="null" disabled>Choose a route</option>
        @for (r of routes(); track r.id) {
          <option [ngValue]="r.id">{{ r.name }}</option>
        }
      </select>
      <label class="sr-only" for="bd-date">Date</label>
      <ui-date-picker
        id="bd-date"
        class="w-40"
        [max]="today"
        [ngModel]="day()"
        (ngModelChange)="day.set($event)"
      />
      <div class="inline-flex rounded-md border border-border p-0.5" role="group" aria-label="Trip">
        @for (d of dirs; track d[0]) {
          <button
            type="button"
            [attr.aria-pressed]="direction() === d[0]"
            [class]="
              'rounded px-3 py-1.5 text-sm font-medium ' +
              (direction() === d[0] ? 'bg-primary-600 text-white' : 'text-fg-muted hover:text-fg')
            "
            (click)="direction.set(d[0])"
          >
            {{ d[1] }}
          </button>
        }
      </div>
    </div>

    @if (routesError(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load routes" [description]="err">
          <button uiButton variant="outline" (click)="loadRoutes()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (routesLoaded() && !routes().length) {
      <ui-card>
        <ui-empty-state
          icon="bus"
          title="No routes this year"
          description="Routes and their riders appear here once they're set up."
        />
      </ui-card>
    } @else if (!routeId()) {
      <ui-card>
        <ui-empty-state
          icon="bus"
          title="Choose a route"
          description="Pick a route, the day and the trip to mark."
        />
      </ui-card>
    } @else if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the trip" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (trip() === null) {
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    } @else if (!trip()!.entries.length) {
      <ui-card>
        <ui-empty-state
          icon="users"
          title="Nobody rides this trip"
          description="No student on this route rides in this direction that day."
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <div
          class="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3"
        >
          <p class="text-sm text-fg-muted">
            @if (trip()!.marked) {
              Marked {{ trip()!.marked_at | date: 'd MMM, h:mm a'
              }}{{ trip()!.marked_by_name ? ' by ' + trip()!.marked_by_name : '' }}
            } @else {
              Not marked yet
            }
            · {{ count('boarded') }} boarded · {{ count('absent') }} absent
          </p>
          <button uiButton size="sm" variant="outline" icon="check" (click)="all('boarded')">
            All boarded
          </button>
        </div>
        <ul class="divide-y divide-border">
          @for (e of trip()!.entries; track e.student_id) {
            <li
              class="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              [attr.data-testid]="'board-' + e.student_name"
            >
              <div>
                <div class="font-medium text-fg">{{ e.student_name }}</div>
                <div class="text-xs text-fg-muted">
                  {{ e.admission_no }} · {{ e.class_name }} · {{ e.stop_name
                  }}{{ e.stop_time ? ' ' + e.stop_time : '' }}
                </div>
              </div>
              <div
                class="inline-flex rounded-md border border-border p-0.5"
                role="group"
                [attr.aria-label]="e.student_name"
              >
                @for (s of statuses; track s[0]) {
                  <button
                    type="button"
                    [attr.aria-pressed]="marks()[e.student_id] === s[0]"
                    [class]="
                      'rounded px-3 py-1 text-sm font-medium ' +
                      (marks()[e.student_id] === s[0]
                        ? s[0] === 'boarded'
                          ? 'bg-success text-white'
                          : 'bg-danger text-white'
                        : 'text-fg-muted hover:text-fg')
                    "
                    (click)="set(e.student_id, s[0])"
                  >
                    {{ s[1] }}
                  </button>
                }
              </div>
            </li>
          }
        </ul>
        <div class="flex justify-end border-t border-border px-4 py-3">
          <button uiButton [loading]="saving()" [disabled]="!pending()" (click)="save()">
            Save boarding
          </button>
        </div>
      </ui-card>
    }
  `,
})
export class BoardingPage {
  /** Route preselected from `?route=`. */
  readonly route = input<string>();
  private readonly api = inject(TransportApi);
  private readonly ctx = inject(TenantContext);
  private readonly toast = inject(ToastService);
  protected readonly today = todayIso();
  protected readonly dirs: [TripDirection, string][] = [
    ['pickup', 'Pick-up'],
    ['drop', 'Drop'],
  ];
  protected readonly statuses: [BoardStatus, string][] = [
    ['boarded', 'Boarded'],
    ['absent', 'Absent'],
  ];
  protected readonly routes = signal<Route[]>([]);
  protected readonly routesLoaded = signal(false);
  protected readonly routesError = signal<string | null>(null);
  protected readonly routeId = signal<string | null>(null);
  protected readonly day = signal(this.today);
  protected readonly direction = signal<TripDirection>(
    new Date().getHours() >= 12 ? 'drop' : 'pickup',
  );
  protected readonly trip = signal<Boarding | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly marks = signal<Record<string, BoardStatus>>({});
  protected readonly saving = signal(false);
  protected readonly pending = computed(() => Object.keys(this.marks()).length > 0);
  private run = 0;

  constructor() {
    effect(() => {
      if (this.ctx.academicYearId()) void this.loadRoutes();
    });
    effect(() => {
      this.routeId();
      this.day();
      this.direction();
      untracked(() => void this.load());
    });
  }

  async loadRoutes(): Promise<void> {
    const year = this.ctx.academicYearId();
    if (!year) return;
    this.routesError.set(null);
    try {
      const list = (await firstValueFrom(this.api.routes(year))).filter(
        (r) => r.riders > 0 || r.status === 'active',
      );
      this.routes.set(list);
      const want = this.route();
      if (want && list.some((r) => r.id === want)) this.routeId.set(want);
      else if (!this.routeId() && list.length === 1) this.routeId.set(list[0].id);
    } catch (e) {
      this.routesError.set(trError(e));
    } finally {
      this.routesLoaded.set(true);
    }
  }

  async load(): Promise<void> {
    const id = this.routeId();
    if (!id || !this.day()) return;
    const run = ++this.run;
    this.error.set(null);
    this.trip.set(null);
    try {
      const t = await firstValueFrom(this.api.boarding(id, this.day(), this.direction()));
      if (run !== this.run) return;
      this.trip.set(t);
      this.marks.set(
        Object.fromEntries(t.entries.filter((e) => e.status).map((e) => [e.student_id, e.status!])),
      );
    } catch (e) {
      if (run === this.run) this.error.set(trError(e));
    }
  }

  protected count(s: BoardStatus): number {
    return Object.values(this.marks()).filter((m) => m === s).length;
  }

  protected set(id: string, s: BoardStatus): void {
    this.marks.update((m) => ({ ...m, [id]: s }));
  }

  protected all(s: BoardStatus): void {
    const t = this.trip();
    if (t) this.marks.set(Object.fromEntries(t.entries.map((e) => [e.student_id, s])));
  }

  protected async save(): Promise<void> {
    const id = this.routeId();
    if (!id || this.saving()) return;
    this.saving.set(true);
    try {
      const t = await firstValueFrom(
        this.api.markBoarding(id, {
          date: this.day(),
          direction: this.direction(),
          records: Object.entries(this.marks()).map(([student_id, status]) => ({
            student_id,
            status,
          })),
        }),
      );
      this.trip.set(t);
      this.toast.success('Boarding saved', `${t.boarded} boarded · ${t.absent} absent`);
    } catch (e) {
      this.toast.error('Couldn’t save boarding', trError(e));
    } finally {
      this.saving.set(false);
    }
  }
}
