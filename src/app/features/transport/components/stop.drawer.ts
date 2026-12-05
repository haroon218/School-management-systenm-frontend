import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import { trError, type Route, type Stop, type StopInput } from '../data-access/transport.models';

export interface StopFormData {
  stop?: Stop;
  routeName: string;
  save: (input: StopInput) => Promise<Route>;
}

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Add or edit a stop: name, landmark, coordinates, times and the monthly fee. */
@Component({
  selector: 'app-stop-drawer',
  imports: [FormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell [title]="s ? 'Edit stop' : 'Add a stop'" [description]="data.routeName">
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field label="Stop name" for="sp-name" required>
          <input uiInput id="sp-name" name="name" maxlength="100" [(ngModel)]="name" />
        </ui-form-field>
        <ui-form-field label="Landmark" for="sp-landmark">
          <input uiInput id="sp-landmark" name="landmark" maxlength="200" [(ngModel)]="landmark" />
        </ui-form-field>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Pick-up time" for="sp-pick" hint="24-hour, like 07:10">
            <input uiInput id="sp-pick" name="pick" type="time" [(ngModel)]="pickup" />
          </ui-form-field>
          <ui-form-field label="Drop time" for="sp-drop">
            <input uiInput id="sp-drop" name="drop" type="time" [(ngModel)]="drop" />
          </ui-form-field>
          <ui-form-field label="Latitude" for="sp-lat">
            <input
              uiInput
              id="sp-lat"
              name="lat"
              inputmode="decimal"
              placeholder="31.5102"
              [(ngModel)]="lat"
            />
          </ui-form-field>
          <ui-form-field label="Longitude" for="sp-lng">
            <input
              uiInput
              id="sp-lng"
              name="lng"
              inputmode="decimal"
              placeholder="74.3441"
              [(ngModel)]="lng"
            />
          </ui-form-field>
        </div>
        <ui-form-field
          label="Monthly fee"
          for="sp-fee"
          required
          hint="Added to the invoices of students riding from this stop."
        >
          <input
            uiInput
            id="sp-fee"
            name="fee"
            inputmode="decimal"
            placeholder="3000"
            [(ngModel)]="fee"
          />
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">
          {{ s ? 'Save' : 'Add stop' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class StopDrawer {
  protected readonly data = inject<StopFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Route>>(DialogRef);
  protected readonly s = this.data.stop;
  protected name = this.s?.name ?? '';
  protected landmark = this.s?.landmark ?? '';
  protected pickup = this.s?.pickup_time ?? '';
  protected drop = this.s?.drop_time ?? '';
  protected lat = this.s?.lat?.toString() ?? '';
  protected lng = this.s?.lng?.toString() ?? '';
  protected fee = this.s ? fromMinor(this.s.fee_minor) : '';
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    this.error.set(null);
    if (!this.name.trim()) return this.error.set('Give the stop a name.');
    const pickup = this.pickup.trim();
    const drop = this.drop.trim();
    if ((pickup && !CLOCK.test(pickup)) || (drop && !CLOCK.test(drop)))
      return this.error.set('Use a 24-hour time like 07:15.');
    const lat = this.lat.toString().trim();
    const lng = this.lng.toString().trim();
    if (!!lat !== !!lng) return this.error.set('Give both latitude and longitude, or neither.');
    const la = lat ? Number(lat) : null;
    const ln = lng ? Number(lng) : null;
    if (
      (la !== null && (isNaN(la) || la < -90 || la > 90)) ||
      (ln !== null && (isNaN(ln) || ln < -180 || ln > 180))
    )
      return this.error.set(
        'Coordinates look wrong: latitude is −90 to 90, longitude −180 to 180.',
      );
    const fee = toMinor(this.fee.toString());
    if (fee === null || fee < 0)
      return this.error.set('Enter the monthly fee as an amount, like 3000.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          name: this.name.trim(),
          landmark: this.landmark.trim() || null,
          lat: la,
          lng: ln,
          pickup_time: pickup || null,
          drop_time: drop || null,
          fee_minor: fee,
        }),
      );
    } catch (e) {
      this.error.set(trError(e, 'Couldn’t save.'));
    } finally {
      this.saving.set(false);
    }
  }
}
