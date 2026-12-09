import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { formatDate } from '../../../shared/ui/date-picker/date-utils';
import {
  DrawerService,
  type TableColumn,
  UiBadge,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiEmptyState,
  UiPageHeader,
  UiSelect,
  UiStatCard,
} from '../../../shared/ui';
import { ClaimDrawer, type ClaimDrawerData } from '../components/claim.drawer';
import { PayrollApi } from '../data-access/payroll.api';
import {
  CLAIM_CATEGORY_LABEL,
  CLAIM_STATE,
  type Claim,
  type ClaimState,
} from '../data-access/payroll.models';

/** `/payroll/claims` — staff expense claims to decide and pay (P7, API D111). */
@Component({
  selector: 'app-claims-page',
  imports: [
    FormsModule,
    MoneyPipe,
    UiBadge,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiPageHeader,
    UiSelect,
    UiStatCard,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Expense claims"
      description="Staff claim back what they spent for the school. Approved claims are paid with salary or by Accounts."
      [breadcrumbs]="[{ label: 'Payroll', link: '/payroll' }, { label: 'Claims' }]"
    />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load claims" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <div class="mb-4 grid gap-4 sm:grid-cols-3">
        <ui-stat-card
          label="Waiting for approval"
          icon="clock"
          [value]="claims() ? summary().waiting : '—'"
        />
        <ui-stat-card
          label="Approved, not yet paid"
          icon="wallet"
          [value]="claims() ? (summary().owed | money) : '—'"
        />
        <ui-stat-card
          label="Paid this month"
          icon="receipt"
          [value]="claims() ? (summary().paid | money) : '—'"
        />
      </div>
      <div class="mb-4 flex items-center gap-2">
        <select
          uiSelect
          aria-label="State"
          class="max-w-56"
          [ngModel]="filter()"
          (ngModelChange)="filter.set($event)"
        >
          <option value="">All claims</option>
          @for (s of states; track s) {
            <option [value]="s">{{ state[s].label }}</option>
          }
        </select>
      </div>
      <ui-card flush>
        <ui-data-table
          [columns]="columns"
          [rows]="shown()"
          [loading]="!claims()"
          clickable
          (rowClick)="open($event.id)"
        >
          <ng-template uiCell="employee_name" let-row>
            <span class="block font-medium text-fg">{{ row.employee_name }}</span>
            <span class="text-xs text-fg-muted">{{ row.employee_code }}</span>
          </ng-template>
          <ng-template uiCell="title" let-row>
            <span class="block text-fg">{{ row.title }}</span>
            <span class="text-xs text-fg-muted"
              >{{ category[row.category] }} · {{ date(row.expense_date)
              }}{{
                row.receipt_count
                  ? ' · ' + row.receipt_count + (row.receipt_count === 1 ? ' receipt' : ' receipts')
                  : ' · no receipt'
              }}</span
            >
          </ng-template>
          <ng-template uiCell="amount_minor" let-row>
            <span class="tabular-nums">{{ row.approved_minor ?? row.amount_minor | money }}</span>
            @if (row.approved_minor !== null && row.approved_minor !== row.amount_minor) {
              <span class="block text-xs text-fg-muted tabular-nums"
                >of {{ row.amount_minor | money }}</span
              >
            }
          </ng-template>
          <ng-template uiCell="state" let-row>
            <ui-badge [tone]="state[row.state].tone">{{ state[row.state].label }}</ui-badge>
          </ng-template>
          <ui-empty-state
            empty
            icon="receipt"
            [title]="filter() ? 'No claims match' : 'No claims yet'"
            description="Staff submit claims from My claims; they show up here to approve."
          />
        </ui-data-table>
      </ui-card>
    }
  `,
})
export class ClaimsPage {
  private readonly api = inject(PayrollApi);
  private readonly drawer = inject(DrawerService);
  private readonly route = inject(ActivatedRoute);
  protected readonly state: Record<string, (typeof CLAIM_STATE)[ClaimState]> = CLAIM_STATE;
  protected readonly category: Record<string, string> = CLAIM_CATEGORY_LABEL;
  protected readonly states = Object.keys(CLAIM_STATE) as ClaimState[];
  protected readonly claims = signal<Claim[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly filter = signal<'' | ClaimState>('submitted');
  protected readonly shown = computed(() =>
    (this.claims() ?? []).filter((c) => !this.filter() || c.state === this.filter()),
  );
  protected readonly summary = computed(() => {
    const all = this.claims() ?? [];
    const month = new Date().toISOString().slice(0, 7);
    const amt = (c: Claim) => c.approved_minor ?? c.amount_minor;
    return {
      waiting: all.filter((c) => c.state === 'submitted').length,
      owed: all
        .filter((c) => c.state === 'approved' || c.state === 'in_payroll')
        .reduce((a, c) => a + amt(c), 0),
      paid: all
        .filter((c) => c.state === 'paid' && (c.paid_on ?? '').startsWith(month))
        .reduce((a, c) => a + amt(c), 0),
    };
  });

  protected readonly columns: TableColumn<Claim>[] = [
    { key: 'employee_name', header: 'Employee' },
    { key: 'title', header: 'Expense' },
    { key: 'amount_minor', header: 'Amount', align: 'right' },
    { key: 'state', header: 'Status' },
  ];

  constructor() {
    void this.load();
    const open = this.route.snapshot.queryParamMap.get('open');
    if (open) this.open(open);
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.claims.set(null);
    try {
      this.claims.set(await firstValueFrom(this.api.claims()));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected date(iso: string): string {
    return formatDate(iso);
  }

  protected open(id: string): void {
    this.drawer
      .open<boolean, ClaimDrawerData, ClaimDrawer>(ClaimDrawer, {
        load: () => this.api.claim(id),
        receipt: (fileId) => this.api.receiptLink(id, fileId),
        decide: (input) => this.api.decideClaim(id, input),
        pay: (input) => this.api.payClaim(id, input),
      })
      .closed.subscribe((changed) => {
        if (changed) void this.load();
      });
  }
}
