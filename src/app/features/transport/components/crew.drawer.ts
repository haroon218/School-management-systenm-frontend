import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCombobox, type ComboOption } from '../../../shared/ui/combobox/combobox';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { TransportApi } from '../data-access/transport.api';
import { trError, type Crew, type CrewInput, type CrewRole } from '../data-access/transport.models';

export interface CrewFormData {
  crew?: Crew;
  save: (input: CrewInput) => Promise<Crew>;
}

/** Put an employee on the transport crew as a driver or conductor, or edit their licence and phone. */
@Component({
  selector: 'app-crew-drawer',
  imports: [
    FormsModule,
    UiButton,
    UiCombobox,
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
      [title]="c ? c.name : 'Add to crew'"
      [description]="c ? c.employee_code : 'Drivers and conductors come from your staff list.'"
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
        @if (!c) {
          <ui-form-field label="Employee" for="cr-emp" required>
            <ui-combobox
              id="cr-emp"
              name="employee"
              remote
              placeholder="Name or employee code"
              emptyText="Type at least 2 characters"
              [(ngModel)]="employeeId"
              [options]="found()"
              [loading]="searching()"
              (search)="search($event)"
            />
          </ui-form-field>
        }
        <ui-form-field label="Role" for="cr-role" required>
          <select uiSelect id="cr-role" name="role" [(ngModel)]="role">
            <option value="driver">Driver</option>
            <option value="conductor">Conductor</option>
          </select>
        </ui-form-field>
        @if (role === 'driver') {
          <div class="grid grid-cols-2 gap-3">
            <ui-form-field label="Licence no." for="cr-lic">
              <input uiInput id="cr-lic" name="license" maxlength="50" [(ngModel)]="licenseNo" />
            </ui-form-field>
            <ui-form-field label="Licence expiry" for="cr-exp">
              <ui-date-picker id="cr-exp" name="expiry" [(ngModel)]="licenseExpiry" />
            </ui-form-field>
          </div>
        }
        <ui-form-field
          label="Phone"
          for="cr-phone"
          hint="Shown to parents on the child's transport card."
        >
          <input uiInput id="cr-phone" name="phone" type="tel" maxlength="30" [(ngModel)]="phone" />
        </ui-form-field>
        <ui-form-field label="Notes" for="cr-notes">
          <textarea
            uiInput
            id="cr-notes"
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
          {{ c ? 'Save' : 'Add to crew' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class CrewDrawer {
  protected readonly data = inject<CrewFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Crew>>(DialogRef);
  private readonly api = inject(TransportApi);
  protected readonly c = this.data.crew;
  protected employeeId: string | null = this.c?.employee_id ?? null;
  protected role: CrewRole = this.c?.role ?? 'driver';
  protected licenseNo = this.c?.license_no ?? '';
  protected licenseExpiry: string | null = this.c?.license_expiry ?? null;
  protected phone = this.c?.phone ?? '';
  protected notes = this.c?.notes ?? '';
  protected readonly found = signal<ComboOption[]>([]);
  protected readonly searching = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  protected async search(q: string): Promise<void> {
    const mine = ++this.seq;
    if (q.trim().length < 2) return this.found.set([]);
    this.searching.set(true);
    try {
      const list = await firstValueFrom(this.api.findEmployees(q.trim()));
      if (mine === this.seq)
        this.found.set(
          list.map((p) => ({
            value: p.id,
            label: p.name,
            hint: [p.code, p.detail].filter(Boolean).join(' · '),
          })),
        );
    } catch {
      if (mine === this.seq) this.found.set([]);
    } finally {
      if (mine === this.seq) this.searching.set(false);
    }
  }

  protected async save(): Promise<void> {
    this.error.set(null);
    if (!this.employeeId) return this.error.set('Choose an employee.');
    if (this.saving()) return;
    this.saving.set(true);
    const driver = this.role === 'driver';
    try {
      this.ref.close(
        await this.data.save({
          employee_id: this.employeeId,
          role: this.role,
          license_no: driver ? this.licenseNo.trim() || null : null,
          license_expiry: driver ? this.licenseExpiry || null : null,
          phone: this.phone.trim() || null,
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
