import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiButton, UiCard, UiEmptyState, UiPageHeader, UiSkeleton } from '../../../shared/ui';
import { InvoicesApi } from '../data-access/invoices.api';
import { type Invoice, periodText } from '../data-access/invoices.models';

/** /fees/invoices/:id/challan — a printable fee challan: bank, school and student copies on one landscape page. */
@Component({
  selector: 'app-challan-page',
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
        [title]="'Challan ' + (inv()?.number ?? '')"
        description="Prints three copies on one landscape A4 sheet: bank, school and student."
        [breadcrumbs]="[
          { label: 'Fees', link: '/fees' },
          { label: 'Invoices', link: '/fees/invoices' },
          { label: 'Challan' },
        ]"
      >
        <a uiButton variant="ghost" icon="arrow-left" routerLink="/fees/invoices">Invoices</a>
        <button uiButton icon="download" [disabled]="!inv()" (click)="print()">Print</button>
      </ui-page-header>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the invoice" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!inv()) {
      <ui-card><ui-skeleton class="h-96" /></ui-card>
    } @else {
      @let i = inv()!;
      <div
        class="challan overflow-x-auto rounded-lg border border-border bg-surface p-4 print:overflow-visible print:border-0 print:p-0"
      >
        <div class="grid min-w-[60rem] grid-cols-3 gap-4 print:min-w-0">
          @for (copy of copies; track copy) {
            <article
              class="flex flex-col border border-dashed border-fg-subtle p-3 text-[11px] leading-snug text-fg"
            >
              <header class="border-b border-border pb-2 text-center">
                <p class="text-[10px] font-semibold tracking-wide text-fg-muted uppercase">
                  {{ copy }}
                </p>
                <p class="text-sm font-bold">{{ school() }}</p>
                @if (branch()) {
                  <p class="text-fg-muted">{{ branch() }}</p>
                }
              </header>
              <dl class="mt-2 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5">
                <dt class="text-fg-muted">Challan no.</dt>
                <dd class="font-semibold">{{ i.number }}</dd>
                <dt class="text-fg-muted">Student</dt>
                <dd class="font-medium">{{ i.student_name }}</dd>
                <dt class="text-fg-muted">Admission no.</dt>
                <dd>{{ i.admission_no }}</dd>
                <dt class="text-fg-muted">Fee for</dt>
                <dd>{{ period() }}</dd>
                <dt class="text-fg-muted">Issue date</dt>
                <dd>{{ i.issue_date | date: 'dd MMM y' }}</dd>
                <dt class="text-fg-muted">Due date</dt>
                <dd class="font-semibold">{{ i.due_date | date: 'dd MMM y' }}</dd>
              </dl>
              <table class="mt-2 w-full border-collapse">
                <thead>
                  <tr class="border-y border-border text-left text-fg-muted">
                    <th scope="col" class="py-1 font-medium">Particulars</th>
                    <th scope="col" class="py-1 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  @for (l of i.lines; track $index) {
                    <tr>
                      <td class="py-0.5 pr-2">{{ l.description }}</td>
                      <td class="py-0.5 text-right tabular-nums">{{ l.gross_minor | money }}</td>
                    </tr>
                  }
                  @if (i.discount_minor) {
                    <tr>
                      <td class="py-0.5 pr-2">Less: discounts</td>
                      <td class="py-0.5 text-right tabular-nums">
                        − {{ i.discount_minor | money }}
                      </td>
                    </tr>
                  }
                  @if (i.fine_minor) {
                    <tr>
                      <td class="py-0.5 pr-2">Fine</td>
                      <td class="py-0.5 text-right tabular-nums">{{ i.fine_minor | money }}</td>
                    </tr>
                  }
                  @if (i.paid_minor) {
                    <tr>
                      <td class="py-0.5 pr-2">Less: already paid</td>
                      <td class="py-0.5 text-right tabular-nums">− {{ i.paid_minor | money }}</td>
                    </tr>
                  }
                </tbody>
                <tfoot>
                  <tr class="border-t-2 border-fg">
                    <th scope="row" class="py-1 text-left font-bold">Payable by due date</th>
                    <td class="py-1 text-right font-bold tabular-nums">
                      {{ i.balance_minor | money }}
                    </td>
                  </tr>
                </tfoot>
              </table>
              <p class="mt-2 text-[10px] text-fg-muted">
                A late fee applies after the due date as per school policy. Keep this copy as proof
                of payment.
              </p>
              <div
                class="mt-auto grid grid-cols-2 gap-3 pt-8 text-center text-[10px] text-fg-muted"
              >
                <p class="border-t border-fg-subtle pt-1">Depositor</p>
                <p class="border-t border-fg-subtle pt-1">
                  {{ copy === 'Bank copy' ? 'Bank officer & stamp' : 'Cashier & stamp' }}
                </p>
              </div>
            </article>
          }
        </div>
      </div>
    }
  `,
  styles: `
    @media print {
      @page {
        size: A4 landscape;
        margin: 8mm;
      }
      .challan {
        print-color-adjust: exact;
      }
    }
  `,
})
export class ChallanPage {
  /** Route param. */
  readonly id = input.required<string>();
  private readonly api = inject(InvoicesApi);
  private readonly ctx = inject(TenantContext);
  protected readonly copies = ['Bank copy', 'School copy', 'Student copy'];
  protected readonly inv = signal<Invoice | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly school = computed(() => this.ctx.tenant()?.name ?? 'School');
  protected readonly branch = computed(() => this.ctx.branch()?.name ?? '');
  protected readonly period = computed(() =>
    this.inv() ? periodText(this.inv()!.period_label) : '',
  );

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    try {
      this.inv.set(await firstValueFrom(this.api.get(this.id())));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected print(): void {
    window.print();
  }
}
