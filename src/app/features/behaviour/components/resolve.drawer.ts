import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { bError, type Incident } from '../data-access/behaviour.models';
import { ErrorAlert } from './error-alert';

export interface ResolveFormData {
  name: string;
  save: (resolution: string) => Promise<Incident>;
}

/** Close an incident with a note on how it ended. */
@Component({
  selector: 'app-resolve-drawer',
  imports: [ErrorAlert, FormsModule, UiButton, UiDrawerShell, UiFormField, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell title="Resolve incident" [description]="data.name">
      <app-error-alert [message]="error()" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field label="How was it resolved?" for="dr-note" required>
          <textarea
            uiInput
            id="dr-note"
            name="resolution"
            rows="4"
            maxlength="2000"
            [(ngModel)]="resolution"
          ></textarea>
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Resolve</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class ResolveDrawer {
  protected readonly data = inject<ResolveFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Incident>>(DialogRef);
  protected resolution = '';
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    this.error.set(null);
    if (!this.resolution.trim()) return this.error.set('Say how the incident was resolved.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(await this.data.save(this.resolution.trim()));
    } catch (e) {
      this.error.set(bError(e, 'Couldn’t resolve it.'));
    } finally {
      this.saving.set(false);
    }
  }
}
