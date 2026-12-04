import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiPageHeader,
  UiSkeleton,
  UiStatCard,
} from '../../../shared/ui';
import { periodText } from '../data-access/invoices.models';
import { PaymentsApi } from '../data-access/payments.api';
import {
  LEDGER_KIND,
  type Ledger,
  type LedgerEntry,
  type PayerProfile,
  feePayer,
  modeLabel,
} from '../data-access/payments.models';

/**
 * /fees/ledger/:studentId — a student's fee statement with a running balance;
 * /fees/ledger/family/:guardianId — all of a guardian's children together.
 */
@Component({
  selector: 'app-ledger-page',
  imports: [
    DatePipe,
    HasPermissionDirective,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSkeleton,
    UiStatCard,
  ],
  providers: [MoneyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="print:hidden">
      <ui-page-header
        [title]="title()"
        [description]="subtitle()"
        [breadcrumbs]="[
          { label: 'Fees', link: '/fees' },
          { label: 'Defaulters', link: '/fees/defaulters' },
          { label: guardianId() ? 'Family statement' : 'Statement' },
        ]"
      >
        @if (guardianId() && ledger()?.students?.length) {
          <a uiButton variant="ghost" [routerLink]="['/fees/ledger', ledger()!.students[0].id]"
            >One child</a
          >
        } @else if (payerId()) {
          <a uiButton variant="ghost" [routerLink]="['/fees/ledger/family', payerId()]"
            >Whole family</a
          >
        }
        <button uiButton variant="outline" icon="printer" [disabled]="!ledger()" (click)="print()">
          Print
        </button>
        @if (studentId()) {
          <a
            uiButton
            icon="wallet"
            routerLink="/fees/collect"
            [queryParams]="{ student: studentId() }"
            *hasPermission="'fees.payment.create'"
            >Collect</a
          >
        }
      </ui-page-header>
    </div>
    <div class="mb-4 hidden print:block">
      <p class="text-lg font-bold text-fg">{{ title() }}</p>
      <p class="text-sm text-fg-muted">{{ subtitle() }} · as of {{ now | date: 'dd MMM y' }}</p>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the statement" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!ledger()) {
      <div class="mb-4 grid gap-4 sm:grid-cols-3">
        @for (k of [1, 2, 3]; track k) {
          <ui-card><ui-skeleton class="h-14" /></ui-card>
        }
      </div>
      <ui-card><ui-skeleton class="h-64" /></ui-card>
    } @else {
      @let l = ledger()!;
      <div class="mb-4 grid gap-4 sm:grid-cols-3 print:grid-cols-3">
        <ui-stat-card label="Billed" [value]="money(totals().debit)" icon="file-text" />
        <ui-stat-card label="Paid" [value]="money(totals().credit)" icon="wallet" tone="success" />
        <ui-stat-card
          [label]="l.balance_minor < 0 ? 'Advance' : 'Balance due'"
          [value]="money(abs(l.balance_minor))"
          icon="receipt"
          [tone]="l.balance_minor > 0 ? 'danger' : 'success'"
        />
      </div>
      @if (l.available_credit_minor) {
        <p class="mb-4 text-sm text-fg-muted">
          {{ l.available_credit_minor | money }} advance is waiting to be adjusted against the next
          invoices.
        </p>
      }

      <ui-card flush>
        @if (l.entries.length) {
          <div class="overflow-x-auto">
            <table class="w-full min-w-[40rem] text-sm">
              <caption class="sr-only">
                Statement entries, oldest first
              </caption>
              <thead>
                <tr class="border-b border-border text-left text-xs text-fg-muted">
                  <th scope="col" class="px-4 py-2.5 font-medium">Date</th>
                  @if (l.students.length > 1) {
                    <th scope="col" class="py-2.5 pr-3 font-medium">Student</th>
                  }
                  <th scope="col" class="py-2.5 pr-3 font-medium">Entry</th>
                  <th scope="col" class="py-2.5 pr-3 text-right font-medium">Charged</th>
                  <th scope="col" class="py-2.5 pr-3 text-right font-medium">Paid</th>
                  <th scope="col" class="py-2.5 pr-4 text-right font-medium">Balance</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-border">
                @for (e of l.entries; track e.kind + e.ref_id) {
                  <tr>
                    <td class="px-4 py-2 whitespace-nowrap text-fg-muted">
                      {{ e.at | date: 'MMM d, y' }}
                    </td>
                    @if (l.students.length > 1) {
                      <td class="py-2 pr-3 text-fg">{{ studentName(e.student_id) }}</td>
                    }
                    <td class="py-2 pr-3">
                      <p class="text-fg">
                        {{ kind[e.kind] }}
                        @if (e.kind === 'payment' || e.kind === 'payment_reversal') {
                          <a
                            class="text-primary-600 hover:underline print:text-fg print:no-underline"
                            [routerLink]="['/fees/payments', e.ref_id, 'receipt']"
                            >{{ e.ref }}</a
                          >
                        } @else {
                          <span class="text-fg-muted">{{ e.ref }}</span>
                        }
                        @if (e.kind === 'invoice_void' || e.kind === 'payment_reversal') {
                          <ui-badge tone="neutral" class="ml-1">reversal</ui-badge>
                        }
                      </p>
                      @if (detail(e); as d) {
                        <p class="text-xs text-fg-muted">{{ d }}</p>
                      }
                    </td>
                    <td class="py-2 pr-3 text-right tabular-nums">
                      {{ e.debit_minor ? (e.debit_minor | money) : '' }}
                    </td>
                    <td class="py-2 pr-3 text-right tabular-nums text-success">
                      {{ e.credit_minor ? (e.credit_minor | money) : '' }}
                    </td>
                    <td class="py-2 pr-4 text-right font-medium tabular-nums">
                      {{ e.balance_minor < 0 ? '−' : '' }}{{ abs(e.balance_minor) | money }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <ui-empty-state
            icon="file-text"
            title="Nothing on the statement yet"
            description="Invoices and payments appear here as they happen."
          />
        }
      </ui-card>
    }
  `,
})
export class LedgerPage {
  /** Route params (one of them is set). */
  readonly studentId = input<string>();
  readonly guardianId = input<string>();
  private readonly api = inject(PaymentsApi);
  private readonly moneyPipe = inject(MoneyPipe);
  protected readonly kind = LEDGER_KIND;
  protected readonly abs = Math.abs;
  protected readonly now = new Date();

  protected readonly ledger = signal<Ledger | null>(null);
  protected readonly profile = signal<PayerProfile | null>(null);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  protected readonly payerId = computed(() => {
    const p = this.profile();
    return p && p.siblings.length ? (feePayer(p)?.guardian_id ?? null) : null;
  });
  protected readonly title = computed(() => {
    const l = this.ledger();
    if (this.guardianId()) return 'Family statement';
    return l?.students[0]?.full_name ?? 'Statement';
  });
  protected readonly subtitle = computed(() => {
    const l = this.ledger();
    if (!l) return 'Fee statement with a running balance.';
    if (this.guardianId())
      return l.students.map((s) => `${s.full_name} (${s.admission_no})`).join(', ');
    const p = this.profile();
    return [l.students[0]?.admission_no, p?.class_label, 'fee statement']
      .filter(Boolean)
      .join(' · ');
  });
  /** Billed = invoices − voided; paid = payments − reversed. */
  protected readonly totals = computed(() => {
    const sum = (k: LedgerEntry['kind'], f: (x: LedgerEntry) => number) =>
      (this.ledger()?.entries ?? []).filter((x) => x.kind === k).reduce((a, x) => a + f(x), 0);
    return {
      debit: sum('invoice', (x) => x.debit_minor) - sum('invoice_void', (x) => x.credit_minor),
      credit: sum('payment', (x) => x.credit_minor) - sum('payment_reversal', (x) => x.debit_minor),
    };
  });

  constructor() {
    effect(() => {
      this.studentId();
      this.guardianId();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.ledger.set(null);
    const sid = this.studentId();
    const gid = this.guardianId();
    try {
      const [ledger, profile] = await Promise.all([
        firstValueFrom(sid ? this.api.studentLedger(sid) : this.api.familyLedger(gid!)),
        sid ? firstValueFrom(this.api.profile(sid)).catch(() => null) : Promise.resolve(null),
      ]);
      if (mine !== this.seq) return;
      this.profile.set(profile);
      this.ledger.set(ledger);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected money(minor: number): string {
    return this.moneyPipe.transform(minor);
  }

  protected studentName(id: string): string {
    return this.ledger()?.students.find((s) => s.id === id)?.full_name ?? '';
  }

  /** Invoice entries carry the period, payments the mode, reversals the reason. */
  protected detail(e: LedgerEntry): string {
    if (e.kind === 'invoice') return periodText(e.detail);
    if (e.kind === 'payment') return modeLabel(e.detail);
    return e.detail;
  }

  protected print(): void {
    window.print();
  }
}
