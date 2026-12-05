import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { foError, type Complaint, type ComplaintStatus } from '../data-access/front-office.models';

export interface StatusData {
  complaint: Complaint;
  to: ComplaintStatus;
  save: (note: string) => Promise<Complaint>;
}

const COPY: Record<string, { title: string; label: string; action: string; required: boolean }> = {
  in_progress: { title: 'Start work', label: 'Note', action: 'Start work', required: false },
  resolved: { title: 'Resolve', label: 'How was it resolved?', action: 'Resolve', required: true },
  closed: { title: 'Close', label: 'Note', action: 'Close complaint', required: false },
  reopen: { title: 'Reopen', label: 'Why reopen it?', action: 'Reopen', required: false },
};

/** Move a complaint along, with a note the family will see (closing is final). */
@Component({
  selector: 'app-status-drawer',
  imports: [FormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell [title]="copy.title" [description]="c.complaint_no + ' · ' + c.subject">
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      @if (data.to === 'closed') {
        <p class="mb-4 text-sm text-fg-muted">
          A closed complaint can’t be reopened or replied to.
        </p>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field
          [label]="copy.label"
          for="st-note"
          [required]="copy.required"
          hint="The family sees this note."
        >
          <textarea
            uiInput
            id="st-note"
            name="note"
            rows="4"
            maxlength="5000"
            [(ngModel)]="note"
          ></textarea>
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button
          uiButton
          type="button"
          [variant]="data.to === 'closed' ? 'danger' : 'primary'"
          [loading]="saving()"
          (click)="save()"
        >
          {{ copy.action }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class StatusDrawer {
  protected readonly data = inject<StatusData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Complaint>>(DialogRef);
  protected readonly c = this.data.complaint;
  protected readonly copy =
    COPY[this.c.status === 'resolved' && this.data.to === 'in_progress' ? 'reopen' : this.data.to];
  protected note = '';
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    this.error.set(null);
    if (this.copy.required && !this.note.trim()) return this.error.set('Say how it was resolved.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(await this.data.save(this.note.trim()));
    } catch (e) {
      this.error.set(foError(e, 'Couldn’t save.'));
    } finally {
      this.saving.set(false);
    }
  }
}
