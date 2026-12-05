import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { trError, type Assignment } from '../data-access/transport.models';

export interface EndRideData {
  ride: Assignment;
  today: string;
  save: (toDate: string) => Promise<Assignment>;
}

/** Stop a student's transport after a day (their last riding day). */
@Component({
  selector: 'app-end-ride-drawer',
  imports: [FormsModule, UiButton, UiDatePicker, UiDrawerShell, UiFormField, UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="'Stop transport — ' + data.ride.student_name"
      [description]="data.ride.route_name + ' · ' + data.ride.stop_name"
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
        <ui-form-field
          label="Last riding day"
          for="er-to"
          required
          hint="Months after this aren’t charged; a month they rode in is charged in full."
        >
          <ui-date-picker id="er-to" name="to" [min]="data.ride.from_date" [(ngModel)]="to" />
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton variant="danger" type="button" [loading]="saving()" (click)="save()">
          Stop transport
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class EndRideDrawer {
  protected readonly data = inject<EndRideData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Assignment>>(DialogRef);
  protected to: string | null =
    this.data.ride.from_date > this.data.today ? this.data.ride.from_date : this.data.today;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    this.error.set(null);
    if (!this.to) return this.error.set('Choose the last riding day.');
    if (this.to < this.data.ride.from_date)
      return this.error.set('Transport can’t end before it starts.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(await this.data.save(this.to));
    } catch (e) {
      this.error.set(trError(e, 'Couldn’t save.'));
    } finally {
      this.saving.set(false);
    }
  }
}
