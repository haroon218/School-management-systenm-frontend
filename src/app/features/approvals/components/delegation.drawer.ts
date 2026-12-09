import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { APPROVAL_ERRORS, type DelegationInput, type Person } from '../../../shared/approvals';
import {
  UiButton,
  UiDatePicker,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  UiInput,
  UiSelect,
  addDays,
  todayIso,
} from '../../../shared/ui';

export interface DelegationData {
  staff: Person[];
  /** The signed-in user, left out of the delegate list. */
  /** The signed-in user, left out of the delegate list. */
  me: { id: string; name: string };
  save: (input: DelegationInput) => Promise<unknown>;
}

/** Hand your approvals to a colleague while you're away. */
@Component({
  selector: 'app-delegation-drawer',
  imports: [
    FormsModule,
    UiButton,
    UiDatePicker,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      title="Delegate approvals"
      description="While it lasts, they can decide every step waiting for you. You still can too."
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <div class="flex flex-col gap-4">
        <ui-form-field
          label="Who approves for you"
          for="dg-who"
          required
          [error]="tried() && !delegate ? 'Pick a colleague.' : null"
        >
          <select uiSelect id="dg-who" [(ngModel)]="delegate">
            <option value="">Pick a colleague</option>
            @for (p of people; track p.id) {
              <option [value]="p.id">{{ p.name }}</option>
            }
          </select>
        </ui-form-field>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="From" for="dg-from" required>
            <ui-date-picker id="dg-from" [(ngModel)]="from" [min]="today" />
          </ui-form-field>
          <ui-form-field
            label="Until"
            for="dg-to"
            required
            [error]="tried() && rangeError() ? rangeError() : null"
          >
            <ui-date-picker id="dg-to" [(ngModel)]="to" [min]="from || today" />
          </ui-form-field>
        </div>
        <ui-form-field label="Note" for="dg-note" hint="Optional, e.g. 'On leave'">
          <input uiInput id="dg-note" maxlength="200" [(ngModel)]="note" />
        </ui-form-field>
      </div>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">Delegate</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class DelegationDrawer {
  protected readonly data = inject<DelegationData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly people = this.data.staff.filter(
    (p) => p.id !== this.data.me.id && p.name !== this.data.me.name,
  );
  protected readonly today = todayIso();
  protected delegate = '';
  protected from = this.today;
  protected to = addDays(this.today, 6);
  protected note = '';
  protected readonly tried = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected rangeError(): string {
    if (!this.from || !this.to) return 'Pick both days.';
    if (this.to < this.from) return "The last day can't be before the first.";
    if (this.to > addDays(this.from, 180)) return 'Up to 180 days at a time.';
    return '';
  }

  protected async submit(): Promise<void> {
    this.tried.set(true);
    if (this.saving() || !this.delegate || this.rangeError()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.save({
        delegate_id: this.delegate,
        starts_on: this.from,
        ends_on: this.to,
        note: this.note.trim() || undefined,
      });
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(
        APPROVAL_ERRORS[p.code] ?? p.errors?.[0]?.message ?? p.detail ?? 'Couldn’t save.',
      );
    } finally {
      this.saving.set(false);
    }
  }
}
