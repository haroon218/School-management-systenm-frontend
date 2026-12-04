import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton, UiDialogShell, UiFormField, UiInput } from '../../../shared/ui';
import { FEES_ERRORS, type StudentDiscount } from '../data-access/fees.models';

export type DecideAction = 'approve' | 'reject' | 'revoke';

export interface DecideDialogData {
  discount: StudentDiscount;
  action: DecideAction;
  decide: (note: string) => Promise<unknown>;
}

const COPY: Record<DecideAction, { title: string; button: string; hint: string }> = {
  approve: { title: 'Approve', button: 'Approve', hint: 'Applies on the next invoices generated.' },
  reject: {
    title: 'Reject',
    button: 'Reject',
    hint: 'The person who requested it sees this note.',
  },
  revoke: { title: 'Revoke', button: 'Revoke', hint: 'Invoices already issued keep the discount.' },
};

/** Approve, reject or revoke a student discount with an optional note. */
@Component({
  selector: 'app-decide-dialog',
  imports: [FormsModule, UiButton, UiDialogShell, UiFormField, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-dialog-shell
      [title]="copy.title + ' ' + data.discount.discount_name + '?'"
      [description]="data.discount.student_name + ' · ' + data.discount.admission_no"
    >
      <p class="mb-3 text-sm text-fg-muted">“{{ data.discount.reason }}”</p>
      <ui-form-field label="Note" for="dd-note" [hint]="copy.hint" [error]="error()">
        <textarea uiInput id="dd-note" rows="3" [(ngModel)]="note"></textarea>
      </ui-form-field>
      <div dialog-footer>
        <button uiButton variant="ghost" (click)="ref.close(false)">Cancel</button>
        <button
          uiButton
          [variant]="data.action === 'approve' ? 'primary' : 'danger'"
          [loading]="saving()"
          (click)="go()"
        >
          {{ copy.button }}
        </button>
      </div>
    </ui-dialog-shell>
  `,
})
export class DecideDialog {
  protected readonly data = inject<DecideDialogData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly copy = COPY[this.data.action];
  protected note = '';
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async go(): Promise<void> {
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.decide(this.note.trim());
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(FEES_ERRORS[p.code] ?? p.detail ?? 'Could not save.');
    } finally {
      this.saving.set(false);
    }
  }
}
