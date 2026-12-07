import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import {
  ACCOUNT_ERRORS,
  monthEnds,
  monthLabel,
  type FiscalYear,
} from '../data-access/accounts.models';
import { problemMessage } from '../../../core/http/problem';

export interface LockDrawerData {
  year: FiscalYear;
  lock: (through: string | null) => Promise<unknown>;
}

/** Close the books month by month: nothing can be posted on or before the locked day. */
@Component({
  selector: 'app-lock-drawer',
  imports: [FormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="'Lock months · ' + data.year.name"
      description="Locked months take no new or reversed vouchers. Unlock to correct them."
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <ui-form-field label="Locked through" for="lock-through">
        <select
          uiSelect
          id="lock-through"
          [ngModel]="through()"
          (ngModelChange)="through.set($event)"
        >
          <option value="">Nothing locked</option>
          @for (m of months; track m) {
            <option [value]="m">End of {{ label(m) }}</option>
          }
        </select>
      </ui-form-field>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" icon="lock" [loading]="saving()" (click)="submit()">
          Save
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class LockDrawer {
  protected readonly data = inject<LockDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly months = monthEnds(this.data.year.start_date, this.data.year.end_date);
  protected readonly label = monthLabel;
  protected readonly through = signal(this.data.year.locked_through ?? '');
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async submit(): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.lock(this.through() || null);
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
