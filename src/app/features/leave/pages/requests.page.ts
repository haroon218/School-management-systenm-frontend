import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  DialogService,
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
import { ApplyLeaveDrawer, type ApplyLeaveData } from '../components/apply-leave.drawer';
import { DecisionDrawer, type DecisionData } from '../components/decision.drawer';
import { EmployeePicker } from '../components/employee-picker';
import { LeaveNav, MANAGE } from '../components/leave-nav';
import { LeaveApi } from '../data-access/leave.api';
import { leaveDates } from '../data-access/leave-dates';
import {
  daysLabel,
  LEAVE_ERRORS,
  LEAVE_STATUS,
  type LeaveFilter,
  type LeaveRequest,
  type LeaveStatus,
} from '../data-access/leave.models';

/** `/leave/requests` — the approval queue and leave history for the branches you can see. */
@Component({
  selector: 'app-leave-requests-page',
  imports: [
    EmployeePicker,
    FormsModule,
    HasPermissionDirective,
    LeaveNav,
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
      title="Leave requests"
      description="Approve or reject staff leave. Approved leave is marked on staff attendance."
      [breadcrumbs]="[{ label: 'Leave', link: '/leave' }, { label: 'Requests' }]"
    >
      <button *hasPermission="manage" uiButton icon="plus" (click)="addFor()">
        Add leave for staff
      </button>
    </ui-page-header>
    <app-leave-nav />

    <div class="mb-4 flex flex-wrap items-center gap-2" role="search" aria-label="Filter requests">
      <div class="w-36 shrink-0">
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
      <div class="w-56 shrink-0">
        <app-employee-picker
          [value]="filter().employee_id ?? null"
          (valueChange)="set({ employee_id: $event ?? undefined })"
        />
      </div>
      @if (activeCount()) {
        <button uiButton variant="ghost" size="sm" icon="x" (click)="clear()">Clear</button>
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
        <ui-data-table [columns]="columns" [rows]="items() ?? []" [loading]="!items()">
          <ng-template uiCell="employee_name" let-row>
            <span class="block text-fg">{{ row.employee_name }}</span>
            <span class="block text-xs text-fg-muted">{{ row.employee_code }}</span>
          </ng-template>
          <ng-template uiCell="type_name" let-row>
            <span class="text-fg">{{ row.type_name }}</span>
            @if (row.reason) {
              <span class="block max-w-64 truncate text-xs text-fg-muted">{{ row.reason }}</span>
            }
          </ng-template>
          <ng-template uiCell="from_date" let-row>
            <span class="whitespace-nowrap">{{ dates(row) }}</span>
            <span class="block text-xs text-fg-muted">{{ daysLabel(row.days) }}</span>
          </ng-template>
          <ng-template uiCell="status" let-row>
            <ui-badge [tone]="status[req(row).status].tone" dot>{{
              status[req(row).status].label
            }}</ui-badge>
            @if (row.approver_name && row.status !== 'pending') {
              <span class="mt-1 block text-xs text-fg-muted">by {{ row.approver_name }}</span>
            }
          </ng-template>
          <ng-template uiCell="id" let-row>
            <span class="flex justify-end gap-1">
              @if (row.status === 'pending' && !row.mine) {
                <button
                  uiButton
                  size="sm"
                  variant="outline"
                  icon="check"
                  [attr.aria-label]="'Approve ' + row.employee_name"
                  (click)="decide(row, true)"
                >
                  Approve
                </button>
                <button
                  uiButton
                  size="sm"
                  variant="ghost"
                  [attr.aria-label]="'Reject ' + row.employee_name"
                  (click)="decide(row, false)"
                >
                  Reject
                </button>
              } @else if (row.status === 'pending') {
                <span class="text-xs text-fg-subtle">Your own request</span>
              }
              @if (row.status === 'approved') {
                <button
                  *hasPermission="manage"
                  uiButton
                  size="sm"
                  variant="ghost"
                  [loading]="busy() === row.id"
                  (click)="cancel(row)"
                >
                  Cancel
                </button>
              }
            </span>
          </ng-template>
          <ui-empty-state
            empty
            icon="calendar-check"
            [title]="
              filter().status === 'pending' && !filter().employee_id
                ? 'No requests waiting'
                : 'Nothing matches'
            "
            [description]="
              filter().status === 'pending' && !filter().employee_id
                ? 'New leave requests from staff appear here.'
                : 'Try other filters.'
            "
          />
        </ui-data-table>
        @if (cursor()) {
          <div class="border-t border-border px-4 py-3 text-center">
            <button uiButton variant="ghost" size="sm" [loading]="more()" (click)="loadMore()">
              Load more
            </button>
          </div>
        }
      </ui-card>
    }
  `,
})
export class LeaveRequestsPage {
  private readonly api = inject(LeaveApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);

  protected readonly manage = MANAGE;
  protected readonly status = LEAVE_STATUS;
  protected readonly statuses = Object.entries(LEAVE_STATUS) as [
    LeaveStatus,
    (typeof LEAVE_STATUS)[LeaveStatus],
  ][];
  protected readonly daysLabel = daysLabel;
  protected readonly dates = leaveDates;
  protected readonly filter = signal<LeaveFilter>({ status: 'pending' });
  protected readonly items = signal<LeaveRequest[] | null>(null);
  protected readonly cursor = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly more = signal(false);
  protected readonly busy = signal<string | null>(null);
  private seq = 0;

  protected readonly columns: TableColumn<LeaveRequest>[] = [
    { key: 'employee_name', header: 'Staff' },
    { key: 'type_name', header: 'Type', class: 'hidden md:table-cell' },
    { key: 'from_date', header: 'Dates' },
    { key: 'status', header: 'Status' },
    { key: 'id', header: '', align: 'right' },
  ];

  protected readonly activeCount = computed(() => {
    const f = this.filter();
    return [f.status !== 'pending' ? 1 : 0, f.employee_id ? 1 : 0].filter(Boolean).length;
  });

  constructor() {
    void this.load();
  }

  protected req(r: unknown): LeaveRequest {
    return r as LeaveRequest;
  }

  protected set(p: Partial<LeaveFilter>): void {
    this.filter.update((f) => ({ ...f, ...p }));
    void this.load();
  }

  protected clear(): void {
    this.filter.set({ status: 'pending' });
    void this.load();
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.items.set(null);
    try {
      const p = await firstValueFrom(this.api.requests(this.filter()));
      if (mine !== this.seq) return;
      this.items.set(p.items);
      this.cursor.set(p.next_cursor);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async loadMore(): Promise<void> {
    const mine = this.seq;
    this.more.set(true);
    try {
      const p = await firstValueFrom(
        this.api.requests({ ...this.filter(), cursor: this.cursor()! }),
      );
      if (mine !== this.seq) return;
      this.items.update((i) => [...(i ?? []), ...p.items]);
      this.cursor.set(p.next_cursor);
    } catch (e) {
      this.toast.error("Couldn't load more", toProblem(e).detail);
    } finally {
      this.more.set(false);
    }
  }

  private replace(r: LeaveRequest): void {
    const keep = !this.filter().status || this.filter().status === r.status;
    this.items.update((list) =>
      (list ?? []).flatMap((x) => (x.id !== r.id ? [x] : keep ? [r] : [])),
    );
  }

  protected decide(r: LeaveRequest, approve: boolean): void {
    this.drawer
      .open<boolean, DecisionData, DecisionDrawer>(DecisionDrawer, {
        request: r,
        approve,
        decide: async (note) =>
          this.replace(await firstValueFrom(this.api.decide(r.id, approve, note))),
      })
      .closed.subscribe(
        (ok) =>
          ok && this.toast.success(approve ? 'Leave approved' : 'Leave rejected', r.employee_name),
      );
  }

  protected addFor(): void {
    this.api.types().subscribe({
      next: (types) =>
        this.drawer
          .open<boolean, ApplyLeaveData, ApplyLeaveDrawer>(ApplyLeaveDrawer, {
            onBehalf: true,
            types,
            submit: (input) => firstValueFrom(this.api.applyFor(input)),
          })
          .closed.subscribe((ok) => {
            if (!ok) return;
            this.toast.success('Leave added', 'It’s waiting for approval.');
            void this.load();
          }),
      error: (e) => this.toast.error('Couldn’t load leave types', toProblem(e).detail),
    });
  }

  protected async cancel(r: LeaveRequest): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: 'Cancel approved leave?',
      message: `${r.employee_name}, ${leaveDates(r)}. The days go back to their balance and the attendance marks are removed.`,
      confirmText: 'Cancel leave',
      cancelText: 'Keep it',
      tone: 'danger',
    });
    if (!ok) return;
    this.busy.set(r.id);
    try {
      this.replace(await firstValueFrom(this.api.cancel(r.id)));
      this.toast.success('Leave cancelled');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t cancel', LEAVE_ERRORS[p.code] ?? p.detail);
    } finally {
      this.busy.set(null);
    }
  }
}
