import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { ACCOUNT_ERRORS, isMonthEnd, type FiscalYearInput } from '../data-access/accounts.models';
import { problemMessage } from '../../../core/http/problem';

export interface FiscalYearDrawerData {
  /** Suggested year (the one after the latest). */
  suggested: FiscalYearInput;
  create: (input: FiscalYearInput) => Promise<unknown>;
}

/** Add a fiscal year: from the 1st of a month to a month end, up to 18 months. */
@Component({
  selector: 'app-fiscal-year-drawer',
  imports: [FormsModule, UiButton, UiDatePicker, UiDrawerShell, UiFormField, UiIcon, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      title="New fiscal year"
      description="Vouchers can only be dated inside a fiscal year."
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); submit()">
        <ui-form-field
          label="Name"
          for="fy-name"
          required
          [error]="tried() && !name().trim() ? 'Enter a name.' : null"
        >
          <input
            uiInput
            id="fy-name"
            name="name"
            maxlength="40"
            [ngModel]="name()"
            (ngModelChange)="name.set($event)"
          />
        </ui-form-field>
        <div class="grid gap-4 sm:grid-cols-2">
          <ui-form-field
            label="Starts"
            for="fy-start"
            required
            [error]="tried() ? startError() : null"
          >
            <ui-date-picker
              id="fy-start"
              name="start"
              [ngModel]="start()"
              (ngModelChange)="start.set($event)"
            />
          </ui-form-field>
          <ui-form-field label="Ends" for="fy-end" required [error]="tried() ? endError() : null">
            <ui-date-picker
              id="fy-end"
              name="end"
              [ngModel]="end()"
              (ngModelChange)="end.set($event)"
            />
          </ui-form-field>
        </div>
        <button type="submit" hidden></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">Add year</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class FiscalYearDrawer {
  protected readonly data = inject<FiscalYearDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly name = signal(this.data.suggested.name);
  protected readonly start = signal<string | null>(this.data.suggested.start_date);
  protected readonly end = signal<string | null>(this.data.suggested.end_date);
  protected readonly tried = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected startError(): string | null {
    const s = this.start();
    if (!s) return 'Choose a start date.';
    return s.endsWith('-01') ? null : 'Start on the 1st of a month.';
  }

  protected endError(): string | null {
    const e = this.end();
    if (!e) return 'Choose an end date.';
    if (!isMonthEnd(e)) return 'End on the last day of a month.';
    return this.start() && e <= this.start()! ? 'End after the start.' : null;
  }

  protected async submit(): Promise<void> {
    this.tried.set(true);
    if (!this.name().trim() || this.startError() || this.endError() || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.create({
        name: this.name().trim(),
        start_date: this.start()!,
        end_date: this.end()!,
      });
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(
        problemMessage(p, { codes: ACCOUNT_ERRORS, fallback: 'Couldn’t save. Try again.' }),
      );
    } finally {
      this.saving.set(false);
    }
  }
}
