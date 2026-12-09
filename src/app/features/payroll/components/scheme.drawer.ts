import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import {
  contribute,
  percentLabel,
  SCHEME_CATEGORY_LABEL,
  SCHEME_ERRORS,
  schemeProblem,
  type SchemeCategory,
  type SchemeInput,
  type ShareCalc,
  toBp,
} from '../data-access/payroll.models';

export interface SchemeDrawerData {
  title: string;
  input: SchemeInput;
  save: (input: SchemeInput) => Promise<unknown>;
}

interface Share {
  calc: ShareCalc;
  rate: string;
  fixed: string;
  cap: string;
}

/** Add or edit a provident fund, EOBI, pension, insurance or gratuity scheme (P3, D107). */
@Component({
  selector: 'app-scheme-drawer',
  imports: [
    FormsModule,
    MoneyPipe,
    UiButton,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.title"
      description="Contributions are worked out on each payslip when a run is computed."
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); submit()">
        <div class="grid gap-4 sm:grid-cols-[1fr_8rem]">
          <ui-form-field label="Name" for="sc-name" required [error]="err('name')">
            <input uiInput id="sc-name" name="name" maxlength="60" [(ngModel)]="name" />
          </ui-form-field>
          <ui-form-field label="Code" for="sc-code" required [error]="err('code')">
            <input
              uiInput
              id="sc-code"
              name="code"
              maxlength="12"
              class="uppercase"
              [(ngModel)]="code"
            />
          </ui-form-field>
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <ui-form-field label="Category" for="sc-cat">
            <select
              uiSelect
              id="sc-cat"
              name="category"
              [ngModel]="category()"
              (ngModelChange)="setCategory($event)"
            >
              @for (c of categories; track c) {
                <option [value]="c">{{ catLabel[c] }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Percentages are of" for="sc-base">
            <select
              uiSelect
              id="sc-base"
              name="base"
              [ngModel]="base()"
              (ngModelChange)="base.set($event)"
            >
              <option value="basic">Earned basic salary</option>
              <option value="gross">Earned gross salary</option>
            </select>
          </ui-form-field>
        </div>

        @for (who of whos(); track who.key) {
          @let sh = share(who.key);
          <fieldset class="rounded-md border border-border p-3">
            <legend class="px-1 text-sm font-medium text-fg">{{ who.label }}</legend>
            <div class="grid gap-3 sm:grid-cols-3">
              <ui-form-field label="Share" [for]="'sc-' + who.key + '-calc'">
                <select
                  uiSelect
                  [id]="'sc-' + who.key + '-calc'"
                  [name]="who.key + '-calc'"
                  [ngModel]="sh.calc"
                  (ngModelChange)="patch(who.key, { calc: $event })"
                >
                  <option value="none">None</option>
                  <option value="percent">A percentage</option>
                  <option value="fixed">A fixed amount</option>
                </select>
              </ui-form-field>
              @if (sh.calc === 'percent') {
                <ui-form-field
                  label="Rate (%)"
                  [for]="'sc-' + who.key + '-rate'"
                  [error]="err(who.key + '_rate_bp')"
                >
                  <input
                    uiInput
                    inputmode="decimal"
                    [id]="'sc-' + who.key + '-rate'"
                    [name]="who.key + '-rate'"
                    [ngModel]="sh.rate"
                    (ngModelChange)="patch(who.key, { rate: $event })"
                  />
                </ui-form-field>
              }
              @if (sh.calc === 'fixed') {
                <ui-form-field
                  label="Amount a month"
                  [for]="'sc-' + who.key + '-fixed'"
                  [error]="err(who.key + '_fixed_minor')"
                >
                  <input
                    uiInput
                    inputmode="decimal"
                    [id]="'sc-' + who.key + '-fixed'"
                    [name]="who.key + '-fixed'"
                    [ngModel]="sh.fixed"
                    (ngModelChange)="patch(who.key, { fixed: $event })"
                  />
                </ui-form-field>
              }
              @if (sh.calc !== 'none') {
                <ui-form-field
                  label="Most a month"
                  [for]="'sc-' + who.key + '-cap'"
                  hint="Optional"
                  [error]="err(who.key + '_cap_minor')"
                >
                  <input
                    uiInput
                    inputmode="decimal"
                    [id]="'sc-' + who.key + '-cap'"
                    [name]="who.key + '-cap'"
                    [ngModel]="sh.cap"
                    (ngModelChange)="patch(who.key, { cap: $event })"
                  />
                </ui-form-field>
              }
            </div>
            @if (who.key === 'employee' && sh.calc !== 'none') {
              <label class="mt-3 flex items-center gap-2 text-sm text-fg">
                <input
                  type="checkbox"
                  name="deductible"
                  class="size-4 accent-primary-600"
                  [(ngModel)]="deductible"
                />
                Take the staff share off taxable pay
              </label>
            }
          </fieldset>
        }
        @if (category() === 'gratuity') {
          <p class="-mt-2 text-xs text-fg-muted">
            Gratuity is paid by the school only and builds a provision in the accounts.
          </p>
        }

        <ui-form-field
          label="Pay ceiling"
          for="sc-ceiling"
          hint="Optional. Percentages are worked out on pay up to this amount."
          [error]="err('base_ceiling_minor')"
        >
          <input
            uiInput
            id="sc-ceiling"
            name="ceiling"
            inputmode="decimal"
            [ngModel]="ceiling()"
            (ngModelChange)="ceiling.set($event)"
          />
        </ui-form-field>

        <fieldset class="flex flex-col gap-2">
          <legend class="mb-1 text-sm font-medium text-fg">Who contributes</legend>
          <label class="flex items-center gap-2 text-sm text-fg">
            <input
              type="radio"
              name="membership"
              value="all"
              class="accent-primary-600"
              [(ngModel)]="membership"
            />
            All staff on the payroll
          </label>
          <label class="flex items-center gap-2 text-sm text-fg">
            <input
              type="radio"
              name="membership"
              value="enrolled"
              class="accent-primary-600"
              [(ngModel)]="membership"
            />
            Only staff enrolled in the scheme
          </label>
        </fieldset>
        <label class="flex items-center gap-2 text-sm text-fg">
          <input
            type="checkbox"
            name="active"
            class="size-4 accent-primary-600"
            [(ngModel)]="active"
          />
          Active — used when runs are computed
        </label>

        @if (example(); as ex) {
          <p
            class="rounded-md bg-surface-2 px-3 py-2 text-sm text-fg-muted"
            data-testid="scheme-example"
          >
            On a monthly {{ base() }} of {{ sample | money }}: staff pay
            <span class="font-medium text-fg tabular-nums">{{ ex.employee | money }}</span>, the
            school pays
            <span class="font-medium text-fg tabular-nums">{{ ex.employer | money }}</span>.
          </p>
        }
        <button type="submit" hidden></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class SchemeDrawer {
  protected readonly data = inject<SchemeDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly catLabel = SCHEME_CATEGORY_LABEL;
  protected readonly categories = Object.keys(SCHEME_CATEGORY_LABEL) as SchemeCategory[];
  protected readonly sample = 10_000_000;
  private readonly i = this.data.input;

  protected name = this.i.name;
  protected code = this.i.code;
  protected readonly category = signal<SchemeCategory>(this.i.category);
  protected readonly base = signal(this.i.base);
  protected readonly shares = signal<Record<'employee' | 'employer', Share>>({
    employee: this.toShare('employee'),
    employer: this.toShare('employer'),
  });
  protected deductible = this.i.employee_tax_deductible;
  protected readonly ceiling = signal(
    this.i.base_ceiling_minor != null ? fromMinor(this.i.base_ceiling_minor) : '',
  );
  protected membership = this.i.membership;
  protected active = this.i.is_active;
  protected readonly tried = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly server = signal<{ field: string; message: string } | null>(null);

  protected readonly whos = computed(() =>
    this.category() === 'gratuity'
      ? [{ key: 'employer' as const, label: "School's share" }]
      : [
          { key: 'employee' as const, label: "Staff member's share" },
          { key: 'employer' as const, label: "School's share" },
        ],
  );

  private toShare(who: 'employee' | 'employer'): Share {
    const rate = this.i[`${who}_rate_bp`];
    const fixed = this.i[`${who}_fixed_minor`];
    const cap = this.i[`${who}_cap_minor`];
    return {
      calc: this.i[`${who}_calc`],
      rate: rate != null ? percentLabel(rate).replace(/\s*%$/, '') : '',
      fixed: fixed != null ? fromMinor(fixed) : '',
      cap: cap != null ? fromMinor(cap) : '',
    };
  }

  protected share(who: 'employee' | 'employer'): Share {
    return this.shares()[who];
  }

  protected patch(who: 'employee' | 'employer', p: Partial<Share>): void {
    this.shares.update((s) => ({ ...s, [who]: { ...s[who], ...p } }));
  }

  protected setCategory(c: SchemeCategory): void {
    this.category.set(c);
    if (c === 'gratuity') this.patch('employee', { calc: 'none' });
  }

  private money(t: string): number | null {
    return t.trim() ? (toMinor(t) ?? -1) : null;
  }

  /** The form as input; unparseable numbers become -1 so the check names the field. */
  private input(): SchemeInput {
    const s = this.shares();
    const part = (who: 'employee' | 'employer') => ({
      [`${who}_calc`]: s[who].calc,
      [`${who}_rate_bp`]: s[who].calc === 'percent' ? (toBp(s[who].rate) ?? -1) : null,
      [`${who}_fixed_minor`]: s[who].calc === 'fixed' ? (this.money(s[who].fixed) ?? -1) : null,
      [`${who}_cap_minor`]: s[who].calc === 'none' ? null : this.money(s[who].cap),
    });
    return {
      name: this.name.trim(),
      code: this.code.trim().toUpperCase(),
      category: this.category(),
      base: this.base(),
      ...(part('employee') as Pick<
        SchemeInput,
        'employee_calc' | 'employee_rate_bp' | 'employee_fixed_minor' | 'employee_cap_minor'
      >),
      ...(part('employer') as Pick<
        SchemeInput,
        'employer_calc' | 'employer_rate_bp' | 'employer_fixed_minor' | 'employer_cap_minor'
      >),
      base_ceiling_minor: this.money(this.ceiling()),
      employee_tax_deductible: s.employee.calc !== 'none' && this.deductible,
      membership: this.membership,
      is_active: this.active,
    };
  }

  protected readonly example = computed(() => {
    this.shares();
    this.base();
    this.ceiling();
    const inp = this.input();
    if (schemeProblem({ ...inp, name: 'x', code: 'X' })) return null;
    return contribute(inp, this.sample);
  });

  protected err(field: string): string | null {
    if (!this.tried()) return null;
    const p = schemeProblem(this.input()) ?? this.server();
    return p && p.field === field ? p.message : null;
  }

  protected async submit(): Promise<void> {
    this.tried.set(true);
    this.server.set(null);
    const inp = this.input();
    if (schemeProblem(inp) || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.save(inp);
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      const fe = p.errors?.[0];
      if (fe) this.server.set({ field: fe.field, message: fe.message });
      else this.error.set(SCHEME_ERRORS[p.code] ?? p.detail ?? 'Couldn’t save.');
    } finally {
      this.saving.set(false);
    }
  }
}
