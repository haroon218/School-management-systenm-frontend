import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { periodLabel, RUN_ERRORS } from '../data-access/payroll.models';

export interface RunDrawerData {
  create: (branchId: string, period: string, note?: string) => Promise<unknown>;
}

/** Start a payroll run for a branch and month; it's computed straight away. */
@Component({
  selector: 'app-run-drawer',
  imports: [FormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput, UiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      title="New payroll run"
      description="Payslips are worked out from salaries, unpaid leave and absences. You can recompute until it's approved."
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
        <ui-form-field label="Branch" for="run-branch" required>
          <select uiSelect id="run-branch" [(ngModel)]="branchId">
            @for (b of branches; track b.id) {
              <option [value]="b.id">{{ b.name }}</option>
            }
          </select>
        </ui-form-field>
        <ui-form-field label="Month" for="run-period" required>
          <select uiSelect id="run-period" [(ngModel)]="period">
            @for (p of periods; track p) {
              <option [value]="p">{{ label(p) }}</option>
            }
          </select>
        </ui-form-field>
        <ui-form-field label="Note" for="run-note">
          <input uiInput id="run-note" maxlength="500" [(ngModel)]="note" />
        </ui-form-field>
      </div>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">
          Create and compute
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class RunDrawer {
  protected readonly data = inject<RunDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly tenant = inject(TenantContext);
  protected readonly branches = this.tenant.branches();
  protected branchId = this.tenant.branchId() ?? this.branches[0]?.id ?? '';
  /** This month and the eleven before it; last month is the usual choice. */
  protected readonly periods = Array.from({ length: 12 }, (_, i) => {
    const [y, m] = todayIso().split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  });
  protected period = this.periods[1];
  protected note = '';
  protected readonly label = periodLabel;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async submit(): Promise<void> {
    if (!this.branchId || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.create(this.branchId, this.period, this.note.trim() || undefined);
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(RUN_ERRORS[p.code] ?? p.detail ?? 'Couldn’t create the run. Try again.');
    } finally {
      this.saving.set(false);
    }
  }
}
