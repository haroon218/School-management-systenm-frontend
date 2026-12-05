import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DialogService } from '../../../shared/ui/dialog/dialog';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { TransportNav } from '../components/transport-nav';
import { VehicleDrawer, type VehicleFormData } from '../components/vehicle.drawer';
import { TransportApi } from '../data-access/transport.api';
import {
  alertLabel,
  DOCUMENT,
  trError,
  VEHICLE_STATUS,
  VEHICLE_TYPE,
  type Alert,
  type Vehicle,
} from '../data-access/transport.models';
import { MANAGE } from '../data-access/transport.perms';

/** `/transport/vehicles` — the fleet, its crew, and documents expiring in the next 30 days. */
@Component({
  selector: 'app-vehicles-page',
  imports: [
    DatePipe,
    HasPermissionDirective,
    TransportNav,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Vehicles"
      description="Buses and vans, their crew, and insurance, fitness and permit dates."
      [breadcrumbs]="[{ label: 'Transport', link: '/transport/routes' }, { label: 'Vehicles' }]"
    >
      <button uiButton icon="plus" *hasPermission="managePerm" (click)="open()">Add vehicle</button>
    </ui-page-header>
    <app-transport-nav />

    @if (alerts().length) {
      <ui-card class="mb-4">
        <h2 class="mb-2 flex items-center gap-2 text-sm font-semibold text-fg">
          <ui-icon name="warning" [size]="16" class="text-warning" /> Documents needing attention
        </h2>
        <ul class="divide-y divide-border text-sm" aria-label="Expiry alerts">
          @for (a of alerts(); track a.kind + a.id + a.document) {
            <li class="flex flex-wrap items-center justify-between gap-2 py-2">
              <span
                ><span class="font-medium text-fg">{{ a.name }}</span>
                <span class="text-fg-muted">
                  · {{ doc[a.document] }} · {{ a.expires_on | date: 'd MMM y' }}</span
                ></span
              >
              <ui-badge [tone]="a.expired ? 'danger' : 'warning'">{{ label(a) }}</ui-badge>
            </li>
          }
        </ul>
      </ui-card>
    }

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load vehicles" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (items() === null) {
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    } @else if (!items()!.length) {
      <ui-card>
        <ui-empty-state
          icon="bus"
          title="No vehicles yet"
          description="Add your buses and vans, then put them on routes."
        >
          <button uiButton icon="plus" *hasPermission="managePerm" (click)="open()">
            Add vehicle
          </button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-border text-left text-xs text-fg-muted">
                <th class="px-4 py-2.5 font-medium">Vehicle</th>
                <th class="px-4 py-2.5 text-right font-medium">Seats</th>
                <th class="px-4 py-2.5 font-medium">Crew</th>
                <th class="px-4 py-2.5 font-medium">Documents</th>
                <th class="px-4 py-2.5 font-medium">Status</th>
                <th class="px-4 py-2.5"><span class="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (v of items(); track v.id) {
                <tr [attr.data-testid]="'vehicle-' + v.reg_no">
                  <td class="px-4 py-3">
                    <div class="font-medium text-fg">{{ v.reg_no }}</div>
                    <div class="text-xs text-fg-muted">
                      {{ type[v.type] }}{{ v.make_model ? ' · ' + v.make_model : '' }} ·
                      {{ v.routes }} {{ v.routes === 1 ? 'route' : 'routes' }}
                    </div>
                  </td>
                  <td class="px-4 py-3 text-right tabular-nums">{{ v.capacity }}</td>
                  <td class="px-4 py-3">
                    <div>{{ v.driver_name || 'No driver' }}</div>
                    @if (v.conductor_name) {
                      <div class="text-xs text-fg-muted">{{ v.conductor_name }}</div>
                    }
                  </td>
                  <td class="px-4 py-3">
                    @if (v.alerts.length) {
                      <div class="flex flex-wrap gap-1">
                        @for (a of v.alerts; track a.document) {
                          <ui-badge [tone]="a.expired ? 'danger' : 'warning'">{{
                            doc[a.document]
                          }}</ui-badge>
                        }
                      </div>
                    } @else {
                      <span class="text-fg-muted">Up to date</span>
                    }
                  </td>
                  <td class="px-4 py-3">
                    <ui-badge [tone]="status[v.status].tone">{{ status[v.status].label }}</ui-badge>
                  </td>
                  <td class="px-4 py-3">
                    <div class="flex justify-end gap-1" *hasPermission="managePerm">
                      <button
                        uiButton
                        variant="ghost"
                        size="sm"
                        icon="pencil"
                        [attr.aria-label]="'Edit ' + v.reg_no"
                        (click)="open(v)"
                      ></button>
                      <button
                        uiButton
                        variant="ghost"
                        size="sm"
                        icon="trash"
                        [attr.aria-label]="'Delete ' + v.reg_no"
                        (click)="remove(v)"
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
  `,
})
export class VehiclesPage {
  private readonly api = inject(TransportApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly managePerm = MANAGE;
  protected readonly type = VEHICLE_TYPE;
  protected readonly status = VEHICLE_STATUS;
  protected readonly doc = DOCUMENT;
  protected readonly label = alertLabel;
  protected readonly items = signal<Vehicle[] | null>(null);
  protected readonly alerts = signal<Alert[]>([]);
  protected readonly error = signal<string | null>(null);

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.items.set(null);
    try {
      const [items, alerts] = await Promise.all([
        firstValueFrom(this.api.vehicles()),
        firstValueFrom(this.api.alerts()),
      ]);
      this.items.set(items);
      this.alerts.set(alerts);
    } catch (e) {
      this.error.set(trError(e));
    }
  }

  protected async open(v?: Vehicle): Promise<void> {
    let crew;
    try {
      crew = await firstValueFrom(this.api.crew());
    } catch (e) {
      return this.toast.error('Couldn’t load the crew', trError(e));
    }
    this.drawer
      .open<Vehicle, VehicleFormData>(
        VehicleDrawer,
        {
          vehicle: v,
          crew,
          save: (input) =>
            firstValueFrom(v ? this.api.updateVehicle(v.id, input) : this.api.createVehicle(input)),
        },
        '34rem',
      )
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.toast.success(v ? 'Vehicle saved' : 'Vehicle added', saved.reg_no);
        void this.load();
      });
  }

  protected async remove(v: Vehicle): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `Delete ${v.reg_no}?`,
      message: 'A vehicle used by a route can’t be deleted; retire it instead.',
      confirmText: 'Delete vehicle',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.deleteVehicle(v.id));
      this.toast.success('Vehicle deleted');
      void this.load();
    } catch (e) {
      this.toast.error('Couldn’t delete it', trError(e));
    }
  }
}
