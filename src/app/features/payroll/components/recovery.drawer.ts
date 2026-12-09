import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import {
  ADJUSTMENT_ERRORS,
  LOAN_KIND_LABEL,
  type RecoveryRow,
} from '../data-access/payroll.models';

export interface RecoveryDrawerData {
  row: RecoveryRow;
  save: (amount: number | null, note: string) => Promise<unknown>;
}

type Mode = 'default' | 'custom' | 'skip';

/** Change how much of a loan or advance this run recovers (P1). */
@Component({
  selector: 'app-recovery-drawer',
  imports: [FormsModule, MoneyPipe, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let r = data.row;
    <ui-drawer-shell
      [title]="'Recovery this month'"
      [description]="kindLabel[r.kind] + ' · ' + r.employee_name"
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <dl class="mb-4 grid grid-cols-2 gap-3 text-sm">
        <div class="rounded-md border border-border px-3 py-2">
          <dt class="text-xs text-fg-muted">
            {{ r.kind === 'advance' ? 'Usually recovered' : 'Monthly instalment' }}
          </dt>
          <dd class="font-medium text-fg tabular-nums">
            {{ (r.kind === 'advance' ? r.outstanding_minor : r.installment_minor) | money }}
          </dd>
        </div>
        <div class="rounded-md border border-border px-3 py-2">
          <dt class="text-xs text-fg-muted">Still owed</dt>
          <dd class="font-medium text-fg tabular-nums">{{ r.outstanding_minor | money }}</dd>
        </div>
      </dl>
      <fieldset class="flex flex-col gap-2">
        <legend class="mb-1.5 text-sm font-medium text-fg">This month</legend>
        @for (m of modes; track m.value) {
          <label
            class="flex cursor-pointer items-start gap-2 rounded-md border px-3 py-2 text-sm transition-colors"
            [class]="
              mode() === m.value
                ? 'border-primary-600 bg-primary-50'
                : 'border-border hover:bg-surface-2'
            "
          >
            <input
              type="radio"
              name="mode"
              class="mt-0.5 accent-primary-600"
              [checked]="mode() === m.value"
              (change)="mode.set(m.value)"
            />
            <span class="text-fg">
              {{ m.label }}
              <span class="block text-xs text-fg-muted">{{ m.hint }}</span>
            </span>
          </label>
        }
      </fieldset>
      @if (mode() === 'custom') {
        <ui-form-field
          class="mt-4 block"
          label="Amount to recover"
          for="rec-amount"
          required
          [error]="tried() ? amountError() : null"
        >
          <input
            uiInput
            id="rec-amount"
            inputmode="decimal"
            [ngModel]="amount()"
            (ngModelChange)="amount.set($event)"
          />
        </ui-form-field>
      }
      @if (mode() !== 'default') {
        <ui-form-field class="mt-4 block" label="Note" for="rec-note" hint="Optional">
          <input uiInput id="rec-note" maxlength="200" [(ngModel)]="note" />
        </ui-form-field>
      }
      <p class="mt-4 text-sm text-fg-muted">
        The rest stays owed and is recovered in later months.
      </p>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class RecoveryDrawer {
  protected readonly data = inject<RecoveryDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly kindLabel = LOAN_KIND_LABEL;
  protected readonly modes: { value: Mode; label: string; hint: string }[] = [
    { value: 'default', label: 'As planned', hint: 'The usual amount, capped at what is owed' },
    { value: 'custom', label: 'A different amount', hint: 'Recover less (or more) this month' },
    { value: 'skip', label: 'Skip this month', hint: 'Nothing is recovered from this payslip' },
  ];
  private readonly ov = this.data.row.override_minor;
  protected readonly mode = signal<Mode>(
    this.ov === null ? 'default' : this.ov === 0 ? 'skip' : 'custom',
  );
  protected readonly amount = signal(this.ov ? fromMinor(this.ov) : '');
  protected note = this.data.row.note;
  protected readonly tried = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly amountError = computed(() => {
    const n = toMinor(this.amount());
    if (!n) return 'Enter an amount above zero, or choose Skip.';
    return n > this.data.row.outstanding_minor ? 'That’s more than the balance still owed.' : null;
  });

  protected async submit(): Promise<void> {
    this.tried.set(true);
    const m = this.mode();
    if ((m === 'custom' && this.amountError()) || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.save(
        m === 'default' ? null : m === 'skip' ? 0 : toMinor(this.amount())!,
        m === 'default' ? '' : this.note.trim(),
      );
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      const code = p.errors?.[0]?.code ?? p.code;
      this.error.set(ADJUSTMENT_ERRORS[code] ?? p.detail ?? 'Couldn’t save.');
    } finally {
      this.saving.set(false);
    }
  }
}
