import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiButton, UiDialogShell, UiFormField, UiInput } from '../../../shared/ui';

/** Ask why a mark sheet goes back to the teacher. Closes with the reason or undefined. */
@Component({
  selector: 'app-return-dialog',
  imports: [FormsModule, UiButton, UiDialogShell, UiFormField, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-dialog-shell
      title="Return to teacher"
      [description]="data + ' goes back to draft so the teacher can correct it.'"
    >
      <ui-form-field label="What needs fixing?" for="ret-reason" required>
        <textarea
          uiInput
          id="ret-reason"
          rows="3"
          maxlength="300"
          [ngModel]="reason()"
          (ngModelChange)="reason.set($event)"
        ></textarea>
      </ui-form-field>
      <div dialog-footer>
        <button uiButton variant="ghost" (click)="ref.close()">Cancel</button>
        <button
          uiButton
          icon="rotate-ccw"
          [disabled]="!reason().trim()"
          (click)="ref.close(reason().trim())"
        >
          Return sheet
        </button>
      </div>
    </ui-dialog-shell>
  `,
})
export class ReturnDialog {
  protected readonly data = inject<string>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<string>>(DialogRef);
  protected readonly reason = signal('');
}
