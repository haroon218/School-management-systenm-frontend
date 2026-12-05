import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { foError, type Postal } from '../data-access/front-office.models';

export interface HandoverData {
  post: Postal;
  save: (to: string) => Promise<Postal>;
}

/** Record who collected incoming post from the desk. */
@Component({
  selector: 'app-handover-drawer',
  imports: [FormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell title="Hand over" [description]="'From ' + data.post.party">
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field label="Handed to" for="ho-to" required>
          <input uiInput id="ho-to" name="to" maxlength="100" [(ngModel)]="to" />
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Hand over</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class HandoverDrawer {
  protected readonly data = inject<HandoverData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Postal>>(DialogRef);
  protected to = this.data.post.internal_party;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    this.error.set(null);
    if (!this.to.trim()) return this.error.set('Enter who collected it.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(await this.data.save(this.to.trim()));
    } catch (e) {
      this.error.set(foError(e, 'Couldn’t save.'));
    } finally {
      this.saving.set(false);
    }
  }
}
