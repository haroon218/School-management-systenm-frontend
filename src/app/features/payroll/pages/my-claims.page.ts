import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { formatDate } from '../../../shared/ui/date-picker/date-utils';
import {
  DrawerService,
  type TableColumn,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiEmptyState,
  UiPageHeader,
  UiStatCard,
} from '../../../shared/ui';
import { ClaimDrawer, type ClaimDrawerData } from '../components/claim.drawer';
import { NewClaimDrawer, type NewClaimData } from '../components/new-claim.drawer';
import { PayrollApi } from '../data-access/payroll.api';
import {
  CLAIM_CATEGORY_LABEL,
  CLAIM_STATE,
  type Claim,
  type ClaimState,
} from '../data-access/payroll.models';

/** `/payroll/my-claims` — claim back what you spent for the school and follow each claim. */
@Component({
  selector: 'app-my-claims-page',
  imports: [
    MoneyPipe,
    UiBadge,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiPageHeader,
    UiStatCard,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="My expense claims"
      description="Claim back what you paid for the school. Add photos or scans of the receipts."
      [breadcrumbs]="[{ label: 'Payroll', link: '/payroll' }, { label: 'My claims' }]"
    >
      <button uiButton icon="plus" (click)="create()">New claim</button>
    </ui-page-header>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load your claims" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <div class="mb-4 grid gap-4 sm:grid-cols-2">
        <ui-stat-card
          label="Waiting for approval"
          icon="clock"
          [value]="claims() ? (summary().waiting | money) : '—'"
        />
        <ui-stat-card
          label="Approved, to be paid"
          icon="wallet"
          [value]="claims() ? (summary().owed | money) : '—'"
        />
      </div>
      <ui-card flush>
        <ui-data-table
          [columns]="columns"
          [rows]="claims() ?? []"
          [loading]="!claims()"
          clickable
          (rowClick)="open($event.id)"
        >
          <ng-template uiCell="title" let-row>
            <span class="block font-medium text-fg">{{ row.title }}</span>
            <span class="text-xs text-fg-muted"
              >{{ category[row.category] }} · {{ date(row.expense_date) }}</span
            >
          </ng-template>
          <ng-template uiCell="amount_minor" let-row>
            <span class="tabular-nums">{{ row.approved_minor ?? row.amount_minor | money }}</span>
          </ng-template>
          <ng-template uiCell="state" let-row>
            <ui-badge [tone]="state[row.state].tone">{{ state[row.state].label }}</ui-badge>
          </ng-template>
          <ui-empty-state
            empty
            icon="receipt"
            title="No claims yet"
            description="Paid for something for the school? Claim it back here."
          >
            <button uiButton variant="outline" (click)="create()">New claim</button>
          </ui-empty-state>
        </ui-data-table>
      </ui-card>
    }
  `,
})
export class MyClaimsPage {
  private readonly api = inject(PayrollApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  protected readonly state: Record<string, (typeof CLAIM_STATE)[ClaimState]> = CLAIM_STATE;
  protected readonly category: Record<string, string> = CLAIM_CATEGORY_LABEL;
  protected readonly claims = signal<Claim[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly summary = computed(() => {
    const all = this.claims() ?? [];
    const amt = (c: Claim) => c.approved_minor ?? c.amount_minor;
    return {
      waiting: all.filter((c) => c.state === 'submitted').reduce((a, c) => a + amt(c), 0),
      owed: all
        .filter((c) => c.state === 'approved' || c.state === 'in_payroll')
        .reduce((a, c) => a + amt(c), 0),
    };
  });

  protected readonly columns: TableColumn<Claim>[] = [
    { key: 'title', header: 'Expense' },
    { key: 'amount_minor', header: 'Amount', align: 'right' },
    { key: 'state', header: 'Status' },
  ];

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.claims.set(null);
    try {
      this.claims.set(await firstValueFrom(this.api.myClaims()));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected date(iso: string): string {
    return formatDate(iso);
  }

  protected create(): void {
    this.drawer
      .open<boolean, NewClaimData, NewClaimDrawer>(NewClaimDrawer, {
        upload: (f) => firstValueFrom(this.api.uploadReceipt(f)),
        submit: (input) => firstValueFrom(this.api.submitClaim(input)),
      })
      .closed.subscribe((ok) => {
        if (!ok) return;
        this.toast.success('Claim submitted', 'You’ll be notified when it’s decided.');
        void this.load();
      });
  }

  protected open(id: string): void {
    this.drawer
      .open<boolean, ClaimDrawerData, ClaimDrawer>(ClaimDrawer, {
        load: () => this.api.myClaim(id),
        receipt: (fileId) => this.api.receiptLink(id, fileId, true),
        withdraw: () => this.api.withdrawClaim(id),
      })
      .closed.subscribe((changed) => {
        if (changed) void this.load();
      });
  }
}
