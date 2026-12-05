import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiCheckbox, UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiSwitch } from '../../../shared/ui/switch/switch';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import {
  PAYROLL_ERRORS,
  percentLabel,
  toBp,
  type SalaryComponent,
  type SalaryStructure,
  type SalaryStructureInput,
} from '../data-access/payroll.models';

export interface StructureDrawerData {
  structure: SalaryStructure | null;
  components: SalaryComponent[];
  save: (input: SalaryStructureInput) => Promise<unknown>;
}

interface Row {
  c: SalaryComponent;
  on: boolean;
  /** Default amount (fixed) or rate override (percentage) as typed; blank = none. */
  value: string;
}

/** Add or edit a salary structure: which components it has, with default amounts and rate overrides. */
@Component({
  selector: 'app-structure-drawer',
  imports: [
    FormsModule,
    UiButton,
    UiCheckbox,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSwitch,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.structure ? 'Edit structure' : 'Add structure'"
      description="Existing salaries keep their amounts; changes apply to new revisions."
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
          label="Name"
          for="ps-name"
          required
          [error]="tried() && !name.trim() ? 'Enter a name.' : null"
        >
          <input uiInput id="ps-name" maxlength="80" [(ngModel)]="name" />
        </ui-form-field>
        <ui-form-field label="Description" for="ps-desc">
          <input uiInput id="ps-desc" maxlength="500" [(ngModel)]="description" />
        </ui-form-field>

        <fieldset class="flex flex-col gap-2">
          <legend class="mb-1 text-sm font-medium text-fg">Components</legend>
          <p class="mb-1 text-xs text-fg-muted">
            Leave a fixed amount blank to enter it per person. Percentages use the component's rate
            unless you set one here.
          </p>
          @for (r of rows; track r.c.id) {
            <div
              class="grid grid-cols-[1fr_8rem] items-center gap-3 rounded-md border border-border px-3 py-2"
            >
              <label class="flex items-center gap-2 text-sm text-fg">
                <input
                  type="checkbox"
                  uiCheckbox
                  [(ngModel)]="r.on"
                  [disabled]="r.c.is_basic"
                  [attr.aria-label]="'Include ' + r.c.name"
                />
                <span>
                  {{ r.c.name }}
                  <span class="block text-xs text-fg-muted"
                    >{{ r.c.kind === 'earning' ? 'Earning' : 'Deduction' }} ·
                    {{
                      r.c.calc === 'fixed' ? 'fixed' : percentLabel(r.c.rate_bp ?? 0) + ' of basic'
                    }}</span
                  >
                </span>
              </label>
              @if (r.on && !r.c.is_basic) {
                <input
                  uiInput
                  inputmode="decimal"
                  [attr.aria-label]="
                    (r.c.calc === 'fixed' ? 'Default amount for ' : 'Rate % for ') + r.c.name
                  "
                  [placeholder]="
                    r.c.calc === 'fixed' ? 'Per person' : percentLabel(r.c.rate_bp ?? 0)
                  "
                  [(ngModel)]="r.value"
                />
              } @else if (r.c.is_basic) {
                <span class="text-right text-xs text-fg-muted">Per person</span>
              }
            </div>
          }
          @if (tried() && invalid()) {
            <p class="text-xs text-danger">{{ invalid() }}</p>
          }
        </fieldset>
        <ui-switch [(checked)]="active" description="Inactive structures can't be given to staff.">
          In use
        </ui-switch>
      </div>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class StructureDrawer {
  protected readonly data = inject<StructureDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly percentLabel = percentLabel;
  private readonly s = this.data.structure;
  protected name = this.s?.name ?? '';
  protected description = this.s?.description ?? '';
  protected active = this.s?.is_active ?? true;
  protected readonly rows: Row[] = this.data.components
    .filter((c) => c.is_active || this.s?.lines.some((l) => l.component_id === c.id))
    .map((c) => {
      const l = this.s?.lines.find((x) => x.component_id === c.id);
      const v =
        c.calc === 'fixed'
          ? l?.amount_minor != null
            ? fromMinor(l.amount_minor)
            : ''
          : l?.rate_bp != null
            ? String(l.rate_bp / 100)
            : '';
      return { c, on: c.is_basic || !!l, value: v };
    });
  protected readonly saving = signal(false);
  protected readonly tried = signal(false);
  protected readonly error = signal<string | null>(null);

  protected invalid(): string | null {
    for (const r of this.rows) {
      if (!r.on || r.c.is_basic || !r.value.trim()) continue;
      if (r.c.calc === 'fixed' && toMinor(r.value) === null)
        return `${r.c.name}: enter an amount with up to 2 decimals.`;
      if (r.c.calc !== 'fixed' && toBp(r.value) === null)
        return `${r.c.name}: enter a percentage with up to 2 decimals.`;
    }
    return null;
  }

  protected async submit(): Promise<void> {
    this.tried.set(true);
    if (!this.name.trim() || this.invalid() || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.save({
        name: this.name.trim(),
        description: this.description.trim() || undefined,
        is_active: this.active,
        lines: this.rows
          .filter((r) => r.on)
          .map((r) => {
            const v = r.value.trim();
            if (!v || r.c.is_basic) return { component_id: r.c.id };
            return r.c.calc === 'fixed'
              ? { component_id: r.c.id, amount_minor: toMinor(v)! }
              : { component_id: r.c.id, rate_bp: toBp(v)! };
          }),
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
