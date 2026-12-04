import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiButton, UiCard, UiEmptyState, UiPageHeader, UiSkeleton } from '../../../shared/ui';
import { periodText } from '../data-access/invoices.models';
import { PaymentsApi } from '../data-access/payments.api';
import { type Payment, modeLabel } from '../data-access/payments.models';

/** /fees/payments/:id/receipt — a printable fee receipt (A5 portrait). */
@Component({
  selector: 'app-receipt-page',
  imports: [
    DatePipe,
    MoneyPipe,
    RouterLink,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="print:hidden">
      <ui-page-header
        [title]="'Receipt ' + (pay()?.receipt_no ?? '')"
        description="Prints on one A5 page."
        [breadcrumbs]="[
          { label: 'Fees', link: '/fees' },
          { label: 'Payments', link: '/fees/payments' },
          { label: 'Receipt' },
        ]"
      >
        <a uiButton variant="ghost" icon="arrow-left" routerLink="/fees/payments">Payments</a>
        @if (pay(); as p) {
          <a
            uiButton
            variant="outline"
            icon="wallet"
            routerLink="/fees/collect"
            [queryParams]="{ student: p.student_id }"
            >Collect again</a
          >
        }
        <button uiButton icon="printer" [disabled]="!pay()" (click)="print()">Print</button>
      </ui-page-header>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the receipt" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!pay()) {
      <ui-card><ui-skeleton class="h-96" /></ui-card>
    } @else {
      @let p = pay()!;
      <article
        class="receipt relative mx-auto max-w-xl overflow-hidden rounded-lg border border-border bg-surface p-6 text-sm text-fg print:max-w-none print:rounded-none print:border-0 print:p-0"
      >
        @if (p.status === 'reversed') {
          <p
            class="pointer-events-none absolute inset-0 flex -rotate-12 items-center justify-center text-6xl font-black tracking-widest text-danger/15 uppercase select-none"
            aria-hidden="true"
          >
            Reversed
          </p>
        }
        <header class="border-b border-border pb-3 text-center">
          <p class="text-lg font-bold">{{ school() }}</p>
          @if (branch()) {
            <p class="text-fg-muted">{{ branch() }}</p>
          }
          <p class="mt-2 text-xs font-semibold tracking-widest text-fg-muted uppercase">
            Fee receipt
          </p>
        </header>

        <dl class="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt class="text-fg-muted">Receipt no.</dt>
          <dd class="font-semibold">{{ p.receipt_no }}</dd>
          <dt class="text-fg-muted">Date</dt>
          <dd>{{ p.paid_at | date: 'dd MMM y, h:mm a' }}</dd>
          <dt class="text-fg-muted">Student</dt>
          <dd class="font-medium">{{ p.student_name }} · {{ p.admission_no }}</dd>
          @if (p.payer_name) {
            <dt class="text-fg-muted">Received from</dt>
            <dd>{{ p.payer_name }}</dd>
          }
          <dt class="text-fg-muted">Mode</dt>
          <dd>
            {{ mode(p.mode) }}
            @if (p.reference) {
              · {{ p.reference }}
            }
          </dd>
        </dl>

        <table class="mt-4 w-full border-collapse">
          <thead>
            <tr class="border-y border-border text-left text-xs text-fg-muted">
              <th scope="col" class="py-1.5 font-medium">For</th>
              <th scope="col" class="py-1.5 font-medium">Invoice</th>
              <th scope="col" class="py-1.5 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            @for (a of p.allocations; track a.invoice_id) {
              <tr>
                <td class="py-1">{{ text(a.period_label) }}</td>
                <td class="py-1 text-fg-muted">{{ a.invoice_number }}</td>
                <td class="py-1 text-right tabular-nums">{{ a.amount_minor | money }}</td>
              </tr>
            }
            @if (p.credit_minor) {
              <tr>
                <td class="py-1" colspan="2">Advance (adjusted against the next invoices)</td>
                <td class="py-1 text-right tabular-nums">{{ p.credit_minor | money }}</td>
              </tr>
            }
          </tbody>
          <tfoot>
            <tr class="border-t-2 border-fg">
              <th scope="row" colspan="2" class="py-1.5 text-left font-bold">Total received</th>
              <td class="py-1.5 text-right font-bold tabular-nums">{{ p.amount_minor | money }}</td>
            </tr>
          </tfoot>
        </table>

        @if (p.notes) {
          <p class="mt-3 text-fg-muted">Note: {{ p.notes }}</p>
        }
        @if (p.status === 'reversed') {
          <p class="mt-3 font-medium text-danger">
            Reversed on {{ p.reversed_at | date: 'dd MMM y'
            }}{{ p.reversed_reason ? ': ' + p.reversed_reason : '' }}
          </p>
        }

        <div class="mt-12 grid grid-cols-2 gap-6 text-center text-xs text-fg-muted">
          <p class="border-t border-fg-subtle pt-1">Received by</p>
          <p class="border-t border-fg-subtle pt-1">Stamp</p>
        </div>
        <p class="mt-4 text-center text-[10px] text-fg-subtle">
          Computer-generated receipt. Keep it for your records.
        </p>
      </article>
    }
  `,
  styles: `
    @media print {
      @page {
        size: A5 portrait;
        margin: 10mm;
      }
      .receipt {
        print-color-adjust: exact;
      }
    }
  `,
})
export class ReceiptPage {
  /** Route param. */
  readonly id = input.required<string>();
  private readonly api = inject(PaymentsApi);
  private readonly ctx = inject(TenantContext);
  protected readonly pay = signal<Payment | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly school = computed(() => this.ctx.tenant()?.name ?? 'School');
  protected readonly branch = computed(() => this.ctx.branch()?.name ?? '');
  protected readonly text = periodText;
  protected readonly mode = modeLabel;

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    try {
      this.pay.set(await firstValueFrom(this.api.payment(this.id())));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected print(): void {
    window.print();
  }
}
