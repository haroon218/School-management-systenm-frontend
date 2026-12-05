import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { RouteDrawer, type RouteFormData } from '../components/route.drawer';
import { TransportNav } from '../components/transport-nav';
import { TransportApi } from '../data-access/transport.api';
import { feeRange, trError, type Route } from '../data-access/transport.models';
import { MANAGE } from '../data-access/transport.perms';

/** `/transport/routes` — a year's routes with vehicle, stops, riders against seats, and fees. */
@Component({
  selector: 'app-routes-page',
  imports: [
    FormsModule,
    HasPermissionDirective,
    MoneyPipe,
    RouterLink,
    TransportNav,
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
      description="Routes, stops and who rides them."
      [breadcrumbs]="[{ label: 'Transport' }]"
    >
      <label class="sr-only" for="rt-year">Academic year</label>
      <select
        uiSelect
        id="rt-year"
        class="w-36"
        [ngModel]="yearId()"
        (ngModelChange)="yearId.set($event)"
      >
        @for (y of years(); track y.id) {
          <option [value]="y.id">{{ y.name }}</option>
        }
      </select>
      <button
        uiButton
        icon="plus"
        *hasPermission="managePerm"
        [disabled]="!yearId()"
        (click)="add()"
      >
        Add route
      </button>
    </ui-page-header>
    <app-transport-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load routes" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (routes() === null) {
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    } @else if (!routes()!.length) {
      <ui-card>
        <ui-empty-state
          icon="bus"
          title="No routes this year"
          description="Add routes with their stops and fees, or bring last year's over."
        >
          <div class="flex gap-2" *hasPermission="managePerm">
            <button uiButton variant="outline" icon="copy" [loading]="copying()" (click)="copy()">
              Copy last year's routes
            </button>
            <button uiButton icon="plus" (click)="add()">Add route</button>
          </div>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-border text-left text-xs text-fg-muted">
                <th class="px-4 py-2.5 font-medium">Route</th>
                <th class="px-4 py-2.5 font-medium">Vehicle</th>
                <th class="px-4 py-2.5 text-right font-medium">Stops</th>
                <th class="px-4 py-2.5 text-right font-medium">Riders</th>
                <th class="px-4 py-2.5 text-right font-medium">Monthly fee</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (r of routes(); track r.id) {
                <tr [attr.data-testid]="'route-' + r.name">
                  <td class="px-4 py-3">
                    <a
                      [routerLink]="['/transport/routes', r.id]"
                      class="font-medium text-fg hover:underline"
                      >{{ r.name }}</a
                    >
                    @if (r.status === 'inactive') {
                      <ui-badge class="ml-2">Not running</ui-badge>
                    }
                  </td>
                  <td class="px-4 py-3">
                    @if (r.vehicle_reg) {
                      <div class="text-fg">{{ r.vehicle_reg }}</div>
                      <div class="text-xs text-fg-muted">{{ r.driver_name || 'No driver' }}</div>
                    } @else {
                      <span class="text-fg-muted">No vehicle</span>
                    }
                  </td>
                  <td class="px-4 py-3 text-right tabular-nums">{{ r.stop_count }}</td>
                  <td class="px-4 py-3 text-right tabular-nums">
                    @if (r.capacity) {
                      <span [class]="r.riders >= r.capacity ? 'font-medium text-danger' : ''"
                        >{{ r.riders }} / {{ r.capacity }}</span
                      >
                    } @else {
                      {{ r.riders }}
                    }
                  </td>
                  <td class="px-4 py-3 text-right tabular-nums">
                    @let f = fees(r);
                    @if (f.length === 1) {
                      {{ f[0] | money }}
                    } @else if (f.length === 2) {
                      {{ f[0] | money }} – {{ f[1] | money }}
                    } @else {
                      <span class="text-fg-muted">—</span>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </ui-card>
    }
  `,
})
export class RoutesPage {
  private readonly api = inject(TransportApi);
  private readonly ctx = inject(TenantContext);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly managePerm = MANAGE;
  protected readonly years = this.ctx.yearsForBranch;
  protected readonly yearId = signal<string | null>(this.ctx.academicYearId());
  protected readonly year = computed(() => this.years().find((y) => y.id === this.yearId()));
  protected readonly routes = signal<Route[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly copying = signal(false);
  protected readonly fees = feeRange;
  private run = 0;

  constructor() {
    effect(() => {
      if (this.yearId()) void this.load();
    });
  }

  async load(): Promise<void> {
    const id = this.yearId();
    if (!id) return;
    const run = ++this.run;
    this.error.set(null);
    this.routes.set(null);
    try {
      const r = await firstValueFrom(this.api.routes(id));
      if (run === this.run) this.routes.set(r);
    } catch (e) {
      if (run === this.run) this.error.set(trError(e));
    }
  }

  protected async add(): Promise<void> {
    const y = this.year();
    if (!y) return;
    let vehicles;
    try {
      vehicles = await firstValueFrom(this.api.vehicles());
    } catch (e) {
      return this.toast.error('Couldn’t load vehicles', trError(e));
    }
    this.drawer
      .open<Route, RouteFormData>(RouteDrawer, {
        academicYearId: y.id,
        yearName: y.name,
        vehicles,
        save: (input) => firstValueFrom(this.api.createRoute(input)),
      })
      .closed.subscribe((r) => {
        if (!r) return;
        this.toast.success('Route added', 'Now add its stops.');
        void this.router.navigate(['/transport/routes', r.id]);
      });
  }

  protected async copy(): Promise<void> {
    const id = this.yearId();
    if (!id || this.copying()) return;
    this.copying.set(true);
    try {
      const r = await firstValueFrom(this.api.copyRoutes(id));
      this.toast.success(
        'Routes copied',
        `${r.length} ${r.length === 1 ? 'route' : 'routes'} with their stops.`,
      );
      this.routes.set(r);
    } catch (e) {
      this.toast.error('Couldn’t copy routes', trError(e));
    } finally {
      this.copying.set(false);
    }
  }
}
