import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiButton, UiDialogShell, UiIcon } from '../../../shared/ui';
import { CATEGORY_LABEL, type AdjustmentImport } from '../data-access/payroll.models';

export interface AdjustmentImportData {
  file: string;
  preview: AdjustmentImport;
}

/** What a one-time pay file holds before it is saved. Closes true to save the ready rows. */
@Component({
  selector: 'app-adjustment-import-dialog',
  imports: [MoneyPipe, UiButton, UiDialogShell, UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: '--dialog-w: 40rem' },
  template: `
    @let p = data.preview;
    <ui-dialog-shell title="Import one-time pay" [description]="data.file">
      <dl class="grid grid-cols-2 gap-3 text-center">
        <div class="rounded-lg border border-border px-3 py-2">
          <dt class="text-xs text-fg-muted">Ready</dt>
          <dd class="text-lg font-semibold text-fg tabular-nums">{{ p.records.length }}</dd>
        </div>
        <div class="rounded-lg border border-border px-3 py-2">
          <dt class="text-xs text-fg-muted">Need fixing</dt>
          <dd
            class="text-lg font-semibold tabular-nums"
            [class]="p.problems.length ? 'text-danger' : 'text-fg'"
          >
            {{ p.problems.length }}
          </dd>
        </div>
      </dl>
      @if (p.records.length) {
        <div class="mt-4 max-h-64 overflow-y-auto rounded-md border border-border">
          <table class="w-full text-sm">
            <thead class="sticky top-0 bg-surface-2 text-xs text-fg-muted">
              <tr>
                <th class="px-3 py-2 text-left font-medium">Employee</th>
                <th class="px-3 py-2 text-left font-medium">Item</th>
                <th class="px-3 py-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              @for (r of p.records; track r.row) {
                <tr class="border-t border-border">
                  <td class="px-3 py-1.5 text-fg">
                    {{ r.employee_name }}
                    <span class="text-xs text-fg-muted">{{ r.employee_code }}</span>
                  </td>
                  <td class="px-3 py-1.5 text-fg">
                    {{ r.label || cat[r.category] }}
                    <span class="text-xs text-fg-muted">
                      · {{ r.kind === 'earning' ? 'earning' : 'deduction'
                      }}{{ r.is_taxable ? ', taxable' : '' }}</span
                    >
                  </td>
                  <td
                    class="px-3 py-1.5 text-right tabular-nums"
                    [class]="r.kind === 'deduction' ? 'text-danger' : 'text-fg'"
                  >
                    {{ r.kind === 'deduction' ? '−' : '' }}{{ r.amount_minor | money }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
      @if (p.problems.length) {
        <h3 class="mt-4 text-sm font-medium text-fg">Rows skipped</h3>
        <ul
          class="mt-2 max-h-48 space-y-1 overflow-y-auto rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          @for (e of p.problems; track $index) {
            <li class="flex gap-2">
              <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />
              <span>
                @if (e.row > 1) {
                  <span class="font-medium">Row {{ e.row }}:</span>
                }
                {{ e.message }}</span
              >
            </li>
          }
        </ul>
      }
      <div dialog-footer>
        <button uiButton variant="ghost" (click)="ref.close(false)">Cancel</button>
        <button uiButton icon="upload" [disabled]="!p.records.length" (click)="ref.close(true)">
          Add {{ p.records.length }} {{ p.records.length === 1 ? 'item' : 'items' }}
        </button>
      </div>
    </ui-dialog-shell>
  `,
})
export class AdjustmentImportDialog {
  protected readonly data = inject<AdjustmentImportData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly cat = CATEGORY_LABEL;
}
