import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { UiButton, UiDialogShell, UiFormField, UiInput } from '../../../shared/ui';
import { DocumentsApi } from '../data-access/documents.api';
import { DOC_ERRORS, type Issued } from '../data-access/documents.models';
import { problemMessage } from '../../../core/http/problem';

/** Revoke a certificate with a reason; resolves with the updated certificate. */
@Component({
  selector: 'app-revoke-dialog',
  imports: [FormsModule, UiButton, UiDialogShell, UiFormField, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-dialog-shell
      title="Revoke certificate"
      [description]="data.serial_no + ' · ' + data.student_name"
    >
      <p class="mb-4 text-sm text-fg-muted">
        Anyone who scans its QR code will see it as revoked, and printed copies carry a “Revoked”
        stamp. This can't be undone; issue a new certificate if needed.
      </p>
      <ui-form-field label="Reason" for="rv-reason" required [error]="error()">
        <textarea
          uiInput
          id="rv-reason"
          name="reason"
          rows="3"
          maxlength="500"
          [ngModel]="reason()"
          (ngModelChange)="reason.set($event); error.set(null)"
        ></textarea>
      </ui-form-field>
      <div dialog-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton variant="danger" type="button" [loading]="saving()" (click)="submit()">
          Revoke
        </button>
      </div>
    </ui-dialog-shell>
  `,
})
export class RevokeDialog {
  protected readonly data = inject<Issued>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Issued>>(DialogRef);
  private readonly api = inject(DocumentsApi);
  protected readonly reason = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);

  protected async submit(): Promise<void> {
    if (!this.reason().trim()) {
      this.error.set('Say why the certificate is revoked.');
      return;
    }
    this.saving.set(true);
    try {
      this.ref.close(await firstValueFrom(this.api.revoke(this.data.id, this.reason().trim())));
    } catch (e) {
      const p = toProblem(e);
      this.error.set(problemMessage(p, { codes: DOC_ERRORS, fallback: 'Something went wrong.' }));
    } finally {
      this.saving.set(false);
    }
  }
}
