import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { DialogService } from '../../../shared/ui/dialog/dialog';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { UiTabs, type TabItem } from '../../../shared/ui/tabs/tabs';
import { ToastService } from '../../../shared/ui/toast/toast';
import { AssignDrawer, type AssignFormData } from '../components/assign.drawer';
import { EndRideDrawer, type EndRideData } from '../components/end-ride.drawer';
import { RouteDrawer, type RouteFormData } from '../components/route.drawer';
import { StopDrawer, type StopFormData } from '../components/stop.drawer';
import { TransportApi } from '../data-access/transport.api';
import {
  DIRECTION,
  mapLink,
  trError,
  type Assignment,
  type Route,
  type Stop,
} from '../data-access/transport.models';
import { ASSIGN, BOARD, MANAGE, RIDERS } from '../data-access/transport.perms';

/** `/transport/routes/:id` — a route's stops (ordered, with times and fees) and its riders. */
@Component({
  selector: 'app-route-page',
  imports: [
    DatePipe,
    HasPermissionDirective,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSkeleton,
    UiTabs,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (error(); as err) {
      <ui-page-header title="Route" [breadcrumbs]="crumbs()" />
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the route" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (route(); as r) {
      <ui-page-header [title]="r.name" [description]="summary(r)" [breadcrumbs]="crumbs()">
        <a
          uiButton
          variant="outline"
          icon="user-check"
          *hasPermission="boardPerm"
          [routerLink]="['/transport/boarding']"
          [queryParams]="{ route: r.id }"
        >
          Boarding
        </a>
        <button
          uiButton
          variant="outline"
          icon="pencil"
          *hasPermission="managePerm"
          (click)="edit(r)"
        >
          Edit
        </button>
        <button
          uiButton
          variant="ghost"
          icon="trash"
          *hasPermission="managePerm"
          aria-label="Delete route"
          (click)="remove(r)"
        ></button>
      </ui-page-header>

      <ui-tabs class="mb-4" [tabs]="tabs()" [(active)]="tab" />

      @if (tab() === 'stops') {
        @if (!r.stops?.length) {
          <ui-card>
            <ui-empty-state
              icon="bus"
              title="No stops yet"
              description="Add the pick-up points in the order the vehicle reaches them."
            >
              <button uiButton icon="plus" *hasPermission="managePerm" (click)="addStop(r)">
                Add stop
              </button>
            </ui-empty-state>
          </ui-card>
        } @else {
          <ui-card flush>
            <div class="flex items-center justify-between border-b border-border px-4 py-3">
              <h2 class="text-sm font-semibold text-fg">Stops in order</h2>
              <button
                uiButton
                size="sm"
                variant="outline"
                icon="plus"
                *hasPermission="managePerm"
                (click)="addStop(r)"
              >
                Add stop
              </button>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-sm">
                <thead>
                  <tr class="border-b border-border text-left text-xs text-fg-muted">
                    <th class="w-10 px-4 py-2.5 font-medium">#</th>
                    <th class="px-4 py-2.5 font-medium">Stop</th>
                    <th class="px-4 py-2.5 font-medium">Pick-up</th>
                    <th class="px-4 py-2.5 font-medium">Drop</th>
                    <th class="px-4 py-2.5 text-right font-medium">Monthly fee</th>
                    <th class="px-4 py-2.5"><span class="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-border">
                  @for (s of r.stops; track s.id; let i = $index, last = $last) {
                    <tr [attr.data-testid]="'stop-' + s.name">
                      <td class="px-4 py-3 text-fg-muted tabular-nums">{{ i + 1 }}</td>
                      <td class="px-4 py-3">
                        <div class="font-medium text-fg">{{ s.name }}</div>
                        <div class="flex gap-2 text-xs text-fg-muted">
                          @if (s.landmark) {
                            <span>{{ s.landmark }}</span>
                          }
                          @if (map(s); as link) {
                            <a
                              [href]="link"
                              target="_blank"
                              rel="noopener"
                              class="text-primary-700 hover:underline dark:text-primary-300"
                              >Map</a
                            >
                          }
                        </div>
                      </td>
                      <td class="px-4 py-3 tabular-nums">{{ s.pickup_time ?? '—' }}</td>
                      <td class="px-4 py-3 tabular-nums">{{ s.drop_time ?? '—' }}</td>
                      <td class="px-4 py-3 text-right tabular-nums">{{ s.fee_minor | money }}</td>
                      <td class="px-4 py-3">
                        <div class="flex justify-end gap-1" *hasPermission="managePerm">
                          <button
                            uiButton
                            variant="ghost"
                            size="sm"
                            icon="arrow-up"
                            [disabled]="i === 0 || busy()"
                            [attr.aria-label]="'Move ' + s.name + ' up'"
                            (click)="move(r, i, -1)"
                          ></button>
                          <button
                            uiButton
                            variant="ghost"
                            size="sm"
                            icon="arrow-down"
                            [disabled]="last || busy()"
                            [attr.aria-label]="'Move ' + s.name + ' down'"
                            (click)="move(r, i, 1)"
                          ></button>
                          <button
                            uiButton
                            variant="ghost"
                            size="sm"
                            icon="pencil"
                            [attr.aria-label]="'Edit ' + s.name"
                            (click)="editStop(r, s)"
                          ></button>
                          <button
                            uiButton
                            variant="ghost"
                            size="sm"
                            icon="trash"
                            [attr.aria-label]="'Delete ' + s.name"
                            (click)="removeStop(s)"
                          ></button>
                        </div>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </ui-card>
        }
      } @else {
        @if (ridersError(); as err) {
          <ui-card>
            <ui-empty-state icon="circle-alert" title="Couldn't load riders" [description]="err">
              <button uiButton variant="outline" (click)="loadRiders()">Try again</button>
            </ui-empty-state>
          </ui-card>
        } @else if (riders() === null) {
          <ui-card><ui-skeleton class="h-32" /></ui-card>
        } @else if (!riders()!.length) {
          <ui-card>
            <ui-empty-state
              icon="users"
              title="No riders yet"
              description="Assign students to a stop on this route."
            >
              <button
                uiButton
                icon="plus"
                *hasPermission="assignPerm"
                [disabled]="!r.stop_count"
                (click)="assign(r)"
              >
                Assign student
              </button>
            </ui-empty-state>
          </ui-card>
        } @else {
          <ui-card flush>
            <div class="flex items-center justify-between border-b border-border px-4 py-3">
              <h2 class="text-sm font-semibold text-fg">
                Riders
                @if (r.capacity) {
                  <span class="font-normal text-fg-muted"
                    >· {{ r.riders }} of {{ r.capacity }} seats taken today</span
                  >
                }
              </h2>
              <button
                uiButton
                size="sm"
                icon="plus"
                *hasPermission="assignPerm"
                (click)="assign(r)"
              >
                Assign student
              </button>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-sm">
                <thead>
                  <tr class="border-b border-border text-left text-xs text-fg-muted">
                    <th class="px-4 py-2.5 font-medium">Student</th>
                    <th class="px-4 py-2.5 font-medium">Stop</th>
                    <th class="px-4 py-2.5 font-medium">Rides</th>
                    <th class="px-4 py-2.5 font-medium">Period</th>
                    <th class="px-4 py-2.5"><span class="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-border">
                  @for (a of riders(); track a.id) {
                    <tr
                      [attr.data-testid]="'rider-' + a.student_name"
                      [class.opacity-60]="ended(a)"
                    >
                      <td class="px-4 py-3">
                        <div class="font-medium text-fg">{{ a.student_name }}</div>
                        <div class="text-xs text-fg-muted">
                          {{ a.admission_no }} · {{ a.class_name }}
                        </div>
                      </td>
                      <td class="px-4 py-3">{{ a.stop_name }}</td>
                      <td class="px-4 py-3">{{ dir[a.direction] }}</td>
                      <td class="px-4 py-3">
                        {{ a.from_date | date: 'd MMM y' }} –
                        {{ a.to_date ? (a.to_date | date: 'd MMM y') : 'open' }}
                        @if (!a.active) {
                          <ui-badge class="ml-1" [tone]="ended(a) ? 'neutral' : 'info'">{{
                            ended(a) ? 'Ended' : 'Upcoming'
                          }}</ui-badge>
                        }
                      </td>
                      <td class="px-4 py-3">
                        @if (!ended(a)) {
                          <div class="flex justify-end gap-1" *hasPermission="assignPerm">
                            @if (a.from_date > today) {
                              <button uiButton variant="ghost" size="sm" (click)="unassign(a)">
                                Remove
                              </button>
                            } @else {
                              <button uiButton variant="ghost" size="sm" (click)="change(r, a)">
                                Change stop
                              </button>
                              <button uiButton variant="ghost" size="sm" (click)="end(a)">
                                Stop
                              </button>
                            }
                          </div>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </ui-card>
        }
      }
    } @else {
      <ui-page-header title="Route" [breadcrumbs]="crumbs()" />
      <ui-card><ui-skeleton class="h-48" /></ui-card>
    }
  `,
})
export class RoutePage {
  readonly id = input.required<string>();
  private readonly api = inject(TransportApi);
  private readonly auth = inject(AuthService);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly managePerm = MANAGE;
  protected readonly assignPerm = ASSIGN;
  protected readonly boardPerm = BOARD;
  protected readonly dir = DIRECTION;
  protected readonly today = todayIso();
  protected readonly route = signal<Route | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly riders = signal<Assignment[] | null>(null);
  protected readonly ridersError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly tab = signal('stops');
  private readonly canSeeRiders = this.auth.canAny(RIDERS);
  protected readonly tabs = computed<TabItem[]>(() => {
    const r = this.route();
    const t: TabItem[] = [{ id: 'stops', label: 'Stops', count: r?.stop_count }];
    if (this.canSeeRiders) t.push({ id: 'riders', label: 'Riders', count: r?.riders });
    return t;
  });
  protected readonly crumbs = computed(() => [
    { label: 'Transport', link: '/transport/routes' },
    { label: this.route()?.name ?? 'Route' },
  ]);
  protected readonly map = mapLink;

  constructor() {
    effect(() => {
      this.id();
      void this.load();
    });
    effect(() => {
      if (this.tab() === 'riders' && this.riders() === null && this.route()) void this.loadRiders();
    });
  }

  protected summary(r: Route): string {
    const parts = [r.year_name];
    parts.push(
      r.vehicle_reg
        ? `${r.vehicle_reg}${r.driver_name ? ' · ' + r.driver_name : ''}`
        : 'No vehicle',
    );
    if (r.status === 'inactive') parts.push('Not running');
    return parts.join(' · ');
  }

  protected ended(a: Assignment): boolean {
    return !!a.to_date && a.to_date < this.today;
  }

  async load(): Promise<void> {
    this.error.set(null);
    try {
      this.route.set(await firstValueFrom(this.api.route(this.id())));
    } catch (e) {
      this.error.set(trError(e));
    }
  }

  async loadRiders(): Promise<void> {
    this.ridersError.set(null);
    this.riders.set(null);
    try {
      this.riders.set(await firstValueFrom(this.api.assignments({ route_id: this.id() })));
    } catch (e) {
      this.ridersError.set(trError(e));
    }
  }

  private refresh(r: Route): void {
    this.route.set(r);
  }

  protected async edit(r: Route): Promise<void> {
    let vehicles;
    try {
      vehicles = await firstValueFrom(this.api.vehicles());
    } catch (e) {
      return this.toast.error('Couldn’t load vehicles', trError(e));
    }
    this.drawer
      .open<Route, RouteFormData>(RouteDrawer, {
        route: r,
        academicYearId: r.academic_year_id,
        yearName: r.year_name,
        vehicles,
        save: (input) => firstValueFrom(this.api.updateRoute(r.id, input)),
      })
      .closed.subscribe((u) => {
        if (!u) return;
        this.toast.success('Route saved');
        this.refresh(u);
      });
  }

  protected async remove(r: Route): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `Delete ${r.name}?`,
      message:
        'Its stops go too. A route anyone has ridden can’t be deleted; set it to not running instead.',
      confirmText: 'Delete route',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.deleteRoute(r.id));
      this.toast.success('Route deleted');
      void this.router.navigate(['/transport/routes']);
    } catch (e) {
      this.toast.error('Couldn’t delete the route', trError(e));
    }
  }

  protected addStop(r: Route): void {
    this.drawer
      .open<Route, StopFormData>(StopDrawer, {
        routeName: r.name,
        save: (input) => firstValueFrom(this.api.addStop(r.id, input)),
      })
      .closed.subscribe((u) => {
        if (!u) return;
        this.toast.success('Stop added');
        this.refresh(u);
      });
  }

  protected editStop(r: Route, s: Stop): void {
    this.drawer
      .open<Route, StopFormData>(StopDrawer, {
        stop: s,
        routeName: r.name,
        save: (input) => firstValueFrom(this.api.updateStop(s.id, input)),
      })
      .closed.subscribe((u) => {
        if (!u) return;
        this.toast.success('Stop saved');
        this.refresh(u);
      });
  }

  protected async removeStop(s: Stop): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `Delete ${s.name}?`,
      message: 'Students assigned to this stop must be moved first.',
      confirmText: 'Delete stop',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      this.refresh(await firstValueFrom(this.api.deleteStop(s.id)));
      this.toast.success('Stop deleted');
    } catch (e) {
      this.toast.error('Couldn’t delete the stop', trError(e));
    }
  }

  protected async move(r: Route, i: number, by: number): Promise<void> {
    const ids = (r.stops ?? []).map((s) => s.id);
    [ids[i], ids[i + by]] = [ids[i + by], ids[i]];
    this.busy.set(true);
    try {
      this.refresh(await firstValueFrom(this.api.orderStops(r.id, ids)));
    } catch (e) {
      this.toast.error('Couldn’t reorder', trError(e));
    } finally {
      this.busy.set(false);
    }
  }

  private afterRide(msg: string, detail?: string): void {
    this.toast.success(msg, detail);
    void this.loadRiders();
    void this.load();
  }

  protected assign(r: Route): void {
    this.drawer
      .open<Assignment, AssignFormData>(
        AssignDrawer,
        {
          routes: [r],
          routeId: r.id,
          academicYearId: r.academic_year_id,
          from: this.today,
          save: (input) => firstValueFrom(this.api.assign(input)),
        },
        '32rem',
      )
      .closed.subscribe(
        (a) => a && this.afterRide('Transport assigned', `${a.student_name} · ${a.stop_name}`),
      );
  }

  protected change(r: Route, a: Assignment): void {
    this.drawer
      .open<Assignment, AssignFormData>(
        AssignDrawer,
        {
          routes: [r],
          routeId: r.id,
          academicYearId: r.academic_year_id,
          ride: a,
          from: this.today > a.from_date ? this.today : a.from_date,
          save: (input) =>
            firstValueFrom(
              this.api.change(a.id, {
                stop_id: input.stop_id,
                direction: input.direction,
                from_date: input.from_date,
              }),
            ),
        },
        '32rem',
      )
      .closed.subscribe(
        (n) => n && this.afterRide('Stop changed', `${n.student_name} · ${n.stop_name}`),
      );
  }

  protected end(a: Assignment): void {
    this.drawer
      .open<Assignment, EndRideData>(EndRideDrawer, {
        ride: a,
        today: this.today,
        save: (to) => firstValueFrom(this.api.end(a.id, to)),
      })
      .closed.subscribe((n) => n && this.afterRide('Transport stopped', n.student_name));
  }

  protected async unassign(a: Assignment): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `Remove ${a.student_name}?`,
      message: 'This ride hasn’t started, so it’s removed entirely.',
      confirmText: 'Remove',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.unassign(a.id));
      this.afterRide('Ride removed');
    } catch (e) {
      this.toast.error('Couldn’t remove it', trError(e));
    }
  }
}
