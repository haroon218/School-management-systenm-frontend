import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { hError, type Health, type VaccinationInput } from '../data-access/health.models';

export interface VaccinationFormData {
  name: string;
  save: (input: VaccinationInput) => Promise<Health>;
}

/** Add a vaccination dose to a student's record. */
@Component({
  selector: 'app-vaccination-drawer',
  imports: [FormsModule, UiButton, UiDatePicker, UiDrawerShell, UiFormField, UiIcon, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell title="Add vaccination" [description]="data.name">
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
          <ui-form-field label="Vaccine" for="vx-name" required>
            <input uiInput id="vx-name" name="vaccine" maxlength="100" [(ngModel)]="vaccine" />
          </ui-form-field>
          <ui-form-field label="Dose" for="vx-dose" required hint="e.g. 1, 2, Booster">
            <input uiInput id="vx-dose" name="dose" maxlength="30" [(ngModel)]="dose" />
          </ui-form-field>
        </div>
        <ui-form-field label="Given on" for="vx-date" required>
          <ui-date-picker id="vx-date" name="given" [max]="today" [(ngModel)]="givenOn" />
        </ui-form-field>
        <ui-form-field label="Notes" for="vx-notes">
          <input uiInput id="vx-notes" name="notes" maxlength="500" [(ngModel)]="notes" />
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Add</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class VaccinationDrawer {
  protected readonly data = inject<VaccinationFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Health>>(DialogRef);
  protected readonly today = todayIso();
  protected vaccine = '';
  protected dose = '1';
  protected givenOn: string | null = null;
  protected notes = '';
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    this.error.set(null);
    if (!this.vaccine.trim()) return this.error.set('Enter the vaccine.');
    if (!this.dose.trim()) return this.error.set('Enter the dose.');
    if (!this.givenOn) return this.error.set('Choose when it was given.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          vaccine: this.vaccine.trim(),
          dose: this.dose.trim(),
          given_on: this.givenOn,
          notes: this.notes.trim() || null,
        }),
      );
    } catch (e) {
      this.error.set(hError(e, 'Couldn’t add it.'));
    } finally {
      this.saving.set(false);
    }
  }
}
