import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TenantContext } from '../../../core/auth/tenant-context';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import {
  trError,
  VEHICLE_TYPE,
  type Crew,
  type Vehicle,
  type VehicleInput,
  type VehicleStatus,
  type VehicleType,
} from '../data-access/transport.models';

export interface VehicleFormData {
  vehicle?: Vehicle;
  crew: Crew[];
  save: (input: VehicleInput) => Promise<Vehicle>;
}

/** Add or edit a vehicle: registration, seats, crew and document expiries. */
@Component({
  selector: 'app-vehicle-drawer',
  imports: [
    FormsModule,
    UiButton,
    UiDatePicker,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="v ? v.reg_no : 'Add a vehicle'"
      description="Expired or soon-expiring documents show as alerts 30 days ahead."
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Registration no." for="ve-reg" required>
            <input
              uiInput
              id="ve-reg"
              name="reg"
              maxlength="30"
              placeholder="LEA 1234"
              [(ngModel)]="regNo"
            />
          </ui-form-field>
          <ui-form-field label="Type" for="ve-type" required>
            <select uiSelect id="ve-type" name="type" [(ngModel)]="type">
              @for (t of types; track t[0]) {
                <option [value]="t[0]">{{ t[1] }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Make and model" for="ve-make">
            <input uiInput id="ve-make" name="make" maxlength="100" [(ngModel)]="makeModel" />
          </ui-form-field>
          <ui-form-field label="Seats" for="ve-cap" required hint="Limits riders per route.">
            <input
              uiInput
              id="ve-cap"
              name="cap"
              type="number"
              min="1"
              max="200"
              [(ngModel)]="capacity"
            />
          </ui-form-field>
        </div>
        @if (branches().length > 1) {
          <ui-form-field label="Campus" for="ve-branch" required>
            <select uiSelect id="ve-branch" name="branch" [(ngModel)]="branchId">
              @for (b of branches(); track b.id) {
                <option [value]="b.id">{{ b.name }}</option>
              }
            </select>
          </ui-form-field>
        }
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Driver" for="ve-driver">
            <select
              uiSelect
              id="ve-driver"
              name="driver"
              [(ngModel)]="driverId"
              [disabled]="status === 'retired'"
            >
              <option [ngValue]="null">None</option>
              @for (c of drivers; track c.id) {
                <option [ngValue]="c.id">{{ c.name }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Conductor" for="ve-cond">
            <select
              uiSelect
              id="ve-cond"
              name="conductor"
              [(ngModel)]="conductorId"
              [disabled]="status === 'retired'"
            >
              <option [ngValue]="null">None</option>
              @for (c of conductors; track c.id) {
                <option [ngValue]="c.id">{{ c.name }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Insurance until" for="ve-ins">
            <ui-date-picker id="ve-ins" name="ins" [(ngModel)]="insurance" />
          </ui-form-field>
          <ui-form-field label="Fitness until" for="ve-fit">
            <ui-date-picker id="ve-fit" name="fit" [(ngModel)]="fitness" />
          </ui-form-field>
          <ui-form-field label="Route permit until" for="ve-permit">
            <ui-date-picker id="ve-permit" name="permit" [(ngModel)]="permit" />
          </ui-form-field>
          <ui-form-field label="GPS device ID" for="ve-gps">
            <input uiInput id="ve-gps" name="gps" maxlength="100" [(ngModel)]="gps" />
          </ui-form-field>
        </div>
        <ui-form-field
          label="Status"
          for="ve-status"
          [hint]="status === 'retired' ? 'Retiring frees its driver and conductor.' : undefined"
        >
          <select uiSelect id="ve-status" name="status" [(ngModel)]="status">
            <option value="active">Active</option>
            <option value="maintenance">In maintenance</option>
            <option value="retired">Retired</option>
          </select>
        </ui-form-field>
        <ui-form-field label="Notes" for="ve-notes">
          <textarea
            uiInput
            id="ve-notes"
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
          {{ v ? 'Save' : 'Add vehicle' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class VehicleDrawer {
  protected readonly data = inject<VehicleFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Vehicle>>(DialogRef);
  private readonly ctx = inject(TenantContext);
  protected readonly branches = this.ctx.branches;
  protected readonly v = this.data.vehicle;
  protected readonly types = Object.entries(VEHICLE_TYPE) as [VehicleType, string][];
  protected readonly drivers = this.data.crew.filter((c) => c.role === 'driver');
  protected readonly conductors = this.data.crew.filter((c) => c.role === 'conductor');
  protected branchId = this.v?.branch_id ?? this.ctx.branchId() ?? '';
  protected regNo = this.v?.reg_no ?? '';
  protected type: VehicleType = this.v?.type ?? 'bus';
  protected makeModel = this.v?.make_model ?? '';
  protected capacity: number | null = this.v?.capacity ?? null;
  protected driverId: string | null = this.v?.driver_id ?? null;
  protected conductorId: string | null = this.v?.conductor_id ?? null;
  protected insurance: string | null = this.v?.insurance_expiry ?? null;
  protected fitness: string | null = this.v?.fitness_expiry ?? null;
  protected permit: string | null = this.v?.permit_expiry ?? null;
  protected gps = this.v?.gps_device_id ?? '';
  protected status: VehicleStatus = this.v?.status ?? 'active';
  protected notes = this.v?.notes ?? '';
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    this.error.set(null);
    const cap = Number(this.capacity);
    if (!this.regNo.trim()) return this.error.set('Enter the registration number.');
    if (!Number.isInteger(cap) || cap < 1 || cap > 200)
      return this.error.set('Seats must be a whole number from 1 to 200.');
    if (this.saving()) return;
    this.saving.set(true);
    const retired = this.status === 'retired';
    try {
      this.ref.close(
        await this.data.save({
          branch_id: this.branchId,
          reg_no: this.regNo.trim(),
          type: this.type,
          make_model: this.makeModel.trim() || null,
          capacity: cap,
          driver_id: retired ? null : this.driverId,
          conductor_id: retired ? null : this.conductorId,
          insurance_expiry: this.insurance || null,
          fitness_expiry: this.fitness || null,
          permit_expiry: this.permit || null,
          gps_device_id: this.gps.trim() || null,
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
