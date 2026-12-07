import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import {
  UiCheckbox,
  UiFormField,
  UiInput,
  UiSelect,
} from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { toMinor } from '../../../shared/utils/money';
import {
  LIB_ERRORS,
  type Issue,
  type ReturnCondition,
  type ReturnInput,
} from '../data-access/library.models';
import { problemMessage } from '../../../core/http/problem';

export interface ReturnFormData {
  issue: Issue;
  save: (input: ReturnInput) => Promise<Issue>;
}

/** Take a book back, noting damage or loss and waiving the fine if the librarian chooses. */
@Component({
  selector: 'app-return-drawer',
  imports: [
    FormsModule,
    MoneyPipe,
    UiButton,
    UiCheckbox,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell title="Return book" [description]="i.title + ' · ' + i.accession_no">
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <p class="mb-4 text-sm text-fg-muted">
        Borrowed by <span class="font-medium text-fg">{{ i.borrower_name }}</span>
        @if (i.overdue) {
          · <span class="text-danger">{{ i.days_overdue }} days overdue</span>; the overdue fine is
          worked out from the library policy.
        }
      </p>
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field label="Condition" for="rt-cond">
          <select uiSelect id="rt-cond" name="cond" [(ngModel)]="condition">
            <option value="ok">Fine</option>
            <option value="damaged">Damaged</option>
            <option value="lost">Lost</option>
          </select>
        </ui-form-field>
        @if (condition !== 'ok') {
          <ui-form-field
            label="Charge"
            for="rt-charge"
            [hint]="
              condition === 'lost'
                ? 'Leave blank to charge the copy price' +
                  (data.price !== null ? ' (' + (data.price | money) + ')' : '')
                : 'Repair or replacement charge, if any'
            "
          >
            <input uiInput id="rt-charge" name="charge" inputmode="decimal" [(ngModel)]="charge" />
          </ui-form-field>
        }
        <label class="flex items-center gap-2 text-sm text-fg">
          <input type="checkbox" uiCheckbox name="waive" [(ngModel)]="waive" />
          Waive any fine or charge
        </label>
        <ui-form-field label="Note" for="rt-note">
          <input uiInput id="rt-note" name="note" maxlength="500" [(ngModel)]="note" />
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Return</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class ReturnDrawer {
  protected readonly data = inject<ReturnFormData & { price: number | null }>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Issue>>(DialogRef);
  protected readonly i = this.data.issue;
  protected condition: ReturnCondition = 'ok';
  protected charge = '';
  protected waive = false;
  protected note = '';
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    this.error.set(null);
    const input: ReturnInput = {
      issue_id: this.i.id,
      condition: this.condition,
      waive_fine: this.waive,
    };
    if (this.condition !== 'ok' && this.charge.trim()) {
      const c = toMinor(this.charge);
      if (c === null) return this.error.set('Enter the charge as an amount, like 450.');
      input.charge_minor = c;
    }
    if (this.note.trim()) input.note = this.note.trim();
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(await this.data.save(input));
    } catch (e) {
      const p = toProblem(e);
      this.error.set(problemMessage(p, { codes: LIB_ERRORS, fallback: 'Couldn’t return it.' }));
    } finally {
      this.saving.set(false);
    }
  }
}
