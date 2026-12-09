import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { RUN_ERRORS, type PayrollRun } from '../data-access/payroll.models';

export interface PayDrawerData {
  run: PayrollRun;
  pay: (paidOn: string, reference?: string) => Promise<unknown>;
}

/** Record that an approved run's salaries went out; staff with a login are told their payslip is ready. */
@Component({
  selector: 'app-pay-drawer',
  imports: [
    FormsModule,
    MoneyPipe,
    UiButton,
    UiDatePicker,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      title="Mark as paid"
      [description]="data.run.employees + ' payslips · ' + (data.run.net_minor | money) + ' net'"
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
          label="Paid on"
          for="pay-date"
          required
          [error]="tried() && !paidOn() ? 'Pick a date.' : null"
        >
          <ui-date-picker id="pay-date" [ngModel]="paidOn()" (ngModelChange)="paidOn.set($event)" />
        </ui-form-field>
        <ui-form-field label="Reference" for="pay-ref" hint="Bank batch or cheque numbers">
          <input uiInput id="pay-ref" maxlength="120" [(ngModel)]="reference" />
        </ui-form-field>
        @if (data.run.held_count) {
          <p
            role="status"
            class="flex items-start gap-2 rounded-md bg-warning-soft px-3 py-2 text-sm text-fg"
            data-testid="pay-held-note"
          >
            <ui-icon name="warning" [size]="16" class="mt-0.5 shrink-0 text-warning" />
            {{ data.run.held_count }} held
            {{ data.run.held_count === 1 ? 'payslip is' : 'payslips are' }} left unpaid until
            released.
          </p>
        }
        <p class="text-sm text-fg-muted">
          Staff with a login get a notification and can download their payslip.
        </p>
      </div>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">Mark paid</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class PayDrawer {
  protected readonly data = inject<PayDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly paidOn = signal(todayIso());
  protected reference = '';
  protected readonly saving = signal(false);
  protected readonly tried = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async submit(): Promise<void> {
    this.tried.set(true);
    if (!this.paidOn() || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.pay(this.paidOn(), this.reference.trim() || undefined);
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(RUN_ERRORS[p.code] ?? p.detail ?? 'Couldn’t save. Try again.');
    } finally {
      this.saving.set(false);
    }
  }
}
