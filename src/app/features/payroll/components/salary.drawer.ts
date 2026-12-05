import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import {
  addDays,
  formatDate,
  startOfMonth,
  addMonths,
  todayIso,
} from '../../../shared/ui/date-picker/date-utils';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import {
  amountComponents,
  computeSalary,
  isBreakdown,
  PAYROLL_ERRORS,
  percentLabel,
  type EmployeeSalary,
  type SalaryComponent,
  type SalaryRevisionInput,
  type SalaryStructure,
} from '../data-access/payroll.models';

export interface SalaryDrawerData {
  salary: EmployeeSalary;
  components: SalaryComponent[];
  structures: SalaryStructure[];
  save: (input: SalaryRevisionInput) => Promise<unknown>;
}

/** Set or revise an employee's salary: structure, start date and per-person amounts, with a live breakdown. */
@Component({
  selector: 'app-salary-drawer',
  imports: [
    FormsModule,
    MoneyPipe,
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
      [title]="latest ? 'Revise salary' : 'Set salary'"
      [description]="data.salary.employee_name + ' · ' + data.salary.employee_code"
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
        <div class="grid gap-3 sm:grid-cols-2">
          <ui-form-field label="Structure" for="sal-structure" required>
            <select
              uiSelect
              id="sal-structure"
              [ngModel]="structureId()"
              (ngModelChange)="pick($event)"
            >
              @for (s of activeStructures; track s.id) {
                <option [value]="s.id">{{ s.name }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field
            label="Effective from"
            for="sal-from"
            required
            [error]="fromError()"
            [hint]="latest ? 'The current salary ends the day before' : undefined"
          >
            <ui-date-picker
              id="sal-from"
              [ngModel]="from()"
              (ngModelChange)="from.set($event)"
              [min]="minFrom || undefined"
            />
          </ui-form-field>
        </div>

        @if (structure(); as s) {
          <div class="grid gap-3 sm:grid-cols-2">
            @for (a of inputs(); track a.component.id) {
              <ui-form-field
                [label]="a.component.name"
                [for]="'sal-' + a.component.code"
                [required]="a.default === null"
                [hint]="a.default !== null ? 'Default ' + (a.default | money) : undefined"
              >
                <input
                  uiInput
                  inputmode="decimal"
                  [id]="'sal-' + a.component.code"
                  [placeholder]="a.default !== null ? fromMinor(a.default) : ''"
                  [ngModel]="amounts()[a.component.id] ?? ''"
                  (ngModelChange)="setAmount(a.component.id, $event)"
                />
              </ui-form-field>
            }
          </div>
        }

        <ui-form-field label="Reason" for="sal-reason" hint="e.g. Annual increment">
          <input uiInput id="sal-reason" maxlength="300" [(ngModel)]="reason" />
        </ui-form-field>

        <section aria-label="Breakdown" class="rounded-md border border-border">
          <h3 class="border-b border-border px-3 py-2 text-sm font-medium text-fg">
            Monthly breakdown
          </h3>
          @let b = breakdown();
          @if (b.ok) {
            <ul class="divide-y divide-border text-sm">
              @for (l of b.value.lines; track l.component_id) {
                <li class="flex justify-between gap-3 px-3 py-1.5">
                  <span class="text-fg">
                    {{ l.name }}
                    @if (l.rate_bp != null) {
                      <span class="text-xs text-fg-muted">{{ percentLabel(l.rate_bp) }}</span>
                    }
                  </span>
                  <span class="tabular-nums" [class.text-danger]="l.kind === 'deduction'">
                    {{ l.kind === 'deduction' ? '−' : '' }}{{ l.amount_minor | money }}
                  </span>
                </li>
              }
            </ul>
            <dl
              class="grid grid-cols-3 gap-2 border-t border-border bg-surface-2 px-3 py-2 text-sm"
            >
              <div>
                <dt class="text-xs text-fg-muted">Gross</dt>
                <dd class="font-medium text-fg tabular-nums">{{ b.value.gross_minor | money }}</dd>
              </div>
              <div>
                <dt class="text-xs text-fg-muted">Deductions</dt>
                <dd class="font-medium text-fg tabular-nums">
                  {{ b.value.deductions_minor | money }}
                </dd>
              </div>
              <div>
                <dt class="text-xs text-fg-muted">Net</dt>
                <dd class="font-semibold text-fg tabular-nums" data-testid="net">
                  {{ b.value.net_minor | money }}
                </dd>
              </div>
            </dl>
          } @else {
            <p class="px-3 py-3 text-sm text-fg-muted">{{ b.message }}</p>
          }
        </section>
      </div>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class SalaryDrawer {
  protected readonly data = inject<SalaryDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly fromMinor = fromMinor;
  protected readonly percentLabel = percentLabel;
  protected readonly latest = this.data.salary.history[0] ?? null;
  protected readonly minFrom = this.latest ? addDays(this.latest.effective_from, 1) : null;
  protected readonly activeStructures = this.data.structures.filter((s) => s.is_active);

  protected readonly structureId = signal(
    this.activeStructures.find((s) => s.id === this.latest?.structure_id)?.id ??
      this.activeStructures[0]?.id ??
      '',
  );
  protected readonly from = signal<string>(
    this.latest ? startOfMonth(addMonths(todayIso(), 1)) : todayIso(),
  );
  /** Typed text per component id. */
  protected readonly amounts = signal<Record<string, string>>(
    Object.fromEntries(
      Object.entries(this.latest?.amounts ?? {}).map(([k, v]) => [k, fromMinor(v)]),
    ),
  );
  protected reason = '';
  protected readonly saving = signal(false);
  protected readonly tried = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly structure = computed(() =>
    this.data.structures.find((s) => s.id === this.structureId()),
  );
  protected readonly inputs = computed(() => {
    const s = this.structure();
    return s ? amountComponents(this.data.components, s) : [];
  });

  /** Typed amounts in minor units, only for this structure's components; null when one is invalid. */
  private readonly parsed = computed<Record<string, number> | null>(() => {
    const out: Record<string, number> = {};
    for (const a of this.inputs()) {
      const t = (this.amounts()[a.component.id] ?? '').trim();
      if (!t) continue;
      const v = toMinor(t);
      if (v === null) return null;
      out[a.component.id] = v;
    }
    return out;
  });

  protected readonly breakdown = computed(() => {
    const s = this.structure();
    const p = this.parsed();
    if (!s) return { ok: false as const, message: 'Pick a structure.' };
    if (!p) return { ok: false as const, message: 'Amounts take up to 2 decimals.' };
    const b = computeSalary(this.data.components, s, p);
    if (isBreakdown(b)) return { ok: true as const, value: b };
    return {
      ok: false as const,
      message:
        b.error === 'amount_required'
          ? 'Enter the basic salary and any amount without a default.'
          : (PAYROLL_ERRORS[b.error] ?? 'Check the amounts.'),
    };
  });

  protected fromError(): string | null {
    if (!this.tried()) return null;
    if (!this.from()) return 'Pick a date.';
    if (this.minFrom && this.from() < this.minFrom)
      return `Must be after ${formatDate(this.latest!.effective_from)}.`;
    return null;
  }

  protected pick(id: string): void {
    this.structureId.set(id);
  }

  protected setAmount(id: string, text: string): void {
    this.amounts.update((a) => ({ ...a, [id]: text }));
  }

  protected async submit(): Promise<void> {
    this.tried.set(true);
    const p = this.parsed();
    if (this.fromError() || !this.breakdown().ok || !p || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.save({
        structure_id: this.structureId(),
        effective_from: this.from(),
        amounts: p,
        reason: this.reason.trim() || undefined,
      });
      this.ref.close(true);
    } catch (e) {
      const pr = toProblem(e);
      this.error.set(PAYROLL_ERRORS[pr.code] ?? pr.detail ?? 'Couldn’t save. Try again.');
    } finally {
      this.saving.set(false);
    }
  }
}
