import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { toProblem } from '../../../core/http/api.models';
import {
  APPROVAL_STATUS,
  ApprovalsApi,
  REQUEST_TYPES,
  TYPE_ORDER,
  stepText,
  type ApprovalRequest,
  type ApprovalStatus,
  type RequestFilter,
} from '../../../shared/approvals';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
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
  UiSelect,
} from '../../../shared/ui';
import { DecideDrawer, type DecideData } from '../components/decide.drawer';
import { MANAGE } from '../approvals.perms';

/** `/approvals/requests` — every request (workflow managers) or the caller's own, with their steps. */
@Component({
  selector: 'app-approval-requests-page',
  imports: [
    DatePipe,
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
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Approval requests"
      [description]="
        manager
          ? 'Everything that went through an approval workflow in your branches (latest 300).'
          : 'What you sent through an approval workflow.'
      "
      [breadcrumbs]="[{ label: 'Approvals', link: '/approvals' }, { label: 'Requests' }]"
    />

    <div class="mb-4 flex flex-wrap items-center gap-2" role="search" aria-label="Filter requests">
      <div class="w-40 shrink-0">
        <select
          uiSelect
          aria-label="Status"
          [ngModel]="filter().status ?? ''"
          (ngModelChange)="set({ status: $event })"
        >
          <option value="">Any status</option>
          @for (s of statuses; track s[0]) {
            <option [value]="s[0]">{{ s[1].label }}</option>
          }
        </select>
      </div>
      <div class="w-48 shrink-0">
        <select
          uiSelect
          aria-label="Type"
          [ngModel]="filter().type ?? ''"
          (ngModelChange)="set({ type: $event })"
        >
          <option value="">Every kind</option>
          @for (t of types; track t) {
            <option [value]="t">{{ typeLabel[t] }}</option>
          }
        </select>
      </div>
      @if (manager) {
        <label class="flex items-center gap-2 text-sm text-fg-muted">
          <input
            type="checkbox"
            class="size-4 accent-primary-600"
            [ngModel]="!!filter().mine"
            (ngModelChange)="set({ mine: $event })"
          />
          Only mine
        </label>
      }
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load requests" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <ui-data-table
          [columns]="columns"
          [rows]="items() ?? []"
          [loading]="!items()"
          clickable
          (rowClick)="open($event)"
        >
          <ng-template uiCell="title" let-row>
            <span class="block max-w-80 truncate text-fg">{{ row.title }}</span>
            <span class="block text-xs text-fg-muted"
              >{{ row.type_label }} · {{ row.workflow_name }}</span
            >
          </ng-template>
          <ng-template uiCell="requester_name" let-row>
            {{ row.requester_name || '—' }}
          </ng-template>
          <ng-template uiCell="amount_minor" let-row>
            <span class="tabular-nums">
              @if (row.amount_minor !== null) {
                {{ row.amount_minor | money }}
              } @else if (row.days !== null) {
                {{ row.days }} day{{ row.days === 1 ? '' : 's' }}
              } @else {
                —
              }
            </span>
          </ng-template>
          <ng-template uiCell="status" let-row>
            <ui-badge [tone]="status[req(row).status].tone" dot>{{
              status[req(row).status].label
            }}</ui-badge>
            <span class="mt-1 block text-xs text-fg-muted">
              @if (row.status === 'pending') {
                {{ stepText(row) }}
              } @else if (row.decided_at) {
                {{ row.decided_at | date: 'MMM d, y' }}
              }
            </span>
          </ng-template>
          <ui-empty-state
            empty
            icon="inbox"
            title="No requests"
            description="Items sent through an approval workflow appear here."
          />
        </ui-data-table>
      </ui-card>
    }
  `,
})
export class ApprovalRequestsPage {
  private readonly api = inject(ApprovalsApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  protected readonly manager = inject(AuthService).canAny(MANAGE);

  protected readonly status = APPROVAL_STATUS;
  protected readonly statuses = Object.entries(APPROVAL_STATUS) as [
    ApprovalStatus,
    (typeof APPROVAL_STATUS)[ApprovalStatus],
  ][];
  protected readonly types = TYPE_ORDER;
  protected readonly typeLabel = REQUEST_TYPES;
  protected readonly stepText = stepText;
  protected readonly filter = signal<RequestFilter>({});
  protected readonly items = signal<ApprovalRequest[] | null>(null);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  protected readonly columns: TableColumn<ApprovalRequest>[] = [
    { key: 'title', header: 'Request' },
    { key: 'requester_name', header: 'Requested by', class: 'hidden md:table-cell' },
    { key: 'amount_minor', header: 'Amount', align: 'right', class: 'hidden sm:table-cell' },
    { key: 'status', header: 'Status' },
  ];

  constructor() {
    void this.load();
  }

  protected req(r: unknown): ApprovalRequest {
    return r as ApprovalRequest;
  }

  protected set(p: Partial<RequestFilter>): void {
    this.filter.update((f) => ({ ...f, ...p }));
    void this.load();
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.items.set(null);
    try {
      const rows = await firstValueFrom(this.api.requests(this.filter()));
      if (mine === this.seq) this.items.set(rows);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected open(r: ApprovalRequest): void {
    // The full request carries every step's approvers.
    this.api.request(r.id).subscribe({
      next: (full) =>
        this.drawer.open<boolean, DecideData, DecideDrawer>(
          DecideDrawer,
          { request: full, approve: null },
          '32rem',
        ),
      error: (e) => this.toast.error("Couldn't open the request", toProblem(e).detail),
    });
  }
}
