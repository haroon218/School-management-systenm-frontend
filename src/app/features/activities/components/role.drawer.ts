import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { aError } from '../data-access/activities.models';
import { ErrorAlert } from './error-alert';

export interface RoleFormData {
  name: string;
  role: string;
  save: (role: string | null) => Promise<void>;
}

/** Change a member's or participant's role (Captain, Secretary…). */
@Component({
  selector: 'app-role-drawer',
  imports: [ErrorAlert, FormsModule, UiButton, UiDrawerShell, UiFormField, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell title="Change role" [description]="data.name">
      <app-error-alert [message]="error()" />
      <form novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field label="Role" for="rl-role" hint="Leave empty for an ordinary member.">
          <input uiInput id="rl-role" name="role" maxlength="50" [(ngModel)]="role" />
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class RoleDrawer {
  protected readonly data = inject<RoleFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected role = this.data.role;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    if (this.saving()) return;
    this.error.set(null);
    this.saving.set(true);
    try {
      await this.data.save(this.role.trim() || null);
      this.ref.close(true);
    } catch (e) {
      this.error.set(aError(e, 'Couldn’t save the role.'));
    } finally {
      this.saving.set(false);
    }
  }
}
