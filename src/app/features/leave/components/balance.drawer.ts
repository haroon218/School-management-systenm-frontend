import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { daysLabel, isHalfStep, type LeaveBalance } from '../data-access/leave.models';

export interface BalanceData {
  employee: string;
  year: number;
  balance: LeaveBalance;
  save: (allocated: number, carried: number) => Promise<unknown>;
}

/** Adjust one employee's allocation and carried-forward days for a leave type and year. */
@Component({
  selector: 'app-leave-balance-drawer',
  imports: [FormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="'Adjust ' + data.balance.name.toLowerCase()"
      [description]="data.employee + ' · ' + data.year"
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <p class="mb-4 text-sm text-fg-muted">
        Used so far: {{ used }}{{ data.balance.pending ? ', pending: ' + pending : '' }}.
      </p>
      <div class="grid grid-cols-2 gap-3">
        <ui-form-field
          label="Allocated"
          for="bal-alloc"
          [error]="tried() && !isHalfStep(allocated) ? 'Whole or half days.' : null"
        >
          <input uiInput id="bal-alloc" type="number" min="0" step="0.5" [(ngModel)]="allocated" />
        </ui-form-field>
        <ui-form-field
          label="Carried forward"
          for="bal-carry"
          [error]="tried() && !isHalfStep(carried) ? 'Whole or half days.' : null"
        >
          <input uiInput id="bal-carry" type="number" min="0" step="0.5" [(ngModel)]="carried" />
        </ui-form-field>
      </div>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class BalanceDrawer {
  protected readonly data = inject<BalanceData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly isHalfStep = isHalfStep;
  protected readonly used = daysLabel(this.data.balance.used);
  protected readonly pending = daysLabel(this.data.balance.pending);
  protected allocated = this.data.balance.allocated;
  protected carried = this.data.balance.carried;
  protected readonly saving = signal(false);
  protected readonly tried = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async submit(): Promise<void> {
    this.tried.set(true);
    if (this.saving() || !isHalfStep(this.allocated) || !isHalfStep(this.carried)) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.save(this.allocated, this.carried);
      this.ref.close(true);
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Couldn’t save. Try again.');
    } finally {
      this.saving.set(false);
    }
  }
}
