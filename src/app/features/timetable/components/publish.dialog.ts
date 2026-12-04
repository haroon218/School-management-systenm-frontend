import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiButton, UiDatePicker, UiDialogShell, UiFormField } from '../../../shared/ui';

export interface PublishDialogData {
  version: number;
  today: string;
  /** The current published version's start; the new one can't start earlier. */
  min: string | null;
  sectionLabel: string;
}

/** Ask for the date a timetable version takes effect. Closes with the date or undefined. */
@Component({
  selector: 'app-publish-dialog',
  imports: [FormsModule, UiButton, UiDatePicker, UiDialogShell, UiFormField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-dialog-shell
      [title]="'Publish version ' + data.version"
      [description]="
        data.sectionLabel + ' — teachers, rooms and attendance follow it from this date.'
      "
    >
      <ui-form-field
        label="Takes effect on"
        for="pub-date"
        hint="Earlier dates keep the previous version."
      >
        <ui-date-picker
          id="pub-date"
          [min]="data.min ?? undefined"
          [ngModel]="date()"
          (ngModelChange)="date.set($event)"
        />
      </ui-form-field>
      <div dialog-footer>
        <button uiButton variant="ghost" (click)="ref.close()">Cancel</button>
        <button uiButton icon="check" [disabled]="!date()" (click)="ref.close(date()!)">
          Publish
        </button>
      </div>
    </ui-dialog-shell>
  `,
})
export class PublishDialog {
  protected readonly data = inject<PublishDialogData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<string>>(DialogRef);
  protected readonly date = signal<string | null>(
    this.data.min && this.data.min > this.data.today ? this.data.min : this.data.today,
  );
}
