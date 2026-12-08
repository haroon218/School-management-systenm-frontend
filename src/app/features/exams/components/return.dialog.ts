import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiButton, UiDialogShell, UiFormField, UiInput } from '../../../shared/ui';
import type { IconName } from '../../../shared/ui/icon/icons';

/** Wording for a reason prompt other than "Return to teacher". */
export interface ReasonDialogData {
  title: string;
  description: string;
  label: string;
  confirm: string;
  icon?: IconName;
  /** Allow closing with an empty reason (closes with ''). */
  optional?: boolean;
}

/**
 * Ask why: returning a mark sheet (data = the sheet's name), or any other reason prompt
 * (asking to reopen, declining). Closes with the trimmed reason, or undefined when cancelled.
 */
@Component({
  selector: 'app-return-dialog',
  imports: [FormsModule, UiButton, UiDialogShell, UiFormField, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-dialog-shell [title]="cfg.title" [description]="cfg.description">
      <ui-form-field [label]="cfg.label" for="ret-reason" [required]="!cfg.optional">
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
          [icon]="cfg.icon ?? 'rotate-ccw'"
          [disabled]="!cfg.optional && !reason().trim()"
          (click)="ref.close(reason().trim())"
        >
          {{ cfg.confirm }}
        </button>
      </div>
    </ui-dialog-shell>
  `,
})
export class ReturnDialog {
  private readonly data = inject<string | ReasonDialogData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<string>>(DialogRef);
  protected readonly reason = signal('');
  protected readonly cfg: ReasonDialogData =
    typeof this.data === 'string'
      ? {
          title: 'Return to teacher',
          description: this.data + ' goes back to draft so the teacher can correct it.',
          label: 'What needs fixing?',
          confirm: 'Return sheet',
        }
      : this.data;
}
