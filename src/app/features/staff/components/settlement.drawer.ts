import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { type EmployeeExit, type SettlementStatus } from '../data-access/staff.models';

export interface SettlementDrawerData {
  employee: string;
  exit: EmployeeExit;
  save: (status: SettlementStatus, note: string) => Promise<unknown>;
}

/** Mark the final settlement as done, waived, or back to pending. */
@Component({
  selector: 'app-settlement-drawer',
  imports: [FormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput, UiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell title="Final settlement" [description]="data.employee">
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <p class="mb-4 text-sm text-fg-muted">
        Record that final pay, dues and leave encashment were cleared. Once settled, the exit can’t
        be undone.
      </p>
      <div class="flex flex-col gap-4">
        <ui-form-field label="Status" for="st-status" required>
          <select uiSelect id="st-status" [(ngModel)]="status" [disabled]="saving()">
            <option value="settled">Settled</option>
            <option value="waived">Waived (nothing owed)</option>
            <option value="pending">Pending</option>
          </select>
        </ui-form-field>
        <ui-form-field label="Note" for="st-note" hint="e.g. cheque number, amount, dues recovered">
          <textarea
            uiInput
            id="st-note"
            rows="3"
            maxlength="1000"
            [(ngModel)]="note"
            [disabled]="saving()"
          ></textarea>
        </ui-form-field>
      </div>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class SettlementDrawer {
  protected readonly data = inject<SettlementDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected status: SettlementStatus =
    this.data.exit.settlement_status === 'pending' ? 'settled' : this.data.exit.settlement_status;
  protected note = this.data.exit.settlement_note ?? '';
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async submit(): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.save(this.status, this.note.trim());
      this.ref.close(true);
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Couldn’t save. Try again.');
    } finally {
      this.saving.set(false);
    }
  }
}
