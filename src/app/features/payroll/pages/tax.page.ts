import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  ToastService,
  UiButton,
  UiCard,
  UiEmptyState,
  UiFormField,
  UiIcon,
  UiInput,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
} from '../../../shared/ui';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import { PayrollNav, SETUP } from '../components/payroll-nav';
import { PayrollApi } from '../data-access/payroll.api';
import {
  fiscalYearLabel,
  monthlyTax,
  percentLabel,
  slabProblem,
  toBp,
  type TaxSlab,
  type TaxTable,
} from '../data-access/payroll.models';

interface Row {
  to: string;
  fixed: string;
  rate: string;
}

/** `/payroll/tax` — the income tax slabs for each tax year, with a monthly withholding check. */
@Component({
  selector: 'app-tax-page',
  imports: [
    FormsModule,
    MoneyPipe,
    PayrollNav,
    UiButton,
    UiCard,
    UiEmptyState,
    UiFormField,
    UiIcon,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Income tax"
      description="Yearly slabs for salaried staff. Each month's payroll withholds a twelfth of the tax on that month's taxable pay × 12."
      [breadcrumbs]="[{ label: 'Payroll', link: '/payroll' }, { label: 'Tax' }]"
    />
    <app-payroll-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the tax slabs" [description]="err">
          <button uiButton variant="outline" (click)="load(year())">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!table()) {
      <ui-card
        ><div class="flex flex-col gap-3">
          <ui-skeleton class="h-8 w-48" /><ui-skeleton class="h-40" /></div
      ></ui-card>
    } @else {
      @let t = table()!;
      <div class="mb-4 flex flex-wrap items-center gap-3">
        <select
          uiSelect
          aria-label="Tax year"
          class="max-w-48"
          [ngModel]="t.fiscal_year"
          (ngModelChange)="load(+$event)"
        >
          @for (y of years(); track y) {
            <option [value]="y">Tax year {{ yearLabel(y, t.start_month) }}</option>
          }
        </select>
        <span class="text-sm text-fg-muted">{{ monthName(t.from) }} – {{ monthName(t.to) }}</span>
      </div>

      <div class="grid gap-4 lg:grid-cols-3">
        <ui-card class="lg:col-span-2" flush>
          @if (!rows().length) {
            <ui-empty-state
              icon="percent"
              title="No tax withheld this year"
              [description]="
                canEdit
                  ? 'Add slabs and payroll starts withholding income tax from the next computation.'
                  : 'No slabs are set for this tax year.'
              "
            >
              @if (canEdit) {
                <div class="flex flex-wrap justify-center gap-2">
                  <button uiButton icon="plus" (click)="addRow()">Add a slab</button>
                  @if (previous()?.slabs?.length) {
                    <button uiButton variant="outline" icon="copy" (click)="copyPrevious()">
                      Copy {{ yearLabel(t.fiscal_year - 1, t.start_month) }}
                    </button>
                  }
                </div>
              }
            </ui-empty-state>
          } @else {
            <div class="overflow-x-auto">
              <table class="w-full text-sm">
                <thead class="border-b border-border text-left text-xs text-fg-muted">
                  <tr>
                    <th class="px-4 py-2 font-medium">Yearly income from</th>
                    <th class="px-4 py-2 font-medium">Up to</th>
                    <th class="px-4 py-2 font-medium">Fixed tax</th>
                    <th class="px-4 py-2 font-medium">Rate on the excess</th>
                    @if (canEdit) {
                      <th class="w-10"><span class="sr-only">Remove</span></th>
                    }
                  </tr>
                </thead>
                <tbody class="divide-y divide-border">
                  @for (r of rows(); track $index; let i = $index, last = $last) {
                    <tr [class.bg-danger-soft]="problem()?.index === i">
                      <td class="px-4 py-2 tabular-nums text-fg-muted">{{ fromOf(i) | money }}</td>
                      <td class="px-4 py-2">
                        @if (last) {
                          <span class="text-fg-muted">and above</span>
                        } @else {
                          <input
                            uiInput
                            inputmode="decimal"
                            class="w-36"
                            [attr.aria-label]="'Slab ' + (i + 1) + ' up to'"
                            [readOnly]="!canEdit"
                            [ngModel]="r.to"
                            (ngModelChange)="set(i, 'to', $event)"
                          />
                        }
                      </td>
                      <td class="px-4 py-2">
                        <input
                          uiInput
                          inputmode="decimal"
                          class="w-32"
                          [attr.aria-label]="'Slab ' + (i + 1) + ' fixed tax'"
                          [readOnly]="!canEdit"
                          [ngModel]="r.fixed"
                          (ngModelChange)="set(i, 'fixed', $event)"
                        />
                      </td>
                      <td class="px-4 py-2">
                        <span class="flex items-center gap-1">
                          <input
                            uiInput
                            inputmode="decimal"
                            class="w-20"
                            [attr.aria-label]="'Slab ' + (i + 1) + ' rate'"
                            [readOnly]="!canEdit"
                            [ngModel]="r.rate"
                            (ngModelChange)="set(i, 'rate', $event)"
                          />
                          <span class="text-fg-muted">%</span>
                        </span>
                      </td>
                      @if (canEdit) {
                        <td class="pr-2">
                          <button
                            uiButton
                            variant="ghost"
                            size="sm"
                            icon="trash"
                            [attr.aria-label]="'Remove slab ' + (i + 1)"
                            (click)="removeRow(i)"
                          ></button>
                        </td>
                      }
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            @if (problem(); as p) {
              <p role="alert" class="flex items-center gap-2 px-4 pt-3 text-sm text-danger">
                <ui-icon name="circle-alert" [size]="16" />Slab {{ p.index + 1 }}: {{ p.message }}
              </p>
            }
            @if (canEdit) {
              <div class="flex flex-wrap items-center justify-between gap-2 p-4">
                <button uiButton variant="outline" size="sm" icon="plus" (click)="addRow()">
                  Add slab
                </button>
                <div class="flex gap-2">
                  @if (dirty()) {
                    <button uiButton variant="ghost" (click)="reset()">Discard</button>
                  }
                  <button uiButton [disabled]="!dirty()" [loading]="saving()" (click)="save()">
                    Save slabs
                  </button>
                </div>
              </div>
            }
          }
        </ui-card>

        <ui-card>
          <h2 class="mb-1 text-sm font-semibold text-fg">Check a salary</h2>
          <p class="mb-3 text-xs text-fg-muted">
            Taxable pay excludes components marked tax-free, such as medical allowance.
          </p>
          <ui-form-field label="Monthly taxable pay" for="tax-try">
            <input uiInput id="tax-try" inputmode="decimal" [(ngModel)]="sample" />
          </ui-form-field>
          @if (example(); as ex) {
            <dl class="mt-4 flex flex-col gap-2 text-sm" data-testid="tax-example">
              <div class="flex justify-between">
                <dt class="text-fg-muted">Yearly income</dt>
                <dd class="tabular-nums">{{ ex.yearly | money }}</dd>
              </div>
              <div class="flex justify-between">
                <dt class="text-fg-muted">Band</dt>
                <dd>
                  @if (ex.rate) {
                    {{ ex.rate }} over {{ ex.over | money }}
                  } @else {
                    Exempt
                  }
                </dd>
              </div>
              <div class="flex justify-between border-t border-border pt-2 font-medium">
                <dt>Withheld each month</dt>
                <dd class="tabular-nums">{{ ex.monthly | money }}</dd>
              </div>
            </dl>
          }
        </ui-card>
      </div>
    }
  `,
})
export class TaxPage {
  private readonly api = inject(PayrollApi);
  private readonly toast = inject(ToastService);
  protected readonly canEdit = inject(AuthService).canAny(SETUP);
  protected readonly yearLabel = fiscalYearLabel;
  protected readonly table = signal<TaxTable | null>(null);
  protected readonly previous = signal<TaxTable | null>(null);
  protected readonly rows = signal<Row[]>([]);
  private readonly saved = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly year = signal<number | undefined>(undefined);
  private current = 0;
  protected sample = '150000';

  protected readonly years = computed(() => {
    const y = this.current || this.table()?.fiscal_year || 0;
    return [y + 1, y, y - 1, y - 2];
  });

  /** Rows as slabs; null while any cell isn't a valid number. */
  protected readonly slabs = computed<TaxSlab[] | null>(() => {
    const out: TaxSlab[] = [];
    const rows = this.rows();
    for (let i = 0; i < rows.length; i++) {
      const last = i === rows.length - 1;
      const to = last ? null : toMinor(rows[i].to);
      const fixed = rows[i].fixed.trim() ? toMinor(rows[i].fixed) : 0;
      const rate = rows[i].rate.trim() ? toBp(rows[i].rate) : 0;
      if ((!last && to === null) || fixed === null || rate === null) return null;
      out.push({
        from_minor: i ? (out[i - 1].to_minor ?? 0) : 0,
        to_minor: to,
        fixed_minor: fixed,
        rate_bp: rate,
      });
    }
    return out;
  });

  protected readonly problem = computed(() => {
    const s = this.slabs();
    if (!s) {
      const i = this.rows().findIndex(
        (r, idx, all) =>
          (idx < all.length - 1 && toMinor(r.to) === null) ||
          (r.fixed.trim() !== '' && toMinor(r.fixed) === null) ||
          (r.rate.trim() !== '' && toBp(r.rate) === null),
      );
      return {
        index: Math.max(0, i),
        message: 'Enter amounts as numbers and rates as percentages.',
      };
    }
    return slabProblem(s);
  });

  protected readonly dirty = computed(() => JSON.stringify(this.rows()) !== this.saved());

  protected readonly example = computed(() => {
    const s = this.slabs();
    const pay = toMinor(this.sample);
    if (!s || !s.length || pay === null) return null;
    const yearly = pay * 12;
    let band = s[0];
    for (const b of s) if (b.from_minor <= yearly) band = b;
    return {
      yearly,
      monthly: monthlyTax(s, pay),
      rate: band.rate_bp ? percentLabel(band.rate_bp) : null,
      over: band.from_minor,
    };
  });

  constructor() {
    void this.load();
  }

  async load(year?: number): Promise<void> {
    this.year.set(year);
    this.error.set(null);
    this.table.set(null);
    try {
      const t = await firstValueFrom(this.api.taxSlabs(year));
      this.current ||= t.fiscal_year;
      this.adopt(t);
      this.previous.set(null);
      if (!t.slabs.length && this.canEdit)
        this.previous.set(await firstValueFrom(this.api.taxSlabs(t.fiscal_year - 1)));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  private adopt(t: TaxTable): void {
    const rows = t.slabs.map((s) => ({
      to: s.to_minor === null ? '' : fromMinor(s.to_minor),
      fixed: s.fixed_minor ? fromMinor(s.fixed_minor) : '',
      rate: s.rate_bp ? percentLabel(s.rate_bp).replace('%', '') : '',
    }));
    this.rows.set(rows);
    this.saved.set(JSON.stringify(rows));
    this.table.set(t);
  }

  protected monthName(period: string): string {
    const [y, m] = period.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', {
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }

  protected fromOf(i: number): number {
    return i ? (toMinor(this.rows()[i - 1].to) ?? 0) : 0;
  }

  protected set(i: number, key: keyof Row, value: string): void {
    this.rows.update((rs) => rs.map((r, idx) => (idx === i ? { ...r, [key]: value } : r)));
  }

  protected addRow(): void {
    this.rows.update((rs) => {
      if (!rs.length) return [{ to: '', fixed: '', rate: '' }];
      // The old last row gets an upper limit to fill in; the new one is open-ended.
      return [...rs, { to: '', fixed: '', rate: '' }];
    });
  }

  protected removeRow(i: number): void {
    this.rows.update((rs) => rs.filter((_, idx) => idx !== i));
  }

  protected copyPrevious(): void {
    const p = this.previous();
    const t = this.table();
    if (p && t)
      this.rows.set(
        p.slabs.map((s) => ({
          to: s.to_minor === null ? '' : fromMinor(s.to_minor),
          fixed: s.fixed_minor ? fromMinor(s.fixed_minor) : '',
          rate: s.rate_bp ? percentLabel(s.rate_bp).replace('%', '') : '',
        })),
      );
  }

  protected reset(): void {
    this.rows.set(JSON.parse(this.saved()) as Row[]);
  }

  protected async save(): Promise<void> {
    const t = this.table();
    const s = this.slabs();
    if (!t || !s || this.problem() || this.saving()) return;
    this.saving.set(true);
    try {
      this.adopt(await firstValueFrom(this.api.setTaxSlabs(t.fiscal_year, s)));
      this.toast.success(s.length ? 'Tax slabs saved' : 'Tax withholding switched off');
    } catch (e) {
      this.toast.error('Couldn’t save the slabs', toProblem(e).detail);
    } finally {
      this.saving.set(false);
    }
  }
}
