import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  type ComboOption,
  UiButton,
  UiCombobox,
  UiDatePicker,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  UiInput,
  UiSelect,
} from '../../../shared/ui';
import { toMinor } from '../../../shared/utils/money';
import { FeesApi } from '../data-access/fees.api';
import {
  type DiscountType,
  FEES_ERRORS,
  type StudentDiscountCreate,
  discountValue,
  okPercent,
} from '../data-access/fees.models';
import { problemMessage } from '../../../core/http/problem';

export interface GrantDrawerData {
  types: DiscountType[];
  canApprove: boolean;
  save: (input: StudentDiscountCreate) => Promise<unknown>;
}

/** Grant a manual discount (scholarship, hardship …) to one student for the switcher year. */
@Component({
  selector: 'app-grant-drawer',
  imports: [
    FormsModule,
    UiButton,
    UiCombobox,
    UiDatePicker,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
  ],
  providers: [MoneyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell title="Grant a discount" [description]="'For ' + (yearName() ?? 'this year')">
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); submit()">
        <ui-form-field label="Student" for="gr-student" required [error]="shown('student')">
          <ui-combobox
            id="gr-student"
            name="student"
            remote
            placeholder="Name or admission no."
            emptyText="Type at least 2 characters"
            [(ngModel)]="studentId"
            [options]="found()"
            [loading]="searching()"
            (search)="search($event)"
          />
        </ui-form-field>
        <ui-form-field label="Discount" for="gr-type" required [hint]="typeHint()">
          <select
            uiSelect
            id="gr-type"
            name="type"
            [ngModel]="typeId()"
            (ngModelChange)="typeId.set($event)"
          >
            @for (t of data.types; track t.id) {
              <option [value]="t.id" [selected]="t.id === typeId()">
                {{ t.name }} · {{ value(t) }}
              </option>
            }
          </select>
        </ui-form-field>
        @if (type(); as t) {
          @if (t.kind === 'percentage') {
            <ui-form-field
              label="Percent off"
              for="gr-pct"
              [hint]="'Leave blank for the standard ' + t.percent + '%'"
              [error]="shown('percent')"
            >
              <input uiInput id="gr-pct" name="pct" inputmode="decimal" [(ngModel)]="percent" />
            </ui-form-field>
          } @else {
            <ui-form-field
              label="Amount off"
              for="gr-amt"
              [hint]="'Leave blank for the standard ' + value(t)"
              [error]="shown('amount')"
            >
              <input uiInput id="gr-amt" name="amt" inputmode="decimal" [(ngModel)]="amount" />
            </ui-form-field>
          }
        }
        <div class="grid gap-4 sm:grid-cols-2">
          <ui-form-field label="Valid from" for="gr-from" hint="Blank = start of the year">
            <ui-date-picker id="gr-from" name="from" [(ngModel)]="validFrom" />
          </ui-form-field>
          <ui-form-field
            label="Valid to"
            for="gr-to"
            hint="Blank = end of the year"
            [error]="shown('dates')"
          >
            <ui-date-picker id="gr-to" name="to" [(ngModel)]="validTo" />
          </ui-form-field>
        </div>
        <ui-form-field label="Reason" for="gr-reason" required [error]="shown('reason')">
          <textarea uiInput id="gr-reason" name="reason" rows="3" [(ngModel)]="reason"></textarea>
        </ui-form-field>
        @if (type()?.requires_approval && !data.canApprove) {
          <p class="flex gap-2 text-sm text-fg-muted">
            <ui-icon name="info" [size]="16" class="mt-0.5 shrink-0" />It stays pending until
            someone approves it.
          </p>
        }
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">
          {{
            type()?.requires_approval && !data.canApprove ? 'Request discount' : 'Grant discount'
          }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class GrantDrawer {
  protected readonly data = inject<GrantDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly api = inject(FeesApi);
  private readonly ctx = inject(TenantContext);
  private readonly money = inject(MoneyPipe);

  protected readonly yearName = computed(() => this.ctx.academicYear()?.name);
  protected readonly found = signal<ComboOption[]>([]);
  protected readonly searching = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly touched = signal(false);
  private readonly serverErrors = signal<Record<string, string>>({});

  protected studentId: string | null = null;
  protected readonly typeId = signal(this.data.types[0]?.id ?? '');
  protected readonly type = computed(() => this.data.types.find((t) => t.id === this.typeId()));
  protected readonly typeHint = computed(() =>
    this.type()?.max_amount_minor
      ? `Capped at ${this.money.transform(this.type()!.max_amount_minor)} a year`
      : '',
  );
  protected percent = '';
  protected amount = '';
  protected validFrom = '';
  protected validTo = '';
  protected reason = '';
  private seq = 0;

  protected value(t: DiscountType): string {
    return discountValue(t, (m) => this.money.transform(m));
  }

  protected async search(q: string): Promise<void> {
    const mine = ++this.seq;
    if (q.trim().length < 2) {
      this.found.set([]);
      return;
    }
    this.searching.set(true);
    try {
      const list = await firstValueFrom(
        this.api.searchStudents(q, this.ctx.branchId() ?? undefined),
      );
      if (mine !== this.seq) return;
      this.found.set(
        list.map((s) => ({
          value: s.id,
          label: s.full_name,
          hint: [s.admission_no, s.class_label].filter(Boolean).join(' · '),
        })),
      );
    } catch {
      if (mine === this.seq) this.found.set([]);
    } finally {
      if (mine === this.seq) this.searching.set(false);
    }
  }

  private errors(): Record<string, string> {
    const e: Record<string, string> = {};
    if (!this.studentId) e['student'] = 'Pick a student.';
    if (!this.reason.trim()) e['reason'] = 'Say why — it shows on the approval.';
    const t = this.type();
    if (t?.kind === 'percentage' && this.percent.trim() && !okPercent(this.percent))
      e['percent'] = 'A percent from 0.01 to 100.';
    if (t?.kind === 'fixed' && this.amount.trim() && !toMinor(this.amount))
      e['amount'] = 'Enter an amount like 5000.';
    if (this.validFrom && this.validTo && this.validTo < this.validFrom)
      e['dates'] = 'Ends before it starts.';
    return e;
  }

  protected shown(field: string): string | null {
    return (this.touched() ? this.errors()[field] : null) ?? this.serverErrors()[field] ?? null;
  }

  protected async submit(): Promise<void> {
    this.touched.set(true);
    this.serverErrors.set({});
    const t = this.type();
    const year = this.ctx.academicYearId();
    if (Object.keys(this.errors()).length || !t || !year) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.save({
        student_id: this.studentId!,
        discount_type_id: t.id,
        academic_year_id: year,
        reason: this.reason.trim(),
        ...(t.kind === 'percentage' && this.percent.trim()
          ? { percent: Number(this.percent) }
          : {}),
        ...(t.kind === 'fixed' && this.amount.trim()
          ? { amount_minor: toMinor(this.amount)! }
          : {}),
        ...(this.validFrom ? { valid_from: this.validFrom } : {}),
        ...(this.validTo ? { valid_to: this.validTo } : {}),
      });
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      const map: Record<string, string> = {
        student_id: 'student',
        amount_minor: 'amount',
        valid_to: 'dates',
        valid_from: 'dates',
      };
      const se: Record<string, string> = {};
      for (const fe of p.errors ?? []) se[map[fe.field] ?? fe.field] = fe.message;
      this.serverErrors.set(se);
      this.error.set(
        problemMessage(p, { codes: FEES_ERRORS, fallback: 'Could not grant the discount.' }),
      );
    } finally {
      this.saving.set(false);
    }
  }
}
