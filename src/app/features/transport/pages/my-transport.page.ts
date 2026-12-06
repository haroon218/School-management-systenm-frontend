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
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { TransportApi } from '../data-access/transport.api';
import {
  DIRECTION,
  VEHICLE_TYPE,
  trError,
  type Child,
  type MyTransport,
  type VehicleType,
} from '../data-access/transport.models';

/** `/transport/my` — a family's transport card: route, stop, times, who to call, and recent boarding. */
@Component({
  selector: 'app-my-transport-page',
  imports: [
    DatePipe,
    FormsModule,
    MoneyPipe,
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
      title="Transport"
      description="Your child's school bus: the stop, the times and who to call."
    >
      @if ((children()?.length ?? 0) > 1) {
        <label class="sr-only" for="mt-child">Child</label>
        <select
          uiSelect
          id="mt-child"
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
        <ui-empty-state icon="circle-alert" title="Couldn't load transport" [description]="err">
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
    } @else if (data(); as t) {
      @if (!t.rides.length) {
        <ui-card>
          <ui-empty-state
            icon="bus"
            title="Not on school transport"
            description="Contact the school office to arrange a seat on a route."
          />
        </ui-card>
      } @else {
        <div class="grid gap-4 lg:grid-cols-2">
          @for (r of t.rides; track r.route_name + r.from_date) {
            <ui-card [attr.data-testid]="'my-ride'">
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="font-semibold text-fg">{{ r.route_name }}</h2>
                <ui-badge>{{ direction(r.direction) }}</ui-badge>
              </div>
              <dl class="mt-3 grid grid-cols-[8rem_1fr] gap-x-3 gap-y-2 text-sm">
                <dt class="text-fg-muted">Stop</dt>
                <dd>
                  {{ r.stop_name }}
                  @if (r.landmark) {
                    <span class="text-fg-muted">· {{ r.landmark }}</span>
                  }
                </dd>
                @if (r.pickup_time && r.direction !== 'drop') {
                  <dt class="text-fg-muted">Pick-up</dt>
                  <dd class="tabular-nums">{{ r.pickup_time }}</dd>
                }
                @if (r.drop_time && r.direction !== 'pickup') {
                  <dt class="text-fg-muted">Drop-off</dt>
                  <dd class="tabular-nums">{{ r.drop_time }}</dd>
                }
                @if (r.vehicle_reg) {
                  <dt class="text-fg-muted">Vehicle</dt>
                  <dd>{{ vehicle(r.vehicle_type) }} {{ r.vehicle_reg }}</dd>
                }
                @if (r.driver_name) {
                  <dt class="text-fg-muted">Driver</dt>
                  <dd>
                    {{ r.driver_name }}
                    @if (r.driver_phone) {
                      ·
                      <a
                        class="text-primary-600 hover:underline"
                        [href]="'tel:' + r.driver_phone"
                        >{{ r.driver_phone }}</a
                      >
                    }
                  </dd>
                }
                @if (r.conductor_name) {
                  <dt class="text-fg-muted">Conductor</dt>
                  <dd>
                    {{ r.conductor_name }}
                    @if (r.conductor_phone) {
                      ·
                      <a
                        class="text-primary-600 hover:underline"
                        [href]="'tel:' + r.conductor_phone"
                        >{{ r.conductor_phone }}</a
                      >
                    }
                  </dd>
                }
                <dt class="text-fg-muted">Monthly fee</dt>
                <dd class="tabular-nums">{{ r.fee_minor | money }}</dd>
                <dt class="text-fg-muted">Since</dt>
                <dd>
                  {{ r.from_date | date: 'd MMM y' }}
                  @if (r.to_date) {
                    <span class="text-fg-muted">until {{ r.to_date | date: 'd MMM y' }}</span>
                  }
                </dd>
              </dl>
            </ui-card>
          }
        </div>
      }

      <ui-card flush class="mt-4 block">
        <h2 class="border-b border-border px-4 py-3 font-semibold text-fg">Recent trips</h2>
        @if (!t.boarding.length) {
          <p class="px-4 py-3 text-sm text-fg-muted">No trips marked yet.</p>
        } @else {
          <ul class="divide-y divide-border">
            @for (b of t.boarding; track b.date + b.direction) {
              <li
                class="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm"
                [attr.data-testid]="'my-trip-' + b.date + '-' + b.direction"
              >
                <span class="w-28 text-fg-muted">{{ b.date | date: 'EEE d MMM' }}</span>
                <span class="w-20">{{ b.direction === 'pickup' ? 'Pick-up' : 'Drop-off' }}</span>
                <span class="flex-1 text-fg-muted">{{ b.route_name }}</span>
                <ui-badge [tone]="b.status === 'boarded' ? 'success' : 'warning'">{{
                  b.status === 'boarded' ? 'On the bus' : 'Not on the bus'
                }}</ui-badge>
              </li>
            }
          </ul>
        }
      </ui-card>
    } @else {
      <div class="grid gap-4 lg:grid-cols-2">
        <ui-skeleton class="h-48" />
        <ui-skeleton class="h-48" />
      </div>
    }
  `,
})
export class MyTransportPage {
  private readonly api = inject(TransportApi);
  protected readonly children = signal<Child[] | null>(null);
  protected readonly childId = signal<string | null>(null);
  protected readonly data = signal<MyTransport | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly direction = (d: keyof typeof DIRECTION) => DIRECTION[d];
  protected readonly vehicle = (t: string) => VEHICLE_TYPE[t as VehicleType] ?? '';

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
      const kids = await firstValueFrom(this.api.myChildren());
      this.children.set(kids);
      if (kids.length) this.childId.set(kids[0].student_id);
    } catch (e) {
      this.error.set(trError(e));
    }
  }

  private async load(id: string): Promise<void> {
    this.error.set(null);
    this.data.set(null);
    try {
      const t = await firstValueFrom(this.api.myTransport(id));
      if (this.childId() === id) this.data.set(t);
    } catch (e) {
      this.error.set(trError(e));
    }
  }
}
