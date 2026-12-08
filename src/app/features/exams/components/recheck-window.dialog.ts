import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton, UiDialogShell, UiFormField, UiInput } from '../../../shared/ui';
import { RECHECK_ERRORS, type RecheckWindow } from '../data-access/recheck.models';

export interface RecheckWindowData {
  window: RecheckWindow | null;
  save: (until: string | null, feeMinor: number) => Promise<RecheckWindow>;
}

/** Major units as typed ("500", "12.5") → minor units, or null when invalid. */
export function feeToMinor(v: string): number | null {
  const t = v.trim();
  if (!t) return 0;
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [whole, frac = ''] = t.split('.');
  const minor = Number(whole) * 100 + Number((frac + '00').slice(0, 2));
  return minor <= 100_000_000 ? minor : null;
}

/** Open, move or close an exam's recheck window (E9). Closes with the saved window. */
@Component({
  selector: 'app-recheck-window-dialog',
  imports: [FormsModule, UiButton, UiDialogShell, UiFormField, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-dialog-shell
      title="Recheck window"
      description="Until this date, families can ask for papers to be rechecked from the parent app. Leave the date empty to stop taking requests."
    >
      <div class="grid gap-4 sm:grid-cols-2">
        <ui-form-field label="Last day to ask" for="rw-until">
          <input
            uiInput
            id="rw-until"
            type="date"
            [ngModel]="until()"
            (ngModelChange)="until.set($event ?? '')"
          />
        </ui-form-field>
        <ui-form-field
          label="Fee per paper"
          for="rw-fee"
          hint="0 = free. Billed on the student's fee account."
          [error]="tried() && feeMinor() === null ? 'Enter an amount like 500 or 12.50.' : null"
        >
          <input
            uiInput
            id="rw-fee"
            inputmode="decimal"
            [ngModel]="fee()"
            (ngModelChange)="fee.set($event ?? '')"
          />
        </ui-form-field>
      </div>
      @if (error(); as e) {
        <p role="alert" class="mt-3 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
          {{ e }}
        </p>
      }
      <div dialog-footer>
        <button uiButton variant="ghost" (click)="ref.close()">Cancel</button>
        <button uiButton icon="check" [loading]="saving()" (click)="submit()">
          {{ until() ? 'Save window' : 'Close rechecks' }}
        </button>
      </div>
    </ui-dialog-shell>
  `,
})
export class RecheckWindowDialog {
  private readonly data = inject<RecheckWindowData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<RecheckWindow>>(DialogRef);
  protected readonly until = signal(this.data.window?.until ?? '');
  protected readonly fee = signal(
    this.data.window?.fee_minor ? String(this.data.window.fee_minor / 100) : '0',
  );
  protected readonly feeMinor = computed(() => feeToMinor(this.fee()));
  protected readonly tried = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async submit(): Promise<void> {
    this.tried.set(true);
    const fee = this.feeMinor();
    if (fee === null) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      this.ref.close(await this.data.save(this.until() || null, fee));
    } catch (e) {
      const p = toProblem(e);
      this.error.set(
        p.errors?.[0]?.message ?? RECHECK_ERRORS[p.code] ?? p.detail ?? 'Something went wrong.',
      );
    } finally {
      this.saving.set(false);
    }
  }
}
