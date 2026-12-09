import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  DialogService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiDatePicker,
  UiFormField,
  UiIcon,
  UiInput,
  UiPageHeader,
  UiSelect,
  UiStatCard,
} from '../../../shared/ui';
import { toMinor } from '../../../shared/utils/money';
import { PayrollApi } from '../data-access/payroll.api';
import {
  INCREMENT_ERRORS,
  INCREMENT_SKIP_LABEL,
  incrementProblem,
  incrementRuleLabel,
  toBp,
  type IncrementInput,
  type IncrementPreview,
} from '../data-access/payroll.models';

interface Option {
  id: string;
  name: string;
}

/** "-2.5" → -250; "+10" → 1000; null when not a percentage. */
function signedBp(text: string): number | null {
  const t = text.trim();
  const neg = t.startsWith('-') || t.startsWith('−');
  const bp = toBp(t.replace(/^[-−+]/, ''));
  return bp == null ? null : neg ? -bp : bp;
}

function signedMinor(text: string): number | null {
  const t = text.trim();
  const neg = t.startsWith('-') || t.startsWith('−');
  const v = toMinor(t.replace(/^[-−+]/, ''));
  return v == null ? null : neg ? -v : v;
}

/** `/payroll/increments/new` — raise salaries in bulk from a date; preview first, then apply (P4). */
@Component({
  selector: 'app-increment-new-page',
  imports: [
    FormsModule,
    MoneyPipe,
    UiBadge,
    UiButton,
    UiCard,
    UiDatePicker,
    UiFormField,
    UiIcon,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiStatCard,
  ],
  providers: [MoneyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="New increment"
      description="Each person gets a new salary revision from the date. If the date is in a month already paid, the difference is added to the next payroll run as arrears."
      [breadcrumbs]="[
        { label: 'Payroll', link: '/payroll' },
        { label: 'Increments', link: '/payroll/increments' },
        { label: 'New' },
      ]"
    />

    <div class="grid gap-4 lg:grid-cols-[22rem_1fr]">
      <ui-card>
        <form class="flex flex-col gap-4" (ngSubmit)="preview()">
          <ui-form-field label="Name" for="inc-label" hint="Shown as the reason on each revision.">
            <input
              uiInput
              id="inc-label"
              name="label"
              maxlength="80"
              placeholder="Annual increment 2026"
              [ngModel]="label()"
              (ngModelChange)="label.set($event)"
            />
          </ui-form-field>
          <ui-form-field
            label="Takes effect from"
            for="inc-from"
            required
            [error]="err('effective_from')"
          >
            <ui-date-picker
              id="inc-from"
              name="from"
              [ngModel]="from()"
              (ngModelChange)="set(from, $event)"
            />
          </ui-form-field>
          <ui-form-field label="Increase by" for="inc-mode">
            <select
              uiSelect
              id="inc-mode"
              name="mode"
              [ngModel]="mode()"
              (ngModelChange)="setMode($event)"
            >
              <option value="percent">A percentage</option>
              <option value="fixed">A fixed amount</option>
            </select>
          </ui-form-field>
          @if (mode() === 'percent') {
            <div class="grid grid-cols-2 gap-3">
              <ui-form-field label="Percentage" for="inc-rate" required [error]="err('rate_bp')">
                <input
                  uiInput
                  id="inc-rate"
                  name="rate"
                  inputmode="decimal"
                  placeholder="10"
                  [ngModel]="rate()"
                  (ngModelChange)="set(rate, $event)"
                />
              </ui-form-field>
              <ui-form-field label="Of" for="inc-target" [error]="err('target')">
                <select
                  uiSelect
                  id="inc-target"
                  name="target"
                  [ngModel]="target()"
                  (ngModelChange)="set(target, $event)"
                >
                  <option value="basic">Basic pay</option>
                  <option value="earnings">Every fixed earning</option>
                </select>
              </ui-form-field>
            </div>
          } @else {
            <ui-form-field
              label="Amount added to basic"
              for="inc-amount"
              required
              [error]="err('amount_minor')"
            >
              <input
                uiInput
                id="inc-amount"
                name="amount"
                inputmode="decimal"
                placeholder="5,000"
                [ngModel]="amount()"
                (ngModelChange)="set(amount, $event)"
              />
            </ui-form-field>
          }
          <ui-form-field
            label="Round new amounts to"
            for="inc-round"
            hint="Allowances that are a percentage of basic follow it."
          >
            <select
              uiSelect
              id="inc-round"
              name="round"
              [ngModel]="roundTo()"
              (ngModelChange)="set(roundTo, +$event)"
            >
              <option [value]="0">Exact</option>
              <option [value]="100">Nearest 1</option>
              <option [value]="1000">Nearest 10</option>
              <option [value]="10000">Nearest 100</option>
              <option [value]="100000">Nearest 1,000</option>
            </select>
          </ui-form-field>

          <fieldset class="flex flex-col gap-3 rounded-md border border-border p-3">
            <legend class="px-1 text-sm font-medium text-fg">Who</legend>
            <ui-form-field label="Department" for="inc-dep">
              <select
                uiSelect
                id="inc-dep"
                name="dep"
                [ngModel]="department()"
                (ngModelChange)="set(department, $event)"
              >
                <option value="">All departments</option>
                @for (d of departments(); track d.id) {
                  <option [value]="d.id">{{ d.name }}</option>
                }
              </select>
            </ui-form-field>
            <ui-form-field label="Designation" for="inc-des">
              <select
                uiSelect
                id="inc-des"
                name="des"
                [ngModel]="designation()"
                (ngModelChange)="set(designation, $event)"
              >
                <option value="">All designations</option>
                @for (d of designations(); track d.id) {
                  <option [value]="d.id">{{ d.name }}</option>
                }
              </select>
            </ui-form-field>
            <ui-form-field label="Pay grade (salary structure)" for="inc-grade">
              <select
                uiSelect
                id="inc-grade"
                name="grade"
                [ngModel]="structure()"
                (ngModelChange)="set(structure, $event)"
              >
                <option value="">All grades</option>
                @for (d of structures(); track d.id) {
                  <option [value]="d.id">{{ d.name }}</option>
                }
              </select>
            </ui-form-field>
            <ui-form-field label="Employment type" for="inc-type">
              <select
                uiSelect
                id="inc-type"
                name="type"
                [ngModel]="employment()"
                (ngModelChange)="set(employment, $event)"
              >
                <option value="">All types</option>
                <option value="permanent">Permanent</option>
                <option value="contract">Contract</option>
                <option value="probation">Probation</option>
                <option value="visiting">Visiting</option>
              </select>
            </ui-form-field>
          </fieldset>
          <button uiButton type="submit" variant="outline" icon="eye" [loading]="loading()">
            Preview
          </button>
        </form>
      </ui-card>

      <div class="flex min-w-0 flex-col gap-4">
        @if (error(); as e) {
          <div
            role="alert"
            class="flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
          >
            <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ e }}
          </div>
        }
        @if (result(); as r) {
          <div class="grid gap-4 sm:grid-cols-3">
            <ui-stat-card label="Staff" icon="users" [value]="picked().size" />
            <ui-stat-card
              label="Monthly gross now"
              icon="wallet"
              [value]="totals().before | money"
            />
            <ui-stat-card
              label="Monthly gross after"
              icon="trending-up"
              [value]="totals().after | money"
            />
          </div>
          <p class="text-sm text-fg-muted" data-testid="increment-summary">
            {{ ruleText() }} · {{ totals().after - totals().before | money }} more a month.
          </p>
          @if (r.arrears_months) {
            <div
              class="flex gap-2 rounded-md border border-border bg-surface-2 px-3 py-2.5 text-sm text-fg"
              data-testid="arrears-note"
            >
              <ui-icon name="info" [size]="16" class="mt-0.5 shrink-0 text-fg-muted" />
              <span>
                This goes back into {{ r.arrears_months }}
                {{ r.arrears_months === 1 ? 'month' : 'months' }} already paid. The difference for
                those months is added to the next payroll run as arrears.
              </span>
            </div>
          }
          <ui-card flush>
            <div class="overflow-x-auto">
              <table class="w-full text-sm">
                <thead class="border-b border-border text-xs text-fg-muted">
                  <tr>
                    <th class="w-10 px-3 py-2 text-left font-medium">
                      <input
                        type="checkbox"
                        aria-label="Select everyone"
                        [checked]="picked().size === eligible().length && eligible().length > 0"
                        (change)="toggleAll($any($event.target).checked)"
                      />
                    </th>
                    <th class="px-3 py-2 text-left font-medium">Staff member</th>
                    <th class="hidden px-3 py-2 text-left font-medium md:table-cell">Grade</th>
                    <th class="px-3 py-2 text-right font-medium">Gross now</th>
                    <th class="px-3 py-2 text-right font-medium">After</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-border">
                  @for (row of r.rows; track row.employee_id) {
                    <tr [class.text-fg-muted]="row.skip">
                      <td class="px-3 py-2">
                        @if (!row.skip) {
                          <input
                            type="checkbox"
                            [attr.aria-label]="'Include ' + row.full_name"
                            [checked]="picked().has(row.employee_id)"
                            (change)="toggle(row.employee_id, $any($event.target).checked)"
                          />
                        }
                      </td>
                      <td class="px-3 py-2">
                        <span class="block font-medium" [class.text-fg]="!row.skip">{{
                          row.full_name
                        }}</span>
                        <span class="text-xs text-fg-muted"
                          >{{ row.employee_code }} · {{ row.designation_name }}</span
                        >
                      </td>
                      <td class="hidden px-3 py-2 md:table-cell">
                        {{ row.structure_name || '—' }}
                      </td>
                      <td class="px-3 py-2 text-right tabular-nums">
                        {{ row.gross_before_minor | money }}
                      </td>
                      <td class="px-3 py-2 text-right tabular-nums">
                        @if (row.skip) {
                          <ui-badge tone="neutral">{{ skipLabel(row.skip) }}</ui-badge>
                        } @else {
                          <span class="font-medium text-fg">{{
                            row.gross_after_minor | money
                          }}</span>
                        }
                      </td>
                    </tr>
                  } @empty {
                    <tr>
                      <td colspan="5" class="px-3 py-8 text-center text-fg-muted">
                        No staff match these filters.
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </ui-card>
          <div class="flex justify-end gap-2">
            <button uiButton variant="ghost" type="button" (click)="cancel()">Cancel</button>
            <button
              uiButton
              type="button"
              icon="check"
              [disabled]="!picked().size"
              [loading]="applying()"
              (click)="apply()"
            >
              Apply to {{ picked().size }} staff
            </button>
          </div>
        } @else {
          <ui-card>
            <p class="py-10 text-center text-sm text-fg-muted">
              Choose the increase and who it's for, then preview it. Nothing changes until you
              apply.
            </p>
          </ui-card>
        }
      </div>
    </div>
  `,
})
export class IncrementNewPage {
  private readonly api = inject(PayrollApi);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly moneyPipe = inject(MoneyPipe);

  protected readonly label = signal('');
  protected readonly from = signal<string | null>(null);
  protected readonly mode = signal<'percent' | 'fixed'>('percent');
  protected readonly target = signal<'basic' | 'earnings'>('basic');
  protected readonly rate = signal('');
  protected readonly amount = signal('');
  protected readonly roundTo = signal(0);
  protected readonly department = signal('');
  protected readonly designation = signal('');
  protected readonly structure = signal('');
  protected readonly employment = signal('');

  protected readonly departments = signal<Option[]>([]);
  protected readonly designations = signal<Option[]>([]);
  protected readonly structures = signal<Option[]>([]);

  protected readonly result = signal<IncrementPreview | null>(null);
  protected readonly picked = signal<Set<string>>(new Set());
  protected readonly loading = signal(false);
  protected readonly applying = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly tried = signal(false);
  private readonly serverErrors = signal<Record<string, string>>({});

  protected readonly eligible = computed(() => (this.result()?.rows ?? []).filter((r) => !r.skip));
  protected readonly totals = computed(() => {
    const p = this.picked();
    const rows = this.eligible().filter((r) => p.has(r.employee_id));
    return {
      before: rows.reduce((a, r) => a + r.gross_before_minor, 0),
      after: rows.reduce((a, r) => a + r.gross_after_minor, 0),
    };
  });
  protected readonly input = computed<IncrementInput>(() => ({
    label: this.label().trim(),
    effective_from: this.from() ?? '',
    mode: this.mode(),
    target: this.mode() === 'fixed' ? 'basic' : this.target(),
    rate_bp: this.mode() === 'percent' ? signedBp(this.rate()) : null,
    amount_minor: this.mode() === 'fixed' ? signedMinor(this.amount()) : null,
    round_to_minor: this.roundTo(),
    department_ids: this.department() ? [this.department()] : [],
    designation_ids: this.designation() ? [this.designation()] : [],
    structure_ids: this.structure() ? [this.structure()] : [],
    employment_types: this.employment() ? [this.employment()] : [],
  }));
  protected readonly ruleText = computed(() =>
    incrementRuleLabel(this.input(), (m) => this.moneyPipe.transform(m)),
  );

  constructor() {
    void this.loadLookups();
  }

  private async loadLookups(): Promise<void> {
    const [deps, des, st] = await Promise.allSettled([
      firstValueFrom(this.api.departments()),
      firstValueFrom(this.api.designations()),
      firstValueFrom(this.api.structures()),
    ]);
    if (deps.status === 'fulfilled') this.departments.set(deps.value);
    if (des.status === 'fulfilled') this.designations.set(des.value);
    if (st.status === 'fulfilled')
      this.structures.set(st.value.map((s) => ({ id: s.id, name: s.name })));
  }

  protected set<T>(sig: { set: (v: T) => void }, v: T): void {
    sig.set(v);
    this.result.set(null);
    this.serverErrors.set({});
  }

  protected setMode(v: 'percent' | 'fixed'): void {
    this.set(this.mode, v);
  }

  protected err(field: string): string | null {
    const server = this.serverErrors()[field];
    if (server) return server;
    if (!this.tried()) return null;
    const p = incrementProblem(this.input());
    return p?.field === field ? p.message : null;
  }

  protected skipLabel(code: string): string {
    return INCREMENT_SKIP_LABEL[code] ?? 'Can’t be priced';
  }

  protected toggle(id: string, on: boolean): void {
    this.picked.update((s) => {
      const n = new Set(s);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });
  }

  protected toggleAll(on: boolean): void {
    this.picked.set(on ? new Set(this.eligible().map((r) => r.employee_id)) : new Set());
  }

  private fail(e: unknown): void {
    const p = toProblem(e);
    const fields: Record<string, string> = {};
    for (const f of p.errors ?? []) fields[f.field] = f.message;
    this.serverErrors.set(fields);
    this.error.set(
      Object.keys(fields).length
        ? null
        : (INCREMENT_ERRORS[p.code] ?? p.detail ?? 'Something went wrong.'),
    );
  }

  protected async preview(): Promise<void> {
    this.tried.set(true);
    this.error.set(null);
    if (incrementProblem(this.input())) return;
    this.loading.set(true);
    try {
      const r = await firstValueFrom(this.api.previewIncrement(this.input()));
      this.result.set(r);
      this.picked.set(new Set(r.rows.filter((x) => !x.skip).map((x) => x.employee_id)));
    } catch (e) {
      this.fail(e);
    } finally {
      this.loading.set(false);
    }
  }

  protected async apply(): Promise<void> {
    const n = this.picked().size;
    const ok = await this.dialogs.confirm({
      title: `Apply the increment to ${n} staff?`,
      message: `${this.ruleText()}. Each gets a new salary revision; you can still delete a person's latest revision on their salary page.`,
      confirmText: 'Apply',
    });
    if (!ok) return;
    this.applying.set(true);
    this.error.set(null);
    const all = this.picked().size === this.eligible().length;
    try {
      const inc = await firstValueFrom(
        this.api.applyIncrement({
          ...this.input(),
          employee_ids: all ? [] : [...this.picked()],
        }),
      );
      this.toast.success(`Increment applied to ${inc.employees} staff`);
      void this.router.navigate(['/payroll/increments']);
    } catch (e) {
      this.fail(e);
    } finally {
      this.applying.set(false);
    }
  }

  protected cancel(): void {
    void this.router.navigate(['/payroll/increments']);
  }
}
