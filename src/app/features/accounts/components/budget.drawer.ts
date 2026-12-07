import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiButton } from '../../../shared/ui/button/button';
import { type ComboOption, UiCombobox } from '../../../shared/ui/combobox/combobox';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { fromMinor } from '../../../shared/utils/money';
import {
  REPORT_ERRORS,
  checkBudget,
  type BudgetDetail,
  type BudgetInput,
  type DraftBudgetLine,
} from '../data-access/reports.models';
import { problemMessage } from '../../../core/http/problem';

export interface BudgetDrawerData {
  /** Income and expense posting accounts. */
  accounts: ComboOption[];
  years: { id: string; name: string }[];
  yearId: string | null;
  branches: { id: string; name: string }[];
  budget?: BudgetDetail;
  save: (input: BudgetInput) => Promise<BudgetDetail>;
}

const blank = (): DraftBudgetLine => ({ account_id: '', amount: '' });

/** Create or edit a budget: an annual amount for each income and expense account. */
@Component({
  selector: 'app-budget-drawer',
  imports: [
    FormsModule,
    MoneyPipe,
    UiButton,
    UiCombobox,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.budget ? 'Edit budget' : 'New budget'"
      description="Annual amounts per account. Variance pro-rates them over the year."
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field label="Name" for="bg-name" required>
          <input uiInput id="bg-name" name="name" maxlength="120" [(ngModel)]="name" />
        </ui-form-field>
        <div class="grid gap-4 sm:grid-cols-2">
          <ui-form-field label="Fiscal year" for="bg-year" required>
            <select uiSelect id="bg-year" name="year" [(ngModel)]="yearId">
              @for (y of data.years; track y.id) {
                <option [value]="y.id">{{ y.name }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Branch" for="bg-branch">
            <select uiSelect id="bg-branch" name="branch" [(ngModel)]="branchId">
              <option value="">Whole school</option>
              @for (b of data.branches; track b.id) {
                <option [value]="b.id">{{ b.name }}</option>
              }
            </select>
          </ui-form-field>
        </div>
        <ui-form-field label="Notes" for="bg-notes">
          <textarea
            uiInput
            id="bg-notes"
            name="notes"
            maxlength="500"
            [(ngModel)]="notes"
          ></textarea>
        </ui-form-field>

        <fieldset>
          <legend class="mb-2 text-sm font-medium text-fg">Annual amounts</legend>
          <div class="flex flex-col gap-2">
            @for (l of lines(); track $index; let i = $index) {
              <div>
                <div class="flex items-start gap-2">
                  <div class="min-w-0 flex-1">
                    <label class="sr-only" [for]="'bg-acc-' + i">Account, line {{ i + 1 }}</label>
                    <ui-combobox
                      [id]="'bg-acc-' + i"
                      [name]="'acc' + i"
                      placeholder="Account"
                      [options]="data.accounts"
                      [ngModel]="l.account_id"
                      (ngModelChange)="patch(i, { account_id: $event ?? '' })"
                    />
                  </div>
                  <input
                    uiInput
                    class="w-32!"
                    inputmode="decimal"
                    placeholder="Amount"
                    [attr.aria-label]="'Amount, line ' + (i + 1)"
                    [class.border-danger]="tried() && !!check().lineErrors[i]"
                    [name]="'amt' + i"
                    [ngModel]="l.amount"
                    (ngModelChange)="patch(i, { amount: $event })"
                  />
                  <button
                    uiButton
                    variant="ghost"
                    size="sm"
                    type="button"
                    icon="trash"
                    [attr.aria-label]="'Remove line ' + (i + 1)"
                    [disabled]="lines().length <= 1"
                    (click)="removeLine(i)"
                  ></button>
                </div>
                @if (tried() && check().lineErrors[i]; as msg) {
                  <p class="mt-1 text-xs text-danger">{{ msg }}</p>
                }
              </div>
            }
          </div>
          <button
            uiButton
            variant="outline"
            size="sm"
            type="button"
            icon="plus"
            class="mt-2"
            (click)="addLine()"
          >
            Add line
          </button>
        </fieldset>
        <div
          class="flex justify-between rounded-md bg-surface-2 px-3 py-2 text-sm"
          data-testid="budget-total"
        >
          <span class="text-fg-muted">Total</span>
          <span class="font-medium text-fg tabular-nums">{{ check().total | money }}</span>
        </div>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Save budget</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class BudgetDrawer {
  protected readonly data = inject<BudgetDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<BudgetDetail>>(DialogRef);
  private readonly b = this.data.budget;
  protected name = this.b?.name ?? '';
  protected yearId = this.b?.fiscal_year_id ?? this.data.yearId ?? this.data.years[0]?.id ?? '';
  protected branchId = this.b?.branch_id ?? '';
  protected notes = this.b?.notes ?? '';
  protected readonly lines = signal<DraftBudgetLine[]>(
    this.b?.lines.length
      ? this.b.lines.map((l) => ({ account_id: l.account_id, amount: fromMinor(l.amount_minor) }))
      : [blank()],
  );
  protected readonly check = computed(() => checkBudget(this.lines()));
  protected readonly tried = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected patch(i: number, p: Partial<DraftBudgetLine>): void {
    this.lines.update((ls) => ls.map((l, j) => (j === i ? { ...l, ...p } : l)));
  }

  protected addLine(): void {
    this.lines.update((ls) => [...ls, blank()]);
  }

  protected removeLine(i: number): void {
    this.lines.update((ls) => ls.filter((_, j) => j !== i));
  }

  protected async save(): Promise<void> {
    this.tried.set(true);
    this.error.set(null);
    if (!this.name.trim()) return this.error.set('Enter a name.');
    if (!this.yearId) return this.error.set('Choose a fiscal year.');
    const c = this.check();
    if (c.error) return this.error.set(c.error);
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          fiscal_year_id: this.yearId,
          branch_id: this.branchId || undefined,
          name: this.name.trim(),
          notes: this.notes.trim() || undefined,
          lines: c.lines,
        }),
      );
    } catch (e) {
      const p = toProblem(e);
      this.error.set(problemMessage(p, { codes: REPORT_ERRORS, fallback: 'Couldn’t save.' }));
    } finally {
      this.saving.set(false);
    }
  }
}
