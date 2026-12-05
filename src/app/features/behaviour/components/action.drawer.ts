import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import {
  ACTIONS,
  bError,
  type ActionInput,
  type ActionKind,
  type Incident,
} from '../data-access/behaviour.models';
import { ErrorAlert } from './error-alert';

export interface ActionFormData {
  name: string;
  save: (input: ActionInput) => Promise<Incident>;
}

/** Record what was done about an incident. */
@Component({
  selector: 'app-action-drawer',
  imports: [
    ErrorAlert,
    FormsModule,
    UiButton,
    UiDatePicker,
    UiDrawerShell,
    UiFormField,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell title="Record an action" [description]="data.name">
      <app-error-alert [message]="error()" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field label="Action" for="da-kind" required>
          <select uiSelect id="da-kind" name="action" [(ngModel)]="action">
            @for (a of actions; track a[0]) {
              <option [value]="a[0]">{{ a[1] }}</option>
            }
          </select>
        </ui-form-field>
        <ui-form-field label="Details" for="da-details">
          <textarea
            uiInput
            id="da-details"
            name="details"
            rows="3"
            maxlength="1000"
            [(ngModel)]="details"
          ></textarea>
        </ui-form-field>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="From" for="da-from" [required]="action === 'suspension'">
            <ui-date-picker id="da-from" name="from" [(ngModel)]="startsOn" />
          </ui-form-field>
          <ui-form-field label="Until" for="da-to" [required]="action === 'suspension'">
            <ui-date-picker id="da-to" name="to" [min]="startsOn ?? ''" [(ngModel)]="endsOn" />
          </ui-form-field>
        </div>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Record</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class ActionDrawer {
  protected readonly data = inject<ActionFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Incident>>(DialogRef);
  protected readonly actions = ACTIONS;
  protected action: ActionKind = 'warning';
  protected details = '';
  protected startsOn: string | null = null;
  protected endsOn: string | null = null;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    this.error.set(null);
    if (this.action === 'suspension' && (!this.startsOn || !this.endsOn))
      return this.error.set('A suspension needs a start and an end date.');
    if (this.startsOn && this.endsOn && this.endsOn < this.startsOn)
      return this.error.set('The end date must be on or after the start date.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          action: this.action,
          details: this.details.trim() || null,
          starts_on: this.startsOn || null,
          ends_on: this.endsOn || null,
        }),
      );
    } catch (e) {
      this.error.set(bError(e, 'Couldn’t record it.'));
    } finally {
      this.saving.set(false);
    }
  }
}
