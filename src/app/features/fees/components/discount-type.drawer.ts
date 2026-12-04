import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import {
  UiButton,
  UiCheckbox,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  UiInput,
  UiSelect,
  UiSwitch,
} from '../../../shared/ui';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import {
  DISCOUNT_RULES,
  type DiscountKind,
  type DiscountRule,
  type DiscountType,
  type DiscountTypeInput,
  FEES_ERRORS,
  type FeeHead,
  normCategory,
  okPercent,
  ordinal,
} from '../data-access/fees.models';

export interface DiscountTypeDrawerData {
  type?: DiscountType;
  heads: FeeHead[];
  save: (input: DiscountTypeInput) => Promise<unknown>;
}

interface Tier {
  child: string;
  percent: string;
}

/** Add or edit a discount type: value, rule (manual, sibling, staff child, category, early payment), scope. */
@Component({
  selector: 'app-discount-type-drawer',
  imports: [
    FormsModule,
    UiButton,
    UiCheckbox,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
    UiSwitch,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.type ? 'Edit ' + data.type.name : 'Add discount type'"
      description="Discount types are shared by every branch."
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
        <div class="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <ui-form-field label="Name" for="dt-name" required [error]="shown('name')">
            <input
              uiInput
              id="dt-name"
              name="name"
              [(ngModel)]="name"
              placeholder="Merit scholarship"
            />
          </ui-form-field>
          <ui-form-field label="Code" for="dt-code" required [error]="shown('code')">
            <input
              uiInput
              id="dt-code"
              name="code"
              class="uppercase"
              [(ngModel)]="code"
              placeholder="MERIT"
            />
          </ui-form-field>
        </div>

        <ui-form-field label="How it applies" for="dt-rule" [hint]="ruleHint()">
          <select
            uiSelect
            id="dt-rule"
            name="rule"
            [ngModel]="rule()"
            (ngModelChange)="rule.set($event)"
          >
            @for (r of rules; track r.value) {
              <option [value]="r.value" [selected]="r.value === rule()">{{ r.label }}</option>
            }
          </select>
        </ui-form-field>

        @if (rule() === 'sibling') {
          <fieldset class="flex flex-col gap-2">
            <legend class="mb-1 text-sm font-medium text-fg">Percent off per child</legend>
            @for (t of tiers(); track $index; let i = $index) {
              <div class="grid grid-cols-[6rem_1fr_auto] items-center gap-2">
                <select
                  uiSelect
                  [name]="'tier-child-' + i"
                  [attr.aria-label]="'Tier ' + (i + 1) + ' child'"
                  [ngModel]="t.child"
                  (ngModelChange)="patchTier(i, { child: $event })"
                >
                  @for (n of childNumbers; track n) {
                    <option [value]="'' + n" [selected]="'' + n === t.child">
                      {{ ordinalOf(n) }} child
                    </option>
                  }
                </select>
                <input
                  uiInput
                  inputmode="decimal"
                  [name]="'tier-pct-' + i"
                  [attr.aria-label]="ordinalOf(+t.child) + ' child percent'"
                  [ngModel]="t.percent"
                  (ngModelChange)="patchTier(i, { percent: $event })"
                  placeholder="%"
                />
                <button
                  uiButton
                  variant="ghost"
                  size="icon"
                  icon="trash"
                  type="button"
                  [attr.aria-label]="'Remove ' + ordinalOf(+t.child) + ' child tier'"
                  [disabled]="tiers().length === 1"
                  (click)="removeTier(i)"
                ></button>
              </div>
            }
            @if (tiers().length < 9) {
              <button
                uiButton
                variant="ghost"
                size="sm"
                icon="plus"
                type="button"
                class="self-start"
                (click)="addTier()"
              >
                Add child
              </button>
            }
            @if (shown('tiers'); as te) {
              <p class="text-sm text-danger">{{ te }}</p>
            }
          </fieldset>
        } @else {
          <div class="grid gap-4 sm:grid-cols-2">
            <ui-form-field label="Type" for="dt-kind">
              <select
                uiSelect
                id="dt-kind"
                name="kind"
                [ngModel]="kind()"
                (ngModelChange)="kind.set($event)"
              >
                <option value="percentage" [selected]="kind() === 'percentage'">Percentage</option>
                <option value="fixed" [selected]="kind() === 'fixed'">Fixed amount</option>
              </select>
            </ui-form-field>
            @if (kind() === 'percentage') {
              <ui-form-field label="Percent off" for="dt-pct" required [error]="shown('percent')">
                <input
                  uiInput
                  id="dt-pct"
                  name="percent"
                  inputmode="decimal"
                  [(ngModel)]="percent"
                  placeholder="10"
                />
              </ui-form-field>
            } @else {
              <ui-form-field
                label="Amount off (per year)"
                for="dt-amt"
                required
                [error]="shown('amount')"
              >
                <input
                  uiInput
                  id="dt-amt"
                  name="amount"
                  inputmode="decimal"
                  [(ngModel)]="amount"
                  placeholder="5000"
                />
              </ui-form-field>
            }
          </div>
        }

        @if (rule() === 'category') {
          <ui-form-field
            label="Student categories"
            for="dt-cats"
            required
            hint="Comma-separated, e.g. staff_child, boarder"
            [error]="shown('categories')"
          >
            <input uiInput id="dt-cats" name="cats" [(ngModel)]="categories" />
          </ui-form-field>
        }
        @if (rule() === 'early_payment') {
          <ui-form-field
            label="Days before the due date"
            for="dt-days"
            required
            [error]="shown('days')"
          >
            <input
              uiInput
              id="dt-days"
              name="days"
              inputmode="numeric"
              [(ngModel)]="days"
              placeholder="7"
            />
          </ui-form-field>
        }

        @if (kind() === 'percentage' || rule() === 'sibling') {
          <ui-form-field
            label="Cap per student per year"
            for="dt-max"
            hint="Optional. The discount never exceeds this amount."
            [error]="shown('max')"
          >
            <input uiInput id="dt-max" name="max" inputmode="decimal" [(ngModel)]="maxAmount" />
          </ui-form-field>
        }

        <fieldset>
          <legend class="mb-1 text-sm font-medium text-fg">Applies to</legend>
          <p class="mb-2 text-xs text-fg-muted">Leave all unticked to discount every fee head.</p>
          <div class="grid gap-1.5 sm:grid-cols-2">
            @for (h of data.heads; track h.id) {
              <label class="flex items-center gap-2 text-sm text-fg">
                <input
                  type="checkbox"
                  uiCheckbox
                  [checked]="heads().has(h.id)"
                  (change)="toggleHead(h.id)"
                />
                {{ h.name }}
              </label>
            }
          </div>
        </fieldset>

        @if (rule() === 'manual') {
          <ui-switch
            name="approval"
            [(ngModel)]="requiresApproval"
            description="Grants stay pending until someone with approval rights accepts them."
          >
            Needs approval
          </ui-switch>
        }
        <ui-switch
          name="active"
          [(ngModel)]="active"
          description="Inactive types can't be granted or applied."
        >
          Active
        </ui-switch>
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">
          {{ data.type ? 'Save' : 'Add discount type' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class DiscountTypeDrawer {
  protected readonly data = inject<DiscountTypeDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly rules = DISCOUNT_RULES;
  protected readonly childNumbers = [2, 3, 4, 5, 6, 7, 8, 9, 10];
  protected readonly ordinalOf = ordinal;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly touched = signal(false);
  private readonly serverErrors = signal<Record<string, string>>({});

  private readonly t = this.data.type;
  private readonly cfg = (this.t?.rule_config ?? {}) as Record<string, unknown>;
  protected name = this.t?.name ?? '';
  protected code = this.t?.code ?? '';
  protected readonly rule = signal<DiscountRule>(this.t?.rule ?? 'manual');
  protected readonly kind = signal<DiscountKind>(this.t?.kind ?? 'percentage');
  protected percent = this.t?.percent != null ? String(this.t.percent) : '';
  protected amount = this.t?.amount_minor != null ? fromMinor(this.t.amount_minor) : '';
  protected maxAmount = this.t?.max_amount_minor != null ? fromMinor(this.t.max_amount_minor) : '';
  protected categories = ((this.cfg['categories'] as string[] | undefined) ?? []).join(', ');
  protected days = this.cfg['days_before_due'] != null ? String(this.cfg['days_before_due']) : '';
  protected requiresApproval = this.t?.requires_approval ?? true;
  protected active = this.t?.is_active ?? true;
  protected readonly heads = signal(new Set(this.t?.applies_to_fee_head_ids ?? []));
  protected readonly tiers = signal<Tier[]>(
    this.t?.rule === 'sibling'
      ? Object.entries(this.cfg as Record<string, number>)
          .sort(([a], [b]) => Number(a) - Number(b))
          .map(([child, p]) => ({ child, percent: String(p) }))
      : [
          { child: '2', percent: '10' },
          { child: '3', percent: '15' },
        ],
  );

  protected readonly ruleHint = computed(
    () => DISCOUNT_RULES.find((r) => r.value === this.rule())?.hint ?? '',
  );

  protected patchTier(i: number, p: Partial<Tier>): void {
    this.tiers.update((ts) => ts.map((t, k) => (k === i ? { ...t, ...p } : t)));
  }

  protected addTier(): void {
    const used = new Set(this.tiers().map((t) => Number(t.child)));
    const next = this.childNumbers.find((n) => !used.has(n));
    if (next) this.tiers.update((ts) => [...ts, { child: String(next), percent: '' }]);
  }

  protected removeTier(i: number): void {
    this.tiers.update((ts) => ts.filter((_, k) => k !== i));
  }

  protected toggleHead(id: string): void {
    this.heads.update((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  /** Client-side errors by field. */
  private errors(): Record<string, string> {
    const e: Record<string, string> = {};
    if (!this.name.trim()) e['name'] = 'Required.';
    if (!this.code.trim()) e['code'] = 'Required.';
    const rule = this.rule();
    if (rule === 'sibling') {
      const ts = this.tiers();
      if (!ts.length || ts.some((t) => !okPercent(t.percent)))
        e['tiers'] = 'Each child needs a percent from 0.01 to 100.';
      else if (new Set(ts.map((t) => t.child)).size !== ts.length)
        e['tiers'] = 'Each child number can appear once.';
    } else if (this.kind() === 'percentage') {
      if (!okPercent(this.percent))
        e['percent'] = 'A percent from 0.01 to 100, at most 2 decimals.';
    } else if (!toMinor(this.amount)) e['amount'] = 'Enter an amount like 5000.';
    if (this.maxAmount.trim() && !toMinor(this.maxAmount))
      e['max'] = 'Enter an amount like 20000, or leave it blank.';
    if (rule === 'category' && !this.categories.split(',').some((c) => normCategory(c)))
      e['categories'] = 'List at least one category.';
    if (rule === 'early_payment' && !(/^\d+$/.test(this.days.trim()) && Number(this.days) <= 60))
      e['days'] = 'Whole days from 0 to 60.';
    return e;
  }

  protected shown(field: string): string | null {
    if (!this.touched()) return this.serverErrors()[field] ?? null;
    return this.errors()[field] ?? this.serverErrors()[field] ?? null;
  }

  private input(): DiscountTypeInput {
    const rule = this.rule();
    const sibling = rule === 'sibling';
    const kind: DiscountKind = sibling ? 'percentage' : this.kind();
    const cfg: Record<string, unknown> =
      rule === 'sibling'
        ? Object.fromEntries(this.tiers().map((t) => [t.child, Number(t.percent)]))
        : rule === 'category'
          ? {
              categories: [
                ...new Set(this.categories.split(',').map(normCategory).filter(Boolean)),
              ],
            }
          : rule === 'early_payment'
            ? { days_before_due: Number(this.days) }
            : {};
    const max = this.maxAmount.trim() && kind === 'percentage' ? toMinor(this.maxAmount) : null;
    return {
      name: this.name.trim(),
      code: this.code.trim().toUpperCase(),
      rule,
      kind,
      rule_config: cfg,
      ...(!sibling && kind === 'percentage' ? { percent: Number(this.percent) } : {}),
      ...(!sibling && kind === 'fixed' ? { amount_minor: toMinor(this.amount)! } : {}),
      ...(max ? { max_amount_minor: max } : {}),
      applies_to_fee_head_ids: [...this.heads()],
      requires_approval: rule === 'manual' ? this.requiresApproval : false,
      is_active: this.active,
    };
  }

  protected async submit(): Promise<void> {
    this.touched.set(true);
    this.serverErrors.set({});
    if (Object.keys(this.errors()).length) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.save(this.input());
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      if (p.code === 'discount_code_taken') this.serverErrors.set({ code: FEES_ERRORS[p.code] });
      else if (p.errors?.length) {
        const map: Record<string, string> = {
          rule_config: 'tiers',
          amount_minor: 'amount',
          max_amount_minor: 'max',
        };
        const se: Record<string, string> = {};
        for (const fe of p.errors) se[map[fe.field] ?? fe.field] = fe.message;
        if (this.rule() === 'category' && se['tiers']) se['categories'] = se['tiers'];
        if (this.rule() === 'early_payment' && se['tiers']) se['days'] = se['tiers'];
        this.serverErrors.set(se);
        this.error.set(p.errors[0].message);
      } else this.error.set(FEES_ERRORS[p.code] ?? p.detail ?? 'Could not save.');
    } finally {
      this.saving.set(false);
    }
  }
}
