import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiButton } from '../../../shared/ui/button/button';
import { type ComboOption, UiCombobox } from '../../../shared/ui/combobox/combobox';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { fromMinor } from '../../../shared/utils/money';
import {
  ACCOUNT_ERRORS,
  checkVoucher,
  toLineInputs,
  type DraftLine,
  type Journal,
  type VoucherInput,
} from '../data-access/accounts.models';
import { problemMessage } from '../../../core/http/problem';

export interface VoucherDrawerData {
  /** Posting accounts that are active. */
  accounts: ComboOption[];
  branches: { id: string; name: string }[];
  branchId: string | null;
  /** Editing a draft or rejected voucher. */
  journal?: Journal;
  /** Whether "Save and submit" is offered (accounts.journal.create). */
  canSubmit: boolean;
  save: (input: VoucherInput) => Promise<Journal>;
}

const blank = (): DraftLine => ({ account_id: '', debit: '', credit: '', memo: '' });

/** Draft a manual journal voucher: debits must equal credits before it can be saved. */
@Component({
  selector: 'app-voucher-drawer',
  imports: [
    FormsModule,
    MoneyPipe,
    UiButton,
    UiCombobox,
    UiDatePicker,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.journal ? 'Edit voucher' : 'New journal voucher'"
      description="Each line is a debit or a credit. It's posted once approved."
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault()">
        <div class="grid gap-4 sm:grid-cols-2">
          <ui-form-field label="Date" for="v-date" required>
            <ui-date-picker
              id="v-date"
              name="date"
              [ngModel]="date()"
              (ngModelChange)="date.set($event)"
            />
          </ui-form-field>
          <ui-form-field label="Branch" for="v-branch" required>
            <select
              uiSelect
              id="v-branch"
              name="branch"
              [ngModel]="branchId()"
              (ngModelChange)="branchId.set($event)"
            >
              @for (b of data.branches; track b.id) {
                <option [value]="b.id">{{ b.name }}</option>
              }
            </select>
          </ui-form-field>
        </div>
        <ui-form-field label="Narration" for="v-memo">
          <input
            uiInput
            id="v-memo"
            name="memo"
            maxlength="500"
            placeholder="What this voucher is for"
            [(ngModel)]="memo"
          />
        </ui-form-field>

        <fieldset>
          <legend class="mb-2 text-sm font-medium text-fg">Lines</legend>
          <div class="flex flex-col gap-3">
            @for (l of lines(); track $index; let i = $index) {
              <div
                class="rounded-md border p-3"
                [class]="tried() && check().lineErrors[i] ? 'border-danger' : 'border-border'"
                [attr.data-testid]="'line-' + i"
              >
                <div class="flex items-start gap-2">
                  <div class="min-w-0 flex-1">
                    <label class="sr-only" [for]="'v-acc-' + i">Account, line {{ i + 1 }}</label>
                    <ui-combobox
                      [id]="'v-acc-' + i"
                      [name]="'acc' + i"
                      placeholder="Account"
                      [options]="data.accounts"
                      [ngModel]="l.account_id"
                      (ngModelChange)="patch(i, { account_id: $event ?? '' })"
                    />
                  </div>
                  <button
                    uiButton
                    variant="ghost"
                    size="sm"
                    type="button"
                    icon="trash"
                    [attr.aria-label]="'Remove line ' + (i + 1)"
                    [disabled]="lines().length <= 2"
                    (click)="removeLine(i)"
                  ></button>
                </div>
                <div class="mt-2 grid grid-cols-2 gap-2">
                  <input
                    uiInput
                    inputmode="decimal"
                    placeholder="Debit"
                    [attr.aria-label]="'Debit, line ' + (i + 1)"
                    [name]="'dr' + i"
                    [ngModel]="l.debit"
                    (ngModelChange)="patch(i, { debit: $event })"
                  />
                  <input
                    uiInput
                    inputmode="decimal"
                    placeholder="Credit"
                    [attr.aria-label]="'Credit, line ' + (i + 1)"
                    [name]="'cr' + i"
                    [ngModel]="l.credit"
                    (ngModelChange)="patch(i, { credit: $event })"
                  />
                </div>
                <input
                  uiInput
                  class="mt-2"
                  placeholder="Line note (optional)"
                  maxlength="300"
                  [attr.aria-label]="'Note, line ' + (i + 1)"
                  [name]="'memo' + i"
                  [ngModel]="l.memo"
                  (ngModelChange)="patch(i, { memo: $event })"
                />
                @if (tried() && check().lineErrors[i]; as msg) {
                  <p class="mt-1.5 text-xs text-danger">{{ msg }}</p>
                }
              </div>
            }
          </div>
          <div class="mt-2 flex gap-2">
            <button
              uiButton
              variant="outline"
              size="sm"
              type="button"
              icon="plus"
              (click)="addLine()"
            >
              Add line
            </button>
            @if (check().difference && lines().length >= 2) {
              <button uiButton variant="ghost" size="sm" type="button" (click)="balance()">
                Balance last line
              </button>
            }
          </div>
        </fieldset>

        <dl
          class="grid grid-cols-3 gap-2 rounded-md bg-surface-2 px-3 py-2 text-sm"
          data-testid="totals"
        >
          <div>
            <dt class="text-xs text-fg-muted">Debits</dt>
            <dd class="font-medium text-fg tabular-nums">{{ check().debit | money }}</dd>
          </div>
          <div>
            <dt class="text-xs text-fg-muted">Credits</dt>
            <dd class="font-medium text-fg tabular-nums">{{ check().credit | money }}</dd>
          </div>
          <div>
            <dt class="text-xs text-fg-muted">Difference</dt>
            <dd
              class="font-medium tabular-nums"
              [class]="check().difference ? 'text-danger' : 'text-success'"
            >
              {{ check().difference ? (abs(check().difference) | money) : 'Balanced' }}
            </dd>
          </div>
        </dl>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button
          uiButton
          [variant]="data.canSubmit ? 'outline' : 'primary'"
          type="button"
          [loading]="saving() === 'draft'"
          [disabled]="!!saving()"
          (click)="submit(false)"
        >
          Save draft
        </button>
        @if (data.canSubmit) {
          <button
            uiButton
            type="button"
            [loading]="saving() === 'submit'"
            [disabled]="!!saving()"
            (click)="submit(true)"
          >
            Submit for approval
          </button>
        }
      </div>
    </ui-drawer-shell>
  `,
})
export class VoucherDrawer {
  protected readonly data = inject<VoucherDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Journal>>(DialogRef);
  private readonly j = this.data.journal;
  protected readonly date = signal<string | null>(this.j?.date ?? todayIso());
  protected readonly branchId = signal(
    this.j?.branch_id ?? this.data.branchId ?? this.data.branches[0]?.id ?? '',
  );
  protected memo = this.j?.memo ?? '';
  protected readonly lines = signal<DraftLine[]>(
    this.j
      ? this.j.lines.map((l) => ({
          account_id: l.account_id,
          debit: l.debit_minor ? fromMinor(l.debit_minor) : '',
          credit: l.credit_minor ? fromMinor(l.credit_minor) : '',
          memo: l.memo ?? '',
        }))
      : [blank(), blank()],
  );
  protected readonly check = computed(() => checkVoucher(this.lines()));
  protected readonly tried = signal(false);
  protected readonly saving = signal<'draft' | 'submit' | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly abs = Math.abs;

  protected patch(i: number, p: Partial<DraftLine>): void {
    this.lines.update((ls) => ls.map((l, j) => (j === i ? { ...l, ...p } : l)));
  }

  protected addLine(): void {
    this.lines.update((ls) => [...ls, blank()]);
  }

  protected removeLine(i: number): void {
    this.lines.update((ls) => ls.filter((_, j) => j !== i));
  }

  /** Puts the difference on the last line, on whichever side closes it. */
  protected balance(): void {
    const ls = this.lines();
    const last = ls.length - 1;
    const others = checkVoucher(
      ls.map((l, j) => (j === last ? { ...l, debit: '', credit: '' } : l)),
    );
    const diff = others.debit - others.credit;
    if (!diff) return;
    this.patch(
      last,
      diff > 0 ? { debit: '', credit: fromMinor(diff) } : { debit: fromMinor(-diff), credit: '' },
    );
  }

  protected async submit(submit: boolean): Promise<void> {
    this.tried.set(true);
    this.error.set(null);
    const c = this.check();
    if (!this.date()) {
      this.error.set('Choose a date.');
      return;
    }
    if (c.error) {
      this.error.set(c.error);
      return;
    }
    if (this.saving()) return;
    this.saving.set(submit ? 'submit' : 'draft');
    try {
      const j = await this.data.save({
        branch_id: this.branchId(),
        date: this.date()!,
        memo: this.memo.trim() || undefined,
        lines: toLineInputs(this.lines()),
        submit,
      });
      this.ref.close(j);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(
        problemMessage(p, { codes: ACCOUNT_ERRORS, fallback: 'Couldn’t save. Try again.' }),
      );
    } finally {
      this.saving.set(null);
    }
  }
}
