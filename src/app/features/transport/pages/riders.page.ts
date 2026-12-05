import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiCheckbox, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { AssignDrawer, type AssignFormData } from '../components/assign.drawer';
import { TransportNav } from '../components/transport-nav';
import { TransportApi } from '../data-access/transport.api';
import { DIRECTION, trError, type Assignment, type Route } from '../data-access/transport.models';
import { ASSIGN } from '../data-access/transport.perms';

/** `/transport/riders` — every student with transport this year, by route and stop. */
@Component({
  selector: 'app-riders-page',
  imports: [
    DatePipe,
    FormsModule,
    HasPermissionDirective,
    MoneyPipe,
    RouterLink,
    TransportNav,
    UiBadge,
    UiButton,
    UiCard,
    UiCheckbox,
    UiEmptyState,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Riders"
      description="Students on transport this year, with their stop and monthly fee."
      [breadcrumbs]="[{ label: 'Transport', link: '/transport/routes' }, { label: 'Riders' }]"
    >
      <button
        uiButton
        icon="plus"
        *hasPermission="assignPerm"
        [disabled]="!routes().length"
        (click)="assign()"
      >
        Assign student
      </button>
    </ui-page-header>
    <app-transport-nav />

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <label class="sr-only" for="rd-q">Search riders</label>
      <input
        uiInput
        id="rd-q"
        type="search"
        class="w-64"
        placeholder="Name or admission no."
        [ngModel]="q()"
        (ngModelChange)="q.set($event)"
      />
      <label class="sr-only" for="rd-route">Route</label>
      <select
        uiSelect
        id="rd-route"
        class="w-56"
        [ngModel]="routeId()"
        (ngModelChange)="routeId.set($event)"
      >
        <option value="">All routes</option>
        @for (r of routes(); track r.id) {
          <option [value]="r.id">{{ r.name }}</option>
        }
      </select>
      <label class="flex items-center gap-2 text-sm text-fg-muted">
        <input
          type="checkbox"
          uiCheckbox
          [ngModel]="showEnded()"
          (ngModelChange)="showEnded.set($event)"
        />
        Show ended rides
      </label>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load riders" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (items() === null) {
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    } @else if (!shown().length) {
      <ui-card>
        <ui-empty-state
          icon="users"
          [title]="items()!.length ? 'No riders match' : 'No riders yet'"
          [description]="
            items()!.length
              ? 'Try another name or route.'
              : 'Assign students to a route and stop; the stop’s fee goes on their invoices.'
          "
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-border text-left text-xs text-fg-muted">
                <th class="px-4 py-2.5 font-medium">Student</th>
                <th class="px-4 py-2.5 font-medium">Route · stop</th>
                <th class="px-4 py-2.5 font-medium">Rides</th>
                <th class="px-4 py-2.5 font-medium">Period</th>
                <th class="px-4 py-2.5 text-right font-medium">Monthly fee</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (a of shown(); track a.id) {
                <tr [attr.data-testid]="'ride-' + a.student_name">
                  <td class="px-4 py-3">
                    <div class="font-medium text-fg">{{ a.student_name }}</div>
                    <div class="text-xs text-fg-muted">
                      {{ a.admission_no }} · {{ a.class_name }}
                    </div>
                  </td>
                  <td class="px-4 py-3">
                    <a
                      [routerLink]="['/transport/routes', a.route_id]"
                      class="text-fg hover:underline"
                      >{{ a.route_name }}</a
                    >
                    <div class="text-xs text-fg-muted">
                      {{ a.stop_name }}{{ a.pickup_time ? ' · ' + a.pickup_time : '' }}
                    </div>
                  </td>
                  <td class="px-4 py-3">{{ dir[a.direction] }}</td>
                  <td class="px-4 py-3">
                    {{ a.from_date | date: 'd MMM' }} –
                    {{ a.to_date ? (a.to_date | date: 'd MMM y') : 'open' }}
                    @if (!a.active) {
                      <ui-badge
                        class="ml-1"
                        [tone]="a.to_date && a.to_date < today ? 'neutral' : 'info'"
                        >{{ a.to_date && a.to_date < today ? 'Ended' : 'Upcoming' }}</ui-badge
                      >
                    }
                  </td>
                  <td class="px-4 py-3 text-right tabular-nums">{{ a.fee_minor | money }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <p class="border-t border-border px-4 py-2.5 text-xs text-fg-muted">
          {{ activeCount() }} riding today · change or stop a ride from its route.
        </p>
      </ui-card>
    }
  `,
})
export class RidersPage {
  private readonly api = inject(TransportApi);
  private readonly ctx = inject(TenantContext);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  protected readonly assignPerm = ASSIGN;
  protected readonly dir = DIRECTION;
  protected readonly today = todayIso();
  protected readonly items = signal<Assignment[] | null>(null);
  protected readonly routes = signal<Route[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly q = signal('');
  protected readonly routeId = signal('');
  protected readonly showEnded = signal(false);
  protected readonly shown = computed(() => {
    const q = this.q().trim().toLowerCase();
    return (this.items() ?? []).filter(
      (a) =>
        (this.showEnded() || !a.to_date || a.to_date >= this.today) &&
        (!this.routeId() || a.route_id === this.routeId()) &&
        (!q ||
          a.student_name.toLowerCase().includes(q) ||
          a.admission_no.toLowerCase().includes(q)),
    );
  });
  protected readonly activeCount = computed(
    () => (this.items() ?? []).filter((a) => a.active).length,
  );

  constructor() {
    effect(() => {
      if (this.ctx.academicYearId()) void this.load();
    });
  }

  async load(): Promise<void> {
    const year = this.ctx.academicYearId();
    if (!year) return;
    this.error.set(null);
    this.items.set(null);
    try {
      const [items, routes] = await Promise.all([
        firstValueFrom(this.api.assignments({ academic_year_id: year })),
        firstValueFrom(this.api.routes(year)),
      ]);
      this.items.set(items);
      this.routes.set(routes);
    } catch (e) {
      this.error.set(trError(e));
    }
  }

  protected assign(): void {
    const year = this.ctx.academicYearId();
    if (!year) return;
    this.drawer
      .open<Assignment, AssignFormData>(
        AssignDrawer,
        {
          routes: this.routes().filter((r) => r.status === 'active'),
          routeId: this.routeId() || undefined,
          academicYearId: year,
          from: this.today,
          save: (input) => firstValueFrom(this.api.assign(input)),
        },
        '32rem',
      )
      .closed.subscribe((a) => {
        if (!a) return;
        this.toast.success('Transport assigned', `${a.student_name} · ${a.route_name}`);
        void this.load();
      });
  }
}
