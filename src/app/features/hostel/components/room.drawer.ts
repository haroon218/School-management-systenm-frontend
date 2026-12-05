import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiCheckbox, UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import { hsError, type Room, type RoomInput } from '../data-access/hostel.models';
import { HsError } from './error-alert';

export interface RoomFormData {
  hostelName: string;
  room?: Room;
  save: (input: RoomInput) => Promise<Room>;
}

/** Add or edit a hostel room. */
@Component({
  selector: 'app-room-drawer',
  imports: [FormsModule, HsError, UiButton, UiCheckbox, UiDrawerShell, UiFormField, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="r ? 'Edit room ' + r.room_no : 'Add room'"
      [description]="data.hostelName"
    >
      <app-hs-error [message]="error()" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Room number" for="rm-no" required>
            <input uiInput id="rm-no" name="no" maxlength="20" [(ngModel)]="roomNo" />
          </ui-form-field>
          <ui-form-field label="Floor" for="rm-floor" required>
            <input
              uiInput
              id="rm-floor"
              name="floor"
              maxlength="30"
              placeholder="Ground"
              [(ngModel)]="floor"
            />
          </ui-form-field>
          <ui-form-field label="Beds" for="rm-cap" required>
            <input
              uiInput
              id="rm-cap"
              name="cap"
              type="number"
              min="1"
              max="30"
              [(ngModel)]="capacity"
            />
          </ui-form-field>
          <ui-form-field label="Monthly fee" for="rm-fee" hint="Per student.">
            <input uiInput id="rm-fee" name="fee" inputmode="decimal" [(ngModel)]="fee" />
          </ui-form-field>
        </div>
        <ui-form-field label="Notes" for="rm-notes">
          <input uiInput id="rm-notes" name="notes" maxlength="500" [(ngModel)]="notes" />
        </ui-form-field>
        @if (r) {
          <label class="flex items-center gap-2 text-sm">
            <input type="checkbox" uiCheckbox name="active" [(ngModel)]="active" />
            In use (untick to archive)
          </label>
        }
        <p class="text-xs text-fg-muted">
          The fee goes on residents’ invoices for every month they stay.
        </p>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class RoomDrawer {
  protected readonly data = inject<RoomFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Room>>(DialogRef);
  protected readonly r = this.data.room;
  protected roomNo = this.r?.room_no ?? '';
  protected floor = this.r?.floor ?? '';
  protected capacity: number | null = this.r?.capacity ?? 2;
  protected fee = this.r ? fromMinor(this.r.fee_minor).toString() : '';
  protected notes = this.r?.notes ?? '';
  protected active = this.r?.active ?? true;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    this.error.set(null);
    const cap = Number(this.capacity);
    if (!this.roomNo.trim()) return this.error.set('Give the room a number.');
    if (!this.floor.trim()) return this.error.set('Say which floor.');
    if (!Number.isInteger(cap) || cap < 1 || cap > 30)
      return this.error.set('A room has between 1 and 30 beds.');
    const fee = this.fee.toString().trim() ? toMinor(this.fee.toString()) : 0;
    if (fee === null || fee < 0) return this.error.set('Enter the monthly fee, like 8000.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          room_no: this.roomNo.trim(),
          floor: this.floor.trim(),
          capacity: cap,
          fee_minor: fee,
          notes: this.notes.trim() || null,
          active: this.active,
        }),
      );
    } catch (e) {
      this.error.set(hsError(e, 'Couldn’t save the room.'));
    } finally {
      this.saving.set(false);
    }
  }
}
