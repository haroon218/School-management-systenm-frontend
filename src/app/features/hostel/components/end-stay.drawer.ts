import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField } from '../../../shared/ui/form-field/form-field';
import { hsError, type Allocation } from '../data-access/hostel.models';
import { HsError } from './error-alert';

export interface EndStayData {
  stay: Allocation;
  today: string;
  save: (toDate: string) => Promise<Allocation>;
}

/** Set a resident's last night. */
@Component({
  selector: 'app-end-stay-drawer',
  imports: [FormsModule, HsError, UiButton, UiDatePicker, UiDrawerShell, UiFormField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="'Check out ' + data.stay.student_name"
      [description]="
        data.stay.hostel_name + ' · Room ' + data.stay.room_no + ' · Bed ' + data.stay.bed_no
      "
    >
      <app-hs-error [message]="error()" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field
          label="Last night"
          for="es-to"
          required
          hint="Months after this aren’t charged; a month they stayed in is charged in full."
        >
          <ui-date-picker id="es-to" name="to" [min]="data.stay.from_date" [(ngModel)]="to" />
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton variant="danger" type="button" [loading]="saving()" (click)="save()">
          Check out
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class EndStayDrawer {
  protected readonly data = inject<EndStayData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Allocation>>(DialogRef);
  protected to: string | null =
    this.data.stay.from_date > this.data.today ? this.data.stay.from_date : this.data.today;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    this.error.set(null);
    if (!this.to) return this.error.set('Choose the last night.');
    if (this.to < this.data.stay.from_date)
      return this.error.set('The stay can’t end before it starts.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(await this.data.save(this.to));
    } catch (e) {
      this.error.set(hsError(e, 'Couldn’t save.'));
    } finally {
      this.saving.set(false);
    }
  }
}
