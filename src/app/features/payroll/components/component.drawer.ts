import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiSwitch } from '../../../shared/ui/switch/switch';
import {
  PAYROLL_ERRORS,
  toBp,
  type CalcType,
  type ComponentKind,
  type SalaryComponent,
  type SalaryComponentInput,
} from '../data-access/payroll.models';

export interface ComponentDrawerData {
  component: SalaryComponent | null;
  nextSort: number;
  save: (input: SalaryComponentInput) => Promise<unknown>;
}

/** Add or edit a salary component: earning or deduction, fixed or a percentage of basic. */
@Component({
  selector: 'app-component-drawer',
  imports: [FormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput, UiSelect, UiSwitch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.component ? 'Edit component' : 'Add component'"
      description="Changes apply to salary revisions made from now on."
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
        <div class="grid grid-cols-[1fr_7rem] gap-3">
          <ui-form-field
            label="Name"
            for="pc-name"
            required
            [error]="tried() && !name.trim() ? 'Enter a name.' : null"
          >
            <input uiInput id="pc-name" maxlength="60" [(ngModel)]="name" />
          </ui-form-field>
          <ui-form-field
            label="Code"
            for="pc-code"
            hint="e.g. HRA"
            [error]="tried() && code.trim() && !codeOk() ? 'Letters, digits, _' : null"
          >
            <input uiInput id="pc-code" maxlength="12" [(ngModel)]="code" />
          </ui-form-field>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Type" for="pc-kind">
            <select uiSelect id="pc-kind" [(ngModel)]="kind" [disabled]="basic">
              <option value="earning">Earning</option>
              <option value="deduction">Deduction</option>
            </select>
          </ui-form-field>
          <ui-form-field label="Calculation" for="pc-calc">
            <select uiSelect id="pc-calc" [(ngModel)]="calc" [disabled]="basic">
              <option value="fixed">Fixed amount</option>
              <option value="percent_of_basic">% of basic</option>
            </select>
          </ui-form-field>
        </div>
        @if (calc === 'percent_of_basic') {
          <ui-form-field
            label="Percentage of basic"
            for="pc-rate"
            required
            hint="Structures can override it"
            [error]="tried() && toBp(rate) === null ? 'Up to 2 decimals, e.g. 8.33' : null"
          >
            <input uiInput id="pc-rate" inputmode="decimal" [(ngModel)]="rate" />
          </ui-form-field>
        }
        @if (basic) {
          <p class="text-sm text-fg-muted">
            Basic salary is always a fixed earning; other percentages are worked out from it.
          </p>
        }
        <ui-switch [(checked)]="taxable" description="Counts towards taxable income.">
          Taxable
        </ui-switch>
        @if (!basic) {
          <ui-switch
            [(checked)]="active"
            description="Inactive components can't be added to structures."
          >
            In use
          </ui-switch>
        }
      </div>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class ComponentDrawer {
  protected readonly data = inject<ComponentDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly toBp = toBp;
  private readonly c = this.data.component;
  protected readonly basic = !!this.c?.is_basic;
  protected name = this.c?.name ?? '';
  protected code = this.c?.code ?? '';
  protected kind: ComponentKind = this.c?.kind ?? 'earning';
  protected calc: CalcType = this.c?.calc ?? 'fixed';
  protected rate = this.c?.rate_bp != null ? String(this.c.rate_bp / 100) : '';
  protected taxable = this.c?.is_taxable ?? true;
  protected active = this.c?.is_active ?? true;
  protected readonly saving = signal(false);
  protected readonly tried = signal(false);
  protected readonly error = signal<string | null>(null);

  protected codeOk(): boolean {
    return /^[A-Za-z0-9_]{1,12}$/.test(this.code.trim());
  }

  protected async submit(): Promise<void> {
    this.tried.set(true);
    if (!this.name.trim() || this.saving()) return;
    if (this.code.trim() && !this.codeOk()) return;
    const bp = this.calc === 'percent_of_basic' ? toBp(this.rate) : null;
    if (this.calc === 'percent_of_basic' && bp === null) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.save({
        name: this.name.trim(),
        code: this.code.trim().toUpperCase() || undefined,
        kind: this.kind,
        calc: this.calc,
        rate_bp: bp ?? undefined,
        is_taxable: this.taxable,
        is_active: this.basic || this.active,
        sort: this.c?.sort ?? this.data.nextSort,
      });
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(PAYROLL_ERRORS[p.code] ?? p.detail ?? 'Couldn’t save. Try again.');
    } finally {
      this.saving.set(false);
    }
  }
}
