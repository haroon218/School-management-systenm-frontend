import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { hError, splitList, type Health, type ProfileInput } from '../data-access/health.models';

export interface ProfileFormData {
  health: Health;
  save: (input: ProfileInput) => Promise<Health>;
}

/** Edit a student's medical profile: allergies, conditions, medication, doctor. */
@Component({
  selector: 'app-profile-drawer',
  imports: [FormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell title="Medical profile" [description]="data.health.student.name">
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field label="Allergies" for="mp-allergies" hint="Separate with commas.">
          <input
            uiInput
            id="mp-allergies"
            name="allergies"
            maxlength="1000"
            [(ngModel)]="allergies"
          />
        </ui-form-field>
        <ui-form-field label="Conditions" for="mp-conditions" hint="e.g. Asthma, Epilepsy">
          <input
            uiInput
            id="mp-conditions"
            name="conditions"
            maxlength="1000"
            [(ngModel)]="conditions"
          />
        </ui-form-field>
        <ui-form-field label="Regular medication" for="mp-med">
          <textarea
            uiInput
            id="mp-med"
            name="med"
            rows="2"
            maxlength="1000"
            [(ngModel)]="medications"
          ></textarea>
        </ui-form-field>
        <ui-form-field label="Dietary notes" for="mp-diet">
          <input uiInput id="mp-diet" name="diet" maxlength="500" [(ngModel)]="dietary" />
        </ui-form-field>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Family doctor" for="mp-doc">
            <input uiInput id="mp-doc" name="doc" maxlength="100" [(ngModel)]="doctor" />
          </ui-form-field>
          <ui-form-field label="Doctor's phone" for="mp-docphone">
            <input
              uiInput
              id="mp-docphone"
              name="docphone"
              type="tel"
              maxlength="30"
              [(ngModel)]="doctorPhone"
            />
          </ui-form-field>
        </div>
        <ui-form-field label="In an emergency" for="mp-emerg" hint="What staff should do first.">
          <textarea
            uiInput
            id="mp-emerg"
            name="emerg"
            rows="3"
            maxlength="2000"
            [(ngModel)]="emergency"
          ></textarea>
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class ProfileDrawer {
  protected readonly data = inject<ProfileFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Health>>(DialogRef);
  private readonly h = this.data.health;
  protected allergies = this.h.allergies.join(', ');
  protected conditions = this.h.conditions.join(', ');
  protected medications = this.h.medications;
  protected dietary = this.h.dietary_notes;
  protected doctor = this.h.doctor_name;
  protected doctorPhone = this.h.doctor_phone;
  protected emergency = this.h.emergency_notes;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    this.error.set(null);
    const allergies = splitList(this.allergies);
    const conditions = splitList(this.conditions);
    if (allergies.length > 20 || conditions.length > 20)
      return this.error.set('List at most 20 allergies and 20 conditions.');
    if (this.saving()) return;
    this.saving.set(true);
    const opt = (s: string) => s.trim() || null;
    try {
      this.ref.close(
        await this.data.save({
          allergies,
          conditions,
          medications: opt(this.medications),
          dietary_notes: opt(this.dietary),
          doctor_name: opt(this.doctor),
          doctor_phone: opt(this.doctorPhone),
          emergency_notes: opt(this.emergency),
        }),
      );
    } catch (e) {
      this.error.set(hError(e, 'Couldn’t save the profile.'));
    } finally {
      this.saving.set(false);
    }
  }
}
