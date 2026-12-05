import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, type Observable } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { saveBlob } from '../../../shared/utils/download';
import { periodLabel, RUN_ERRORS, type TaxCertificate } from '../data-access/payroll.models';

export interface TaxCertificateData {
  load: (year?: number) => Observable<TaxCertificate>;
  pdf: (year: number) => Observable<Blob>;
}

/** Salary paid and tax withheld over a tax year, month by month, with a PDF certificate. */
@Component({
  selector: 'app-tax-certificate-drawer',
  imports: [FormsModule, MoneyPipe, UiButton, UiDrawerShell, UiEmptyState, UiSelect, UiSkeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      title="Tax certificate"
      [description]="cert() ? cert()!.employee_name + ' · ' + cert()!.employee_code : undefined"
    >
      @if (years().length) {
        <select
          uiSelect
          aria-label="Tax year"
          class="mb-4 max-w-52"
          [ngModel]="year()"
          (ngModelChange)="load(+$event)"
        >
          @for (y of years(); track y.year) {
            <option [value]="y.year">Tax year {{ y.label }}</option>
          }
        </select>
      }
      @if (error(); as err) {
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load the certificate"
          [description]="err"
        >
          <button uiButton variant="outline" (click)="load(year())">Try again</button>
        </ui-empty-state>
      } @else if (!cert()) {
        <div class="flex flex-col gap-3"><ui-skeleton class="h-40" /></div>
      } @else {
        @let c = cert()!;
        @if (!c.months.length) {
          <ui-empty-state
            icon="receipt"
            title="No salary paid in this tax year"
            description="Months appear once their payroll is marked paid."
          />
        } @else {
          <div class="overflow-x-auto rounded-md border border-border">
            <table class="w-full text-sm">
              <thead class="border-b border-border bg-surface-2 text-left text-xs text-fg-muted">
                <tr>
                  <th class="px-3 py-2 font-medium">Month</th>
                  <th class="px-3 py-2 text-right font-medium">Gross</th>
                  <th class="px-3 py-2 text-right font-medium">Taxable</th>
                  <th class="px-3 py-2 text-right font-medium">Tax</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-border">
                @for (m of c.months; track m.period) {
                  <tr>
                    <td class="px-3 py-1.5">{{ label(m.period) }}</td>
                    <td class="px-3 py-1.5 text-right tabular-nums">{{ m.gross_minor | money }}</td>
                    <td class="px-3 py-1.5 text-right tabular-nums">
                      {{ m.taxable_minor | money }}
                    </td>
                    <td class="px-3 py-1.5 text-right tabular-nums">{{ m.tax_minor | money }}</td>
                  </tr>
                }
              </tbody>
              <tfoot class="border-t border-border bg-surface-2 font-medium">
                <tr>
                  <td class="px-3 py-2">Total</td>
                  <td class="px-3 py-2 text-right tabular-nums">{{ c.gross_minor | money }}</td>
                  <td class="px-3 py-2 text-right tabular-nums">{{ c.taxable_minor | money }}</td>
                  <td class="px-3 py-2 text-right tabular-nums" data-testid="tax-total">
                    {{ c.tax_minor | money }}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p class="mt-2 text-xs text-fg-muted">From paid payroll only.</p>
        }
      }
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Close</button>
        <button
          uiButton
          variant="outline"
          icon="download"
          type="button"
          [disabled]="!cert()?.months?.length"
          [loading]="downloading()"
          (click)="download()"
        >
          Download PDF
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class TaxCertificateDrawer {
  protected readonly data = inject<TaxCertificateData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  private readonly toast = inject(ToastService);
  protected readonly label = periodLabel;
  protected readonly cert = signal<TaxCertificate | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly year = signal<number | undefined>(undefined);
  protected readonly years = signal<{ year: number; label: string }[]>([]);
  protected readonly downloading = signal(false);

  constructor() {
    void this.load();
  }

  protected async load(year?: number): Promise<void> {
    this.error.set(null);
    this.cert.set(null);
    this.year.set(year);
    try {
      const c = await firstValueFrom(this.data.load(year));
      this.cert.set(c);
      this.year.set(c.fiscal_year);
      if (!this.years().length) {
        // The label's suffix style ("2026–27" or "2026") carries over to earlier years.
        const span = c.label.includes('–');
        this.years.set(
          [0, 1, 2].map((back) => {
            const y = c.fiscal_year - back;
            return {
              year: y,
              label: span ? `${y}–${String((y + 1) % 100).padStart(2, '0')}` : `${y}`,
            };
          }),
        );
      }
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async download(): Promise<void> {
    const c = this.cert();
    if (!c) return;
    this.downloading.set(true);
    try {
      saveBlob(
        await firstValueFrom(this.data.pdf(c.fiscal_year)),
        `tax-certificate-${c.employee_code}-${c.fiscal_year}.pdf`,
      );
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t download the PDF', RUN_ERRORS[p.code] ?? p.detail);
    } finally {
      this.downloading.set(false);
    }
  }
}
