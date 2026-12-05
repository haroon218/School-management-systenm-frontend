import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { aError } from '../data-access/activities.models';
import type { Consent } from '../data-access/events.models';
import { ErrorAlert } from './error-alert';

export interface ConsentFormData {
  /** Drawer title, e.g. "Consent for Ahmed Khan". */
  title: string;
  description: string;
  /** Staff may also reset an answer to waiting. */
  allowPending: boolean;
  current: Consent | null;
  note: string;
  save: (status: Consent, note: string | null) => Promise<void>;
}

/** Give or decline consent (a family in the portal, or staff recording a paper slip). */
@Component({
  selector: 'app-consent-drawer',
  imports: [ErrorAlert, FormsModule, UiButton, UiDrawerShell, UiFormField, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell [title]="data.title" [description]="data.description">
      <app-error-alert [message]="error()" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <fieldset>
          <legend class="mb-2 text-sm font-medium text-fg">Answer</legend>
          <div class="flex flex-col gap-2">
            @for (o of options; track o[0]) {
              <label class="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="answer"
                  class="accent-primary-600"
                  [value]="o[0]"
                  [(ngModel)]="answer"
                />
                {{ o[1] }}
              </label>
            }
          </div>
        </fieldset>
        @if (answer !== 'pending') {
          <ui-form-field label="Note" for="cs-note" hint="Optional, like medicines or pick-up.">
            <textarea
              uiInput
              id="cs-note"
              name="note"
              rows="2"
              maxlength="500"
              [(ngModel)]="note"
            ></textarea>
          </ui-form-field>
        }
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class ConsentDrawer {
  protected readonly data = inject<ConsentFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly options: [Consent, string][] = [
    ['given', 'Give consent'],
    ['declined', 'Decline'],
    ...(this.data.allowPending ? ([['pending', 'Still waiting']] as [Consent, string][]) : []),
  ];
  protected answer: Consent =
    this.data.current && this.data.current !== 'pending' ? this.data.current : 'given';
  protected note = this.data.note;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    if (this.saving()) return;
    this.error.set(null);
    this.saving.set(true);
    try {
      await this.data.save(
        this.answer,
        this.answer === 'pending' ? null : this.note.trim() || null,
      );
      this.ref.close(true);
    } catch (e) {
      this.error.set(aError(e, 'Couldn’t save the answer.'));
    } finally {
      this.saving.set(false);
    }
  }
}
