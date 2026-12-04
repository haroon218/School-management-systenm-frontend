import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  type ComboOption,
  UiBadge,
  UiButton,
  UiCard,
  UiCheckbox,
  UiCombobox,
  UiDatePicker,
  UiEmptyState,
  UiFormField,
  UiIcon,
  UiInput,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
} from '../../../shared/ui';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import { FeesNav } from '../components/fees-nav';
import { CollectStore } from '../data-access/collect.store';
import {
  type InvoiceSummary,
  daysLate,
  isOverdue,
  periodText,
  todayIso,
} from '../data-access/invoices.models';
import { PaymentsApi } from '../data-access/payments.api';
import {
  PAYMENT_MODES,
  type PaymentMode,
  modeLabel,
  needsReference,
  newIdempotencyKey,
  planAllocation,
} from '../data-access/payments.models';

/** /fees/collect — the fast cashier screen: find a student, tick invoices, take the payment, print. */
@Component({
  selector: 'app-collect-page',
  imports: [
    DatePipe,
    FeesNav,
    FormsModule,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiCheckbox,
    UiCombobox,
    UiDatePicker,
    UiEmptyState,
    UiFormField,
    UiIcon,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  providers: [CollectStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Collect fees"
      description="Find a student, tick what is being paid, take the payment and print the receipt."
      [breadcrumbs]="[{ label: 'Fees', link: '/fees' }, { label: 'Collect' }]"
    >
      <a uiButton variant="outline" icon="receipt" routerLink="/fees/payments">Payments log</a>
    </ui-page-header>
    <app-fees-nav />

    <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div class="flex min-w-0 flex-col gap-4">
        <ui-card>
          <ui-form-field
            label="Student"
            for="col-student"
            hint="Name or admission number — type at least 2 characters"
          >
            <ui-combobox
              id="col-student"
              remote
              placeholder="Search students…"
              emptyText="Type at least 2 characters"
              [ngModel]="store.student()?.id ?? null"
              [options]="found()"
              [loading]="searching()"
              (search)="search($event)"
              (picked)="pick($event)"
            />
          </ui-form-field>
        </ui-card>

        @if (store.error(); as err) {
          <ui-card>
            <ui-empty-state
              icon="circle-alert"
              title="Couldn't load the student"
              [description]="err"
            >
              <button uiButton variant="outline" (click)="reload()">Try again</button>
            </ui-empty-state>
          </ui-card>
        } @else if (store.loading()) {
          <ui-card><ui-skeleton class="h-20" /></ui-card>
          <ui-card><ui-skeleton class="h-48" /></ui-card>
        } @else if (store.student(); as st) {
          <ui-card>
            <div class="flex flex-wrap items-start gap-x-6 gap-y-3">
              <div class="min-w-0 flex-1">
                <p class="text-base font-semibold text-fg">{{ st.full_name }}</p>
                <p class="text-sm text-fg-muted">
                  {{ st.admission_no }}
                  @if (st.class_label) {
                    · {{ st.class_label }}
                  }
                </p>
                @if (store.payer(); as g) {
                  <p class="mt-1 flex items-center gap-1.5 text-sm text-fg-muted">
                    <ui-icon name="phone" [size]="14" />
                    {{ g.full_name }} ({{ g.relationship }}) ·
                    <a class="text-primary-600 hover:underline" [href]="'tel:' + g.phone">{{
                      g.phone
                    }}</a>
                  </p>
                }
              </div>
              <div class="text-right">
                <p class="text-xs font-medium tracking-wide text-fg-muted uppercase">Total due</p>
                <p class="text-xl font-semibold text-fg tabular-nums">
                  {{ store.due() | money }}
                </p>
                <a
                  uiButton
                  variant="link"
                  size="sm"
                  [routerLink]="['/fees/ledger', st.id]"
                  class="mt-1"
                  >Statement</a
                >
              </div>
            </div>
            @if (st.siblings.length) {
              <div
                class="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3 text-sm"
              >
                <span class="text-fg-muted">Siblings:</span>
                @for (s of st.siblings; track s.id) {
                  <button uiButton variant="outline" size="sm" (click)="switchTo(s.id)">
                    {{ s.full_name }}
                  </button>
                }
              </div>
            }
          </ui-card>

          <ui-card flush>
            @if (store.invoices().length) {
              <table class="w-full text-sm">
                <caption class="sr-only">
                  Open invoices
                </caption>
                <thead>
                  <tr class="border-b border-border text-left text-xs text-fg-muted">
                    <th scope="col" class="w-10 px-4 py-2.5">
                      <input
                        type="checkbox"
                        uiCheckbox
                        aria-label="Select all invoices"
                        [checked]="store.selected().length === store.invoices().length"
                        [indeterminate]="
                          store.selected().length > 0 &&
                          store.selected().length < store.invoices().length
                        "
                        (change)="store.toggleAll()"
                      />
                    </th>
                    <th scope="col" class="py-2.5 pr-3 font-medium">Invoice</th>
                    <th scope="col" class="hidden py-2.5 pr-3 font-medium sm:table-cell">Due</th>
                    <th scope="col" class="py-2.5 pr-4 text-right font-medium">Balance</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-border">
                  @for (i of store.invoices(); track i.id) {
                    <tr class="cursor-pointer hover:bg-surface-muted" (click)="store.toggle(i.id)">
                      <td class="px-4 py-2.5" (click)="$event.stopPropagation()">
                        <input
                          type="checkbox"
                          uiCheckbox
                          [attr.aria-label]="'Pay ' + i.number"
                          [checked]="store.selectedSet().has(i.id)"
                          (change)="store.toggle(i.id)"
                        />
                      </td>
                      <td class="py-2.5 pr-3">
                        <p class="font-medium text-fg">{{ text(i.period_label) }}</p>
                        <p class="text-xs text-fg-muted">
                          {{ i.number }}
                          @if (i.status === 'partially_paid') {
                            · part paid
                          }
                        </p>
                      </td>
                      <td class="hidden py-2.5 pr-3 sm:table-cell">
                        <span class="whitespace-nowrap">{{ i.due_date | date: 'MMM d, y' }}</span>
                        @if (late(i)) {
                          <ui-badge tone="danger" class="ml-2">{{ lateDays(i) }}d late</ui-badge>
                        }
                      </td>
                      <td class="py-2.5 pr-4 text-right font-medium tabular-nums">
                        {{ i.balance_minor | money }}
                      </td>
                    </tr>
                  }
                </tbody>
                <tfoot>
                  <tr class="border-t border-border bg-surface-muted text-sm">
                    <td></td>
                    <th scope="row" class="py-2.5 pr-3 text-left font-medium text-fg">
                      {{ store.selected().length }} of {{ store.invoices().length }} selected
                    </th>
                    <td class="hidden sm:table-cell"></td>
                    <td class="py-2.5 pr-4 text-right font-semibold tabular-nums">
                      {{ store.selectedDue() | money }}
                    </td>
                  </tr>
                </tfoot>
              </table>
            } @else {
              <ui-empty-state
                icon="circle-check"
                title="Nothing due"
                description="All invoices are paid. A payment now is kept as advance for the next invoices."
              />
            }
          </ui-card>
        } @else {
          <ui-card>
            <ui-empty-state
              icon="search"
              title="Find a student to start"
              description="Their unpaid invoices appear here, oldest first."
            />
          </ui-card>
        }
      </div>

      @if (store.student() && !store.loading() && !store.error()) {
        <ui-card class="lg:sticky lg:top-4">
          @if (store.receipt(); as r) {
            <div class="flex flex-col items-center gap-2 py-2 text-center" role="status">
              <span
                class="flex size-12 items-center justify-center rounded-full bg-success-soft text-success"
              >
                <ui-icon name="circle-check" [size]="24" />
              </span>
              <p class="text-lg font-semibold text-fg">{{ r.amount_minor | money }} received</p>
              <p class="text-sm text-fg-muted">Receipt {{ r.receipt_no }} · {{ label(r.mode) }}</p>
            </div>
            <ul class="mt-3 divide-y divide-border border-y border-border text-sm">
              @for (a of r.allocations; track a.invoice_id) {
                <li class="flex justify-between gap-3 py-2">
                  <span class="text-fg">{{ text(a.period_label) }}</span>
                  <span class="tabular-nums">{{ a.amount_minor | money }}</span>
                </li>
              }
              @if (r.credit_minor) {
                <li class="flex justify-between gap-3 py-2">
                  <span class="text-fg">Kept as advance</span>
                  <span class="tabular-nums">{{ r.credit_minor | money }}</span>
                </li>
              }
            </ul>
            <div class="mt-4 flex flex-col gap-2">
              <a uiButton icon="printer" [routerLink]="['/fees/payments', r.id, 'receipt']"
                >Print receipt</a
              >
              <button uiButton variant="outline" (click)="nextStudent()">Next student</button>
              <button uiButton variant="ghost" (click)="another()">
                Another payment for {{ store.student()!.full_name }}
              </button>
            </div>
          } @else {
            <form
              class="flex flex-col gap-4"
              novalidate
              (submit)="$event.preventDefault(); submit()"
            >
              <h2 class="text-base font-semibold text-fg">Payment</h2>
              @if (formError(); as err) {
                <div
                  role="alert"
                  class="flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
                >
                  <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
                </div>
              }
              <ui-form-field label="Amount" for="col-amount" required [error]="shown('amount')">
                <input
                  uiInput
                  id="col-amount"
                  name="amount"
                  inputmode="decimal"
                  autocomplete="off"
                  class="text-lg! font-semibold tabular-nums"
                  [ngModel]="amountText()"
                  (ngModelChange)="typeAmount($event)"
                />
              </ui-form-field>
              <div class="-mt-2 flex flex-wrap gap-2">
                @if (store.selectedDue() && store.selectedDue() !== store.due()) {
                  <button
                    type="button"
                    uiButton
                    variant="outline"
                    size="sm"
                    (click)="setAmount(store.selectedDue())"
                  >
                    Selected · {{ store.selectedDue() | money }}
                  </button>
                }
                @if (store.due()) {
                  <button
                    type="button"
                    uiButton
                    variant="outline"
                    size="sm"
                    (click)="setAmount(store.due())"
                  >
                    All due · {{ store.due() | money }}
                  </button>
                }
              </div>
              <ui-form-field label="Mode" for="col-mode" required>
                <select
                  uiSelect
                  id="col-mode"
                  name="mode"
                  [ngModel]="mode()"
                  (ngModelChange)="mode.set($event)"
                >
                  @for (m of modes; track m.value) {
                    <option [value]="m.value" [selected]="m.value === mode()">{{ m.label }}</option>
                  }
                </select>
              </ui-form-field>
              @if (refLabel(); as rl) {
                <ui-form-field
                  label="Reference"
                  for="col-ref"
                  required
                  [error]="shown('reference')"
                >
                  <input
                    uiInput
                    id="col-ref"
                    name="reference"
                    autocomplete="off"
                    [placeholder]="rl"
                    [(ngModel)]="reference"
                  />
                </ui-form-field>
              }
              <ui-form-field label="Date received" for="col-date" required [error]="shown('date')">
                <ui-date-picker id="col-date" name="date" [max]="today" [(ngModel)]="date" />
              </ui-form-field>
              @if (store.student()!.guardians.length) {
                <ui-form-field label="Received from" for="col-payer">
                  <select uiSelect id="col-payer" name="payer" [(ngModel)]="payerId">
                    @for (g of store.student()!.guardians; track g.guardian_id) {
                      <option [value]="g.guardian_id" [selected]="g.guardian_id === payerId">
                        {{ g.full_name }} ({{ g.relationship }})
                      </option>
                    }
                    <option value="" [selected]="!payerId">Someone else</option>
                  </select>
                </ui-form-field>
              }
              <ui-form-field label="Note" for="col-notes">
                <input uiInput id="col-notes" name="notes" autocomplete="off" [(ngModel)]="notes" />
              </ui-form-field>

              @if (plan().lines.length || plan().advance_minor) {
                <div class="rounded-lg bg-surface-muted p-3 text-sm">
                  <p class="mb-1.5 text-xs font-medium tracking-wide text-fg-muted uppercase">
                    Applied to
                  </p>
                  <ul class="flex flex-col gap-1">
                    @for (l of plan().lines; track l.invoice.id) {
                      <li class="flex justify-between gap-3">
                        <span class="text-fg">
                          {{ text(l.invoice.period_label) }}
                          @if (l.amount_minor < l.invoice.balance_minor) {
                            <span class="text-fg-muted">(part)</span>
                          }
                        </span>
                        <span class="tabular-nums">{{ l.amount_minor | money }}</span>
                      </li>
                    }
                    @if (plan().advance_minor) {
                      <li class="flex justify-between gap-3">
                        <span class="text-fg">Advance (next invoices)</span>
                        <span class="tabular-nums">{{ plan().advance_minor | money }}</span>
                      </li>
                    }
                  </ul>
                </div>
              }

              <button
                uiButton
                type="submit"
                size="lg"
                icon="wallet"
                [loading]="store.saving()"
                [disabled]="!amount()"
              >
                Collect {{ amount() ? (amount() | money) : '' }}
              </button>
              <p class="-mt-2 text-center text-xs text-fg-subtle">Press Enter to collect</p>
            </form>
          }
        </ui-card>
      }
    </div>
  `,
})
export class CollectPage {
  protected readonly store = inject(CollectStore);
  private readonly api = inject(PaymentsApi);
  private readonly ctx = inject(TenantContext);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly modes = PAYMENT_MODES;
  protected readonly text = periodText;
  protected readonly label = modeLabel;
  protected readonly today = todayIso();

  protected readonly found = signal<ComboOption[]>([]);
  protected readonly searching = signal(false);
  private searchSeq = 0;

  /** What the cashier typed; follows the selected total until they edit it. */
  protected readonly amountText = signal('');
  private readonly amountEdited = signal(false);
  protected readonly amount = computed(() => toMinor(this.amountText()) ?? 0);
  protected readonly mode = signal<PaymentMode>('cash');
  protected reference = '';
  protected date: string | null = todayIso();
  protected payerId = '';
  protected notes = '';
  private idempotencyKey = newIdempotencyKey();

  protected readonly submitted = signal(false);
  protected readonly serverErrors = signal<Record<string, string>>({});
  protected readonly formError = signal<string | null>(null);

  protected readonly refLabel = computed(() =>
    needsReference(this.mode())
      ? PAYMENT_MODES.find((m) => m.value === this.mode())?.reference
      : null,
  );
  protected readonly plan = computed(() =>
    planAllocation(this.store.invoices(), this.store.selectedSet(), this.amount()),
  );

  constructor() {
    // The amount follows the ticked invoices until the cashier types their own.
    effect(() => {
      const due = this.store.selectedDue();
      untracked(() => {
        if (!this.amountEdited()) this.amountText.set(due ? fromMinor(due) : '');
      });
    });
    // A new student starts a fresh form.
    effect(() => {
      const st = this.store.student();
      untracked(() => {
        this.resetForm(st ? (this.store.payer()?.guardian_id ?? '') : '');
        // Arriving by link (?student=) or a sibling switch: the box shows the student by name.
        if (st && !this.found().some((o) => o.value === st.id))
          this.found.set([
            {
              value: st.id,
              label: st.full_name,
              hint: [st.admission_no, st.class_label].filter(Boolean).join(' · '),
            },
          ]);
      });
    });
    const id = this.route.snapshot.queryParamMap.get('student');
    if (id) void this.store.select(id);
    afterNextRender(() => {
      if (!id) this.focus('#col-student input, #col-student');
    });
  }

  protected late(i: InvoiceSummary): boolean {
    return isOverdue(i, this.today);
  }

  protected lateDays(i: { due_date: string }): number {
    return daysLate(i.due_date, this.today);
  }

  protected async search(q: string): Promise<void> {
    const mine = ++this.searchSeq;
    if (q.trim().length < 2) {
      this.found.set([]);
      return;
    }
    this.searching.set(true);
    try {
      const list = await firstValueFrom(
        this.api.searchStudents(q, this.ctx.branchId() ?? undefined),
      );
      if (mine !== this.searchSeq) return;
      this.found.set(
        list.map((s) => ({
          value: s.id,
          label: s.full_name,
          hint: [s.admission_no, s.class_label].filter(Boolean).join(' · '),
        })),
      );
    } catch {
      if (mine === this.searchSeq) this.found.set([]);
    } finally {
      if (mine === this.searchSeq) this.searching.set(false);
    }
  }

  protected pick(o: ComboOption | null): void {
    if (!o) {
      this.store.clear();
      void this.router.navigate([], { queryParams: {}, replaceUrl: true });
      return;
    }
    void this.switchTo(o.value as string);
  }

  protected async switchTo(id: string): Promise<void> {
    void this.router.navigate([], { queryParams: { student: id }, replaceUrl: true });
    await this.store.select(id);
    this.focus('#col-amount');
  }

  protected reload(): void {
    const id = this.route.snapshot.queryParamMap.get('student') ?? this.store.student()?.id;
    if (id) void this.store.select(id);
  }

  protected typeAmount(v: string): void {
    this.amountEdited.set(true);
    this.amountText.set(v);
  }

  protected setAmount(minor: number): void {
    this.amountEdited.set(true);
    this.amountText.set(fromMinor(minor));
    this.focus('#col-amount');
  }

  private resetForm(payer: string): void {
    this.amountEdited.set(false);
    this.amountText.set(this.store.selectedDue() ? fromMinor(this.store.selectedDue()) : '');
    this.mode.set('cash');
    this.reference = '';
    this.date = todayIso();
    this.payerId = payer;
    this.notes = '';
    this.submitted.set(false);
    this.serverErrors.set({});
    this.formError.set(null);
    this.idempotencyKey = newIdempotencyKey();
  }

  private errors(): Record<string, string> {
    const e: Record<string, string> = {};
    const t = this.amountText().trim();
    if (!t) e['amount'] = 'Enter the amount received.';
    else if (toMinor(t) === null) e['amount'] = 'Use a number with up to 2 decimals.';
    else if (!this.amount()) e['amount'] = 'The amount must be more than zero.';
    if (this.refLabel() && !this.reference.trim())
      e['reference'] = `Add the ${this.refLabel()!.toLowerCase()} so it can be traced.`;
    if (!this.date) e['date'] = 'Pick the date the money was received.';
    else if (this.date > this.today) e['date'] = "The date can't be in the future.";
    return e;
  }

  protected shown(k: string): string | null {
    return (this.submitted() && this.errors()[k]) || this.serverErrors()[k] || null;
  }

  protected async submit(): Promise<void> {
    this.submitted.set(true);
    this.serverErrors.set({});
    this.formError.set(null);
    if (Object.keys(this.errors()).length) {
      this.focus('[aria-invalid="true"], #col-amount');
      return;
    }
    const st = this.store.student()!;
    const plan = this.plan();
    const selected = this.store.selectedSet();
    const paidAt =
      this.date === this.today ? undefined : new Date(`${this.date}T12:00:00`).toISOString();
    try {
      await this.store.pay({
        student_id: st.id,
        amount_minor: this.amount(),
        mode: this.mode(),
        idempotency_key: this.idempotencyKey,
        ...(this.reference.trim() ? { reference: this.reference.trim() } : {}),
        ...(paidAt ? { paid_at: paidAt } : {}),
        ...(this.payerId ? { payer_guardian_id: this.payerId } : {}),
        ...(this.notes.trim() ? { notes: this.notes.trim() } : {}),
        allocations: plan.lines
          .filter((l) => selected.has(l.invoice.id))
          .map((l) => ({ invoice_id: l.invoice.id, amount_minor: l.amount_minor })),
      });
      this.resetForm(this.payerId);
    } catch (e) {
      const p = toProblem(e);
      const map: Record<string, string> = {
        amount_minor: 'amount',
        paid_at: 'date',
        reference: 'reference',
      };
      const fields: Record<string, string> = {};
      for (const fe of p.errors ?? []) if (map[fe.field]) fields[map[fe.field]] = fe.message;
      this.serverErrors.set(fields);
      if (!Object.keys(fields).length)
        this.formError.set(
          p.errors?.[0]?.message ?? p.detail ?? 'The payment was not saved. Try again.',
        );
      // A changed or failed request is a new attempt only after it was rejected by the server.
      if (p.status && p.status < 500) this.idempotencyKey = newIdempotencyKey();
    }
  }

  protected nextStudent(): void {
    this.store.clear();
    void this.router.navigate([], { queryParams: {}, replaceUrl: true });
    this.focus('#col-student input, #col-student');
  }

  protected another(): void {
    this.store.dismissReceipt();
    this.focus('#col-amount');
  }

  private focus(selector: string): void {
    setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), 0);
  }
}
