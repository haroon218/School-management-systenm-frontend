import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  DialogService,
  UiBadge,
  UiButton,
  UiDatePicker,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  UiInput,
  UiSelect,
  UiSwitch,
} from '../../../shared/ui';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import { FormsModule } from '@angular/forms';
import { FeesApi } from '../data-access/fees.api';
import {
  FEES_ERRORS,
  FREQUENCIES,
  type FeeHead,
  type FeeLineInput,
  type FeeStructure,
  type Frequency,
  type InstallmentPlan,
  MONTHS,
  checkPlan,
  evenPercents,
  splitInstallments,
} from '../data-access/fees.models';
import { problemMessage } from '../../../core/http/problem';

export interface StructureDrawerData {
  structure: FeeStructure;
  heads: FeeHead[];
  readOnly: boolean;
}

interface LineRow {
  fee_head_id: string;
  name: string;
  amount: string;
  frequency: Frequency;
  months: number[];
  due_day: string;
}

interface PlanRow {
  label: string;
  due_date: string;
  percent: string;
}

/** One fee structure: its lines (amount, frequency, months, due day), status, and installment plans. */
@Component({
  selector: 'app-structure-drawer',
  imports: [
    DatePipe,
    FormsModule,
    MoneyPipe,
    UiBadge,
    UiButton,
    UiDatePicker,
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
      [title]="s().name"
      [description]="
        s().class_name +
        (s().student_category ? ' · ' + s().student_category : ' · class default') +
        ' · ' +
        (s().annual_total_minor | money) +
        ' a year'
      "
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      @if (data.readOnly) {
        <div
          class="mb-4 flex gap-2 rounded-md bg-info-soft px-3 py-2.5 text-sm text-info"
          role="status"
        >
          <ui-icon name="info" [size]="16" class="mt-0.5 shrink-0" />This year is closed, so its fee
          setup is read-only.
        </div>
      }

      <section class="mb-6 flex flex-col gap-4">
        <div class="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <ui-form-field label="Name" for="fs-name">
            <input uiInput id="fs-name" [(ngModel)]="name" [disabled]="data.readOnly" />
          </ui-form-field>
          <ui-switch
            [(ngModel)]="active"
            [disabled]="data.readOnly"
            description="Used when invoicing."
          >
            Active
          </ui-switch>
        </div>
      </section>

      <section class="mb-6">
        <h3 class="mb-2 text-sm font-semibold text-fg">Charges</h3>
        <ul class="flex flex-col gap-3">
          @for (l of lines(); track l.fee_head_id; let i = $index) {
            <li class="rounded-lg border border-border p-3">
              <div class="flex items-center justify-between gap-2">
                <p class="font-medium text-fg">{{ l.name }}</p>
                @if (!data.readOnly) {
                  <button
                    uiButton
                    variant="ghost"
                    size="icon"
                    icon="trash"
                    [attr.aria-label]="'Remove ' + l.name"
                    (click)="removeLine(i)"
                  ></button>
                }
              </div>
              <div class="mt-2 grid gap-3 sm:grid-cols-3">
                <ui-form-field label="Amount" [for]="'fs-amt-' + i" [error]="amountError(l)">
                  <input
                    uiInput
                    [id]="'fs-amt-' + i"
                    inputmode="decimal"
                    [ngModel]="l.amount"
                    (ngModelChange)="patchLine(i, { amount: $event })"
                    [disabled]="data.readOnly"
                  />
                </ui-form-field>
                <ui-form-field label="Charged" [for]="'fs-freq-' + i">
                  <select
                    uiSelect
                    [id]="'fs-freq-' + i"
                    [ngModel]="l.frequency"
                    (ngModelChange)="patchLine(i, { frequency: $event })"
                    [disabled]="data.readOnly"
                  >
                    @for (f of frequencies; track f.value) {
                      <option [value]="f.value">{{ f.label }}</option>
                    }
                  </select>
                </ui-form-field>
                <ui-form-field
                  label="Due day"
                  [for]="'fs-due-' + i"
                  hint="1–28, blank = school default"
                >
                  <input
                    uiInput
                    [id]="'fs-due-' + i"
                    inputmode="numeric"
                    maxlength="2"
                    [ngModel]="l.due_day"
                    (ngModelChange)="patchLine(i, { due_day: $event })"
                    [disabled]="data.readOnly"
                  />
                </ui-form-field>
              </div>
              @if (l.frequency === 'monthly') {
                <div class="mt-3" role="group" [attr.aria-label]="'Months charged for ' + l.name">
                  <p class="mb-1.5 text-xs text-fg-muted">
                    Months charged {{ l.months.length ? '(' + l.months.length + ')' : '(all 12)' }}
                  </p>
                  <div class="flex flex-wrap gap-1">
                    @for (m of months; track m; let mi = $index) {
                      <button
                        type="button"
                        class="rounded-md border px-2 py-1 text-xs transition"
                        [class]="
                          !l.months.length || l.months.includes(mi + 1)
                            ? 'border-primary-500 bg-primary-50 text-primary-700 dark:bg-primary-900/40 dark:text-primary-200'
                            : 'border-border text-fg-subtle hover:bg-surface-2'
                        "
                        [attr.aria-pressed]="!l.months.length || l.months.includes(mi + 1)"
                        [disabled]="data.readOnly"
                        (click)="toggleMonth(i, mi + 1)"
                      >
                        {{ m }}
                      </button>
                    }
                  </div>
                </div>
              }
            </li>
          } @empty {
            <li
              class="rounded-lg border border-dashed border-border p-4 text-center text-sm text-fg-subtle"
            >
              No charges yet.
            </li>
          }
        </ul>
        @if (!data.readOnly && unusedHeads().length) {
          <div class="mt-3 flex items-end gap-2">
            <ui-form-field label="Add a charge" for="fs-add" class="flex-1">
              <select uiSelect id="fs-add" #add>
                @for (h of unusedHeads(); track h.id) {
                  <option [value]="h.id">{{ h.name }}</option>
                }
              </select>
            </ui-form-field>
            <button uiButton variant="outline" icon="plus" (click)="addLine(add.value)">Add</button>
          </div>
        }
      </section>

      <section>
        <div class="mb-2 flex items-center justify-between">
          <h3 class="text-sm font-semibold text-fg">Installment plans</h3>
          @if (!data.readOnly && !plan()) {
            <button uiButton variant="outline" size="sm" icon="plus" (click)="newPlan()">
              Add plan
            </button>
          }
        </div>
        @if (plan(); as p) {
          <div class="rounded-lg border border-primary-300 p-4">
            <div class="mb-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <ui-form-field label="Plan name" for="ip-name">
                <input uiInput id="ip-name" [(ngModel)]="planName" placeholder="Quarterly" />
              </ui-form-field>
              <ui-switch [(ngModel)]="planDefault">Default plan</ui-switch>
            </div>
            <div class="mb-2 flex flex-wrap items-center gap-2 text-xs text-fg-muted">
              Split evenly:
              @for (n of [2, 3, 4, 10, 12]; track n) {
                <button uiButton variant="ghost" size="sm" type="button" (click)="split(n)">
                  {{ n }}
                </button>
              }
            </div>
            <ul class="flex flex-col gap-2">
              @for (r of planRows(); track $index; let i = $index) {
                <li
                  class="grid grid-cols-[minmax(5rem,1fr)_9.5rem_4.5rem] sm:grid-cols-[minmax(6rem,1fr)_9.5rem_4.5rem_6rem] items-center gap-2"
                >
                  <input
                    uiInput
                    [attr.aria-label]="'Installment ' + (i + 1) + ' label'"
                    [ngModel]="r.label"
                    (ngModelChange)="patchRow(i, { label: $event })"
                  />
                  <ui-date-picker
                    [attr.aria-label]="'Installment ' + (i + 1) + ' due date'"
                    [ngModel]="r.due_date"
                    (ngModelChange)="patchRow(i, { due_date: $event })"
                  />
                  <input
                    uiInput
                    inputmode="decimal"
                    [attr.aria-label]="'Installment ' + (i + 1) + ' percent'"
                    [ngModel]="r.percent"
                    (ngModelChange)="patchRow(i, { percent: $event })"
                  />
                  <span
                    class="col-span-3 -mt-1 text-right text-xs tabular-nums text-fg-muted sm:col-span-1 sm:mt-0"
                    >{{ preview()[i] | money }}</span
                  >
                </li>
              }
            </ul>
            <div class="mt-2 flex gap-2">
              <button
                uiButton
                variant="ghost"
                size="sm"
                icon="plus"
                type="button"
                (click)="addRow()"
              >
                Row
              </button>
              @if (planRows().length > 1) {
                <button
                  uiButton
                  variant="ghost"
                  size="sm"
                  icon="trash"
                  type="button"
                  (click)="dropRow()"
                >
                  Last row
                </button>
              }
            </div>
            @if (planError(); as pe) {
              <p class="mt-2 text-sm text-danger">{{ pe }}</p>
            }
            <div class="mt-3 flex justify-end gap-2">
              <button uiButton variant="ghost" size="sm" (click)="plan.set(null)">Cancel</button>
              <button uiButton size="sm" [loading]="planSaving()" (click)="savePlan()">
                Save plan
              </button>
            </div>
          </div>
        }
        <ul class="mt-3 flex flex-col gap-3">
          @for (p of s().installment_plans; track p.id) {
            <li class="rounded-lg border border-border p-3">
              <div class="mb-2 flex items-center gap-2">
                <p class="flex-1 font-medium text-fg">
                  {{ p.name }}
                  @if (p.is_default) {
                    <ui-badge tone="primary">Default</ui-badge>
                  }
                </p>
                @if (!data.readOnly) {
                  <button
                    uiButton
                    variant="ghost"
                    size="icon"
                    icon="pencil"
                    [attr.aria-label]="'Edit ' + p.name"
                    (click)="editPlan(p)"
                  ></button>
                  <button
                    uiButton
                    variant="ghost"
                    size="icon"
                    icon="trash"
                    [attr.aria-label]="'Delete ' + p.name"
                    (click)="deletePlan(p)"
                  ></button>
                }
              </div>
              <ul class="grid gap-1 text-sm sm:grid-cols-2">
                @for (i of p.installments; track i.seq) {
                  <li class="flex justify-between gap-2 rounded bg-surface-2 px-2 py-1">
                    <span class="truncate text-fg"
                      >{{ i.label }} · {{ i.due_date | date: 'MMM d' }}</span
                    >
                    <span class="tabular-nums text-fg-muted"
                      >{{ i.percent }}% · {{ i.amount_minor | money }}</span
                    >
                  </li>
                }
              </ul>
            </li>
          } @empty {
            @if (!plan()) {
              <li class="text-sm text-fg-subtle">
                No plans — invoices follow each charge’s frequency.
              </li>
            }
          }
        </ul>
      </section>

      <div drawer-footer class="flex w-full items-center gap-2">
        @if (!data.readOnly) {
          <button
            uiButton
            variant="ghost"
            icon="trash"
            class="mr-auto text-danger"
            (click)="remove()"
          >
            Delete
          </button>
        }
        <button uiButton variant="ghost" type="button" (click)="close()">Close</button>
        @if (!data.readOnly) {
          <button
            uiButton
            type="button"
            [loading]="saving()"
            [disabled]="!!linesError()"
            (click)="save()"
          >
            Save charges
          </button>
        }
      </div>
    </ui-drawer-shell>
  `,
})
export class StructureDrawer {
  protected readonly data = inject<StructureDrawerData>(DIALOG_DATA);
  /** Closes with 'deleted', or the latest structure when anything was saved. */
  protected readonly ref = inject<DialogRef<FeeStructure | 'deleted'>>(DialogRef);
  private readonly api = inject(FeesApi);
  private readonly dialogs = inject(DialogService);

  protected readonly frequencies = FREQUENCIES;
  protected readonly months = MONTHS;
  protected readonly s = signal(this.data.structure);
  private changed = false;
  protected name = this.data.structure.name;
  protected active = this.data.structure.is_active;
  protected readonly lines = signal<LineRow[]>(this.toRows(this.data.structure));
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly plan = signal<InstallmentPlan | 'new' | null>(null);
  protected planName = '';
  protected planDefault = false;
  protected readonly planRows = signal<PlanRow[]>([]);
  protected readonly planSaving = signal(false);
  protected readonly planError = signal<string | null>(null);

  protected readonly unusedHeads = computed(() => {
    const used = new Set(this.lines().map((l) => l.fee_head_id));
    return this.data.heads.filter((h) => !used.has(h.id));
  });
  protected readonly linesError = computed(() =>
    this.lines().some((l) => this.amountError(l)) ? 'Fix the highlighted amounts.' : null,
  );
  protected readonly preview = computed(() =>
    splitInstallments(
      this.s().annual_total_minor,
      this.planRows().map((r) => Number(r.percent) || 0),
    ),
  );

  private toRows(s: FeeStructure): LineRow[] {
    return s.lines.map((l) => ({
      fee_head_id: l.fee_head_id,
      name: l.fee_head_name,
      amount: fromMinor(l.amount_minor),
      frequency: l.frequency,
      months: l.applicable_months ?? [],
      due_day: l.due_day ? String(l.due_day) : '',
    }));
  }

  protected amountError(l: LineRow): string | null {
    if (toMinor(l.amount) === null) return 'Enter an amount like 4500 or 4500.50.';
    if (l.due_day && !(Number(l.due_day) >= 1 && Number(l.due_day) <= 28))
      return 'Due day must be 1–28.';
    return null;
  }

  protected patchLine(i: number, p: Partial<LineRow>): void {
    this.lines.update((ls) => ls.map((l, k) => (k === i ? { ...l, ...p } : l)));
  }

  protected toggleMonth(i: number, m: number): void {
    const l = this.lines()[i];
    let months = l.months.length ? [...l.months] : Array.from({ length: 12 }, (_, k) => k + 1);
    months = months.includes(m)
      ? months.filter((x) => x !== m)
      : [...months, m].sort((a, b) => a - b);
    if (!months.length) return; // keep at least one month
    this.patchLine(i, { months: months.length === 12 ? [] : months });
  }

  protected addLine(headId: string): void {
    const h = this.data.heads.find((x) => x.id === headId);
    if (!h) return;
    this.lines.update((ls) => [
      ...ls,
      {
        fee_head_id: h.id,
        name: h.name,
        amount: '0',
        frequency: h.frequency,
        months: [],
        due_day: '',
      },
    ]);
  }

  protected removeLine(i: number): void {
    this.lines.update((ls) => ls.filter((_, k) => k !== i));
  }

  protected async save(): Promise<void> {
    if (this.linesError()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      const id = this.s().id;
      if (this.name.trim() !== this.s().name || this.active !== this.s().is_active)
        this.s.set(
          await firstValueFrom(
            this.api.updateStructure(id, { name: this.name.trim(), is_active: this.active }),
          ),
        );
      const lines: FeeLineInput[] = this.lines().map((l) => ({
        fee_head_id: l.fee_head_id,
        amount_minor: toMinor(l.amount)!,
        frequency: l.frequency,
        applicable_months: l.frequency === 'monthly' ? l.months : [],
        ...(l.due_day ? { due_day: Number(l.due_day) } : {}),
      }));
      const saved = await firstValueFrom(this.api.replaceLines(id, lines));
      this.s.set(saved);
      this.lines.set(this.toRows(saved));
      this.changed = true;
      this.ref.close(saved);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(problemMessage(p, { codes: FEES_ERRORS, fallback: 'Could not save.' }));
    } finally {
      this.saving.set(false);
    }
  }

  // ── Plans ─────────────────────────────────────────────────────────────
  protected newPlan(): void {
    this.planName = this.s().installment_plans.length ? '' : 'Quarterly';
    this.planDefault = !this.s().installment_plans.length;
    this.plan.set('new');
    this.planError.set(null);
    this.split(4);
  }

  protected editPlan(p: InstallmentPlan): void {
    this.planName = p.name;
    this.planDefault = p.is_default;
    this.planRows.set(
      p.installments.map((i) => ({
        label: i.label,
        due_date: i.due_date,
        percent: String(i.percent),
      })),
    );
    this.planError.set(null);
    this.plan.set(p);
  }

  protected split(n: number): void {
    const prev = this.planRows();
    const labels =
      n === 4 ? ['Q1', 'Q2', 'Q3', 'Q4'] : n === 2 ? ['First half', 'Second half'] : null;
    this.planRows.set(
      evenPercents(n).map((p, i) => ({
        label: labels?.[i] ?? `Installment ${i + 1}`,
        due_date: prev[i]?.due_date ?? '',
        percent: String(p),
      })),
    );
  }

  protected patchRow(i: number, p: Partial<PlanRow>): void {
    this.planRows.update((rs) => rs.map((r, k) => (k === i ? { ...r, ...p } : r)));
  }

  protected addRow(): void {
    this.planRows.update((rs) => [
      ...rs,
      { label: `Installment ${rs.length + 1}`, due_date: '', percent: '' },
    ]);
  }

  protected dropRow(): void {
    this.planRows.update((rs) => rs.slice(0, -1));
  }

  protected async savePlan(): Promise<void> {
    const rows = this.planRows().map((r) => ({
      label: r.label.trim(),
      due_date: r.due_date,
      percent: r.percent.trim() === '' || isNaN(Number(r.percent)) ? null : Number(r.percent),
    }));
    const err = !this.planName.trim() ? 'Name the plan.' : checkPlan(rows);
    this.planError.set(err);
    if (err) return;
    this.planSaving.set(true);
    try {
      const p = this.plan();
      await firstValueFrom(
        this.api.savePlan(this.s().id, p === 'new' || !p ? null : p.id, {
          name: this.planName.trim(),
          is_default: this.planDefault,
          installments: rows.map((r) => ({
            label: r.label,
            due_date: r.due_date,
            percent: r.percent!,
          })),
        }),
      );
      this.s.set(await firstValueFrom(this.api.structure(this.s().id)));
      this.changed = true;
      this.plan.set(null);
    } catch (e) {
      const p = toProblem(e);
      this.planError.set(
        problemMessage(p, { codes: FEES_ERRORS, fallback: 'Could not save the plan.' }),
      );
    } finally {
      this.planSaving.set(false);
    }
  }

  protected async deletePlan(p: InstallmentPlan): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Delete the ${p.name} plan?`,
      message: 'Invoices already issued keep their due dates.',
      confirmText: 'Delete plan',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.deletePlan(p.id));
      this.s.set(await firstValueFrom(this.api.structure(this.s().id)));
      this.changed = true;
    } catch (e) {
      const pr = toProblem(e);
      this.error.set(FEES_ERRORS[pr.code] ?? pr.detail ?? 'Could not delete the plan.');
    }
  }

  protected async remove(): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Delete ${this.s().name}?`,
      message:
        'Its charges and installment plans go too. Structures already used by invoices can only be deactivated.',
      confirmText: 'Delete structure',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.deleteStructure(this.s().id));
      this.ref.close('deleted');
    } catch (e) {
      const p = toProblem(e);
      this.error.set(FEES_ERRORS[p.code] ?? p.detail ?? 'Could not delete the structure.');
    }
  }

  protected close(): void {
    this.ref.close(this.changed ? this.s() : undefined);
  }
}
