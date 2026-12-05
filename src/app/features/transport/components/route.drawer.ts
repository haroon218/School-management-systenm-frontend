import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import {
  trError,
  type Route,
  type RouteInput,
  type RouteStatus,
  type Vehicle,
} from '../data-access/transport.models';

export interface RouteFormData {
  route?: Route;
  academicYearId: string;
  yearName: string;
  vehicles: Vehicle[];
  save: (input: RouteInput) => Promise<Route>;
}

/** Add or edit a route of an academic year. */
@Component({
  selector: 'app-route-drawer',
  imports: [FormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput, UiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell [title]="r ? 'Edit route' : 'Add a route'" [description]="data.yearName">
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <div class="grid grid-cols-[1fr_7rem] gap-3">
          <ui-form-field label="Name" for="rt-name" required>
            <input
              uiInput
              id="rt-name"
              name="name"
              maxlength="100"
              placeholder="Route A — Gulberg"
              [(ngModel)]="name"
            />
          </ui-form-field>
          <ui-form-field label="Code" for="rt-code">
            <input uiInput id="rt-code" name="code" maxlength="20" [(ngModel)]="code" />
          </ui-form-field>
        </div>
        <ui-form-field label="Vehicle" for="rt-vehicle" hint="Its seats cap the riders.">
          <select uiSelect id="rt-vehicle" name="vehicle" [(ngModel)]="vehicleId">
            <option [ngValue]="null">No vehicle yet</option>
            @for (v of vehicles; track v.id) {
              <option [ngValue]="v.id">
                {{ v.reg_no }} · {{ v.capacity }} seats{{
                  v.driver_name ? ' · ' + v.driver_name : ''
                }}
              </option>
            }
          </select>
        </ui-form-field>
        <ui-form-field
          label="Status"
          for="rt-status"
          [hint]="
            status === 'inactive'
              ? 'No new riders; boarding stays available for current ones.'
              : undefined
          "
        >
          <select uiSelect id="rt-status" name="status" [(ngModel)]="status">
            <option value="active">Running</option>
            <option value="inactive">Not running</option>
          </select>
        </ui-form-field>
        <ui-form-field label="Notes" for="rt-notes">
          <textarea
            uiInput
            id="rt-notes"
            name="notes"
            rows="2"
            maxlength="1000"
            [(ngModel)]="notes"
          ></textarea>
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">
          {{ r ? 'Save' : 'Add route' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class RouteDrawer {
  protected readonly data = inject<RouteFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Route>>(DialogRef);
  protected readonly r = this.data.route;
  protected readonly vehicles = this.data.vehicles.filter(
    (v) => v.status !== 'retired' || v.id === this.r?.vehicle_id,
  );
  protected name = this.r?.name ?? '';
  protected code = this.r?.code ?? '';
  protected vehicleId: string | null = this.r?.vehicle_id ?? null;
  protected status: RouteStatus = this.r?.status ?? 'active';
  protected notes = this.r?.notes ?? '';
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    this.error.set(null);
    if (!this.name.trim()) return this.error.set('Give the route a name.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          academic_year_id: this.data.academicYearId,
          name: this.name.trim(),
          code: this.code.trim() || null,
          vehicle_id: this.vehicleId,
          status: this.status,
          notes: this.notes.trim() || null,
        }),
      );
    } catch (e) {
      this.error.set(trError(e, 'Couldn’t save.'));
    } finally {
      this.saving.set(false);
    }
  }
}
