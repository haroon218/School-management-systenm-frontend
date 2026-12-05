import { DatePipe } from '@angular/common';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { hsError, type Outpass } from '../data-access/hostel.models';
import { HsError } from './error-alert';

export interface DecideData {
  pass: Outpass;
  /** decide = approve or turn down a request; cancel = withdraw an unused pass. */
  mode: 'decide' | 'cancel';
  save: (approve: boolean, note: string) => Promise<Outpass>;
}

/** Approve or turn down a family's out-pass request, or cancel a pass. */
@Component({
  selector: 'app-decide-drawer',
  imports: [DatePipe, FormsModule, HsError, UiButton, UiDrawerShell, UiFormField, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="(mode === 'decide' ? 'Out-pass for ' : 'Cancel out-pass for ') + p.student_name"
      [description]="p.reason"
    >
      <app-hs-error [message]="error()" />
      <dl class="mb-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt class="text-fg-muted">Leaves</dt>
        <dd>{{ p.out_at | date: 'EEE d MMM, h:mm a' }}</dd>
        <dt class="text-fg-muted">Back by</dt>
        <dd>{{ p.expected_in_at | date: 'EEE d MMM, h:mm a' }}</dd>
        @if (p.escort_name) {
          <dt class="text-fg-muted">Picked up by</dt>
          <dd>{{ p.escort_name }}</dd>
        }
        @if (p.requested_by_name) {
          <dt class="text-fg-muted">Asked by</dt>
          <dd>{{ p.requested_by_name }}</dd>
        }
      </dl>
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault()">
        <ui-form-field
          label="Note"
          for="dc-note"
          [hint]="mode === 'decide' ? 'The family sees this.' : ''"
        >
          <textarea uiInput id="dc-note" name="note" rows="3" maxlength="300" [(ngModel)]="note">
          </textarea>
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Close</button>
        @if (mode === 'decide') {
          <button
            uiButton
            variant="outline"
            type="button"
            [loading]="saving() === 'no'"
            (click)="save(false)"
          >
            Turn down
          </button>
          <button uiButton type="button" [loading]="saving() === 'yes'" (click)="save(true)">
            Approve
          </button>
        } @else {
          <button
            uiButton
            variant="danger"
            type="button"
            [loading]="saving() === 'no'"
            (click)="save(false)"
          >
            Cancel out-pass
          </button>
        }
      </div>
    </ui-drawer-shell>
  `,
})
export class DecideDrawer {
  protected readonly data = inject<DecideData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Outpass>>(DialogRef);
  protected readonly p = this.data.pass;
  protected readonly mode = this.data.mode;
  protected note = '';
  protected readonly saving = signal<'yes' | 'no' | null>(null);
  protected readonly error = signal<string | null>(null);

  protected async save(approve: boolean): Promise<void> {
    if (this.saving()) return;
    this.error.set(null);
    this.saving.set(approve ? 'yes' : 'no');
    try {
      this.ref.close(await this.data.save(approve, this.note.trim()));
    } catch (e) {
      this.error.set(hsError(e, 'Couldn’t save.'));
    } finally {
      this.saving.set(null);
    }
  }
}
