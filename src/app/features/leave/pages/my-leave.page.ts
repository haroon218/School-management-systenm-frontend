import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import {
  DialogService,
  DrawerService,
  type TableColumn,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCardHeader,
  UiCellDef,
  UiDataTable,
  UiEmptyState,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
} from '../../../shared/ui';
import { ApplyLeaveDrawer, type ApplyLeaveData } from '../components/apply-leave.drawer';
import { LeaveNav, STAFF } from '../components/leave-nav';
import { LeaveApi } from '../data-access/leave.api';
import { leaveDates } from '../data-access/leave-dates';
import {
  daysLabel,
  LEAVE_ERRORS,
  LEAVE_STATUS,
  type LeaveRequest,
  type LeaveType,
  type MyLeave,
  usedPct,
} from '../data-access/leave.models';

/** `/leave` — my balances for the year, my requests, and apply / cancel. */
@Component({
  selector: 'app-my-leave-page',
  imports: [
    FormsModule,
    LeaveNav,
    UiBadge,
    UiButton,
    UiCard,
    UiCardHeader,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header title="Leave" description="Your leave balances and requests.">
      <div class="w-28">
        <select uiSelect aria-label="Year" [ngModel]="year()" (ngModelChange)="setYear(+$event)">
          @for (y of years; track y) {
            <option [value]="y">{{ y }}</option>
          }
        </select>
      </div>
      <button uiButton icon="plus" [disabled]="!data() || !types()" (click)="apply()">
        Apply for leave
      </button>
    </ui-page-header>
    <app-leave-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          [title]="noRecord() ? 'No staff record linked' : 'Couldn\\'t load your leave'"
          [description]="err"
        >
          @if (!noRecord()) {
            <button uiButton variant="outline" (click)="load()">Try again</button>
          }
        </ui-empty-state>
      </ui-card>
    } @else {
      <section aria-label="Balances" class="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        @if (data(); as d) {
          @for (b of d.balances; track b.leave_type_id) {
            <ui-card>
              <p class="text-sm font-medium text-fg-muted">{{ b.name }}</p>
              @if (b.remaining === null) {
                <p class="mt-1 text-2xl font-semibold text-fg">
                  {{ b.used }} <span class="text-sm font-normal text-fg-muted">days taken</span>
                </p>
                <p class="mt-2 text-xs text-fg-subtle">Unpaid — no limit</p>
              } @else {
                <p class="mt-1 text-2xl font-semibold text-fg">
                  {{ b.remaining }}
                  <span class="text-sm font-normal text-fg-muted"
                    >of {{ b.allocated + b.carried }} left</span
                  >
                </p>
                <div
                  class="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2"
                  role="meter"
                  [attr.aria-label]="b.name + ' used'"
                  aria-valuemin="0"
                  aria-valuemax="100"
                  [attr.aria-valuenow]="pct(b)"
                >
                  <div class="h-full rounded-full bg-primary-600" [style.width.%]="pct(b)"></div>
                </div>
                <p class="mt-2 text-xs text-fg-subtle">
                  {{ b.used }} used{{ b.pending ? ' · ' + b.pending + ' pending' : ''
                  }}{{ b.carried ? ' · ' + b.carried + ' carried' : '' }}
                </p>
              }
            </ui-card>
          }
        } @else {
          @for (i of [1, 2, 3, 4]; track i) {
            <ui-card><ui-skeleton class="h-20 w-full" /></ui-card>
          }
        }
      </section>

      <ui-card flush>
        <ui-card-header title="My requests" [subtitle]="year() + ''" />
        <ui-data-table [columns]="columns" [rows]="data()?.requests ?? []" [loading]="!data()">
          <ng-template uiCell="type_name" let-row>
            <span class="text-fg">{{ row.type_name }}</span>
            @if (row.reason) {
              <span class="block max-w-64 truncate text-xs text-fg-muted">{{ row.reason }}</span>
            }
          </ng-template>
          <ng-template uiCell="from_date" let-row>
            <span class="whitespace-nowrap">{{ dates(row) }}</span>
          </ng-template>
          <ng-template uiCell="days" let-row>{{ daysLabel(row.days) }}</ng-template>
          <ng-template uiCell="status" let-row>
            <ui-badge [tone]="status[req(row).status].tone" dot>{{
              status[req(row).status].label
            }}</ui-badge>
            @if (row.decision_note) {
              <span class="mt-1 block max-w-56 text-xs text-fg-muted"
                >“{{ row.decision_note }}”</span
              >
            }
          </ng-template>
          <ng-template uiCell="id" let-row>
            @if (cancellable(row)) {
              <button
                uiButton
                variant="ghost"
                size="sm"
                [loading]="busy() === row.id"
                (click)="cancel(row)"
              >
                Cancel
              </button>
            }
          </ng-template>
          <ui-empty-state
            empty
            icon="calendar"
            title="No leave requests"
            [description]="'Nothing applied for in ' + year() + '.'"
          >
            <button uiButton variant="outline" icon="plus" (click)="apply()">
              Apply for leave
            </button>
          </ui-empty-state>
        </ui-data-table>
      </ui-card>
    }
  `,
})
export class MyLeavePage {
  private readonly api = inject(LeaveApi);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);

  protected readonly status = LEAVE_STATUS;
  protected readonly daysLabel = daysLabel;
  protected readonly dates = leaveDates;
  protected readonly pct = usedPct;
  private readonly thisYear = +todayIso().slice(0, 4);
  protected readonly years = [this.thisYear + 1, this.thisYear, this.thisYear - 1];
  protected readonly year = signal(this.thisYear);
  protected readonly data = signal<MyLeave | null>(null);
  protected readonly types = signal<LeaveType[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly noRecord = signal(false);
  protected readonly busy = signal<string | null>(null);
  private seq = 0;

  protected readonly columns: TableColumn<LeaveRequest>[] = [
    { key: 'type_name', header: 'Type' },
    { key: 'from_date', header: 'Dates' },
    { key: 'days', header: 'Days', class: 'hidden sm:table-cell' },
    { key: 'status', header: 'Status' },
    { key: 'id', header: '', align: 'right' },
  ];

  private readonly today = todayIso();
  protected readonly cancellable = (r: LeaveRequest) =>
    r.status === 'pending' || (r.status === 'approved' && r.from_date > this.today);

  constructor() {
    void this.load();
    this.api.types().subscribe({ next: (t) => this.types.set(t), error: () => this.types.set([]) });
  }

  protected req(r: unknown): LeaveRequest {
    return r as LeaveRequest;
  }

  protected setYear(y: number): void {
    this.year.set(y);
    void this.load();
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.noRecord.set(false);
    this.data.set(null);
    try {
      const d = await firstValueFrom(this.api.my(this.year()));
      if (mine === this.seq) this.data.set(d);
    } catch (e) {
      if (mine !== this.seq) return;
      const p = toProblem(e);
      // An approver who isn't on staff (e.g. the owner) has no leave of their own: show the queue instead.
      if (p.code === 'no_employee_record' && this.auth.canAny(STAFF)) {
        void this.router.navigate(['/leave/requests'], { replaceUrl: true });
        return;
      }
      this.noRecord.set(p.code === 'no_employee_record');
      this.error.set(LEAVE_ERRORS[p.code] ?? p.detail ?? 'Something went wrong.');
    }
  }

  protected apply(): void {
    this.drawer
      .open<boolean, ApplyLeaveData, ApplyLeaveDrawer>(ApplyLeaveDrawer, {
        onBehalf: false,
        types: this.types() ?? [],
        balances: this.data()?.balances,
        submit: (input) => firstValueFrom(this.api.applyForMe(input)),
      })
      .closed.subscribe((ok) => {
        if (!ok) return;
        this.toast.success('Leave requested', 'Your approver has been asked.');
        void this.load();
      });
  }

  protected async cancel(r: LeaveRequest): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: 'Cancel this leave?',
      message: `${r.type_name}, ${leaveDates(r)}.${r.status === 'approved' ? ' The days go back to your balance.' : ''}`,
      confirmText: 'Cancel leave',
      cancelText: 'Keep it',
      tone: 'danger',
    });
    if (!ok) return;
    this.busy.set(r.id);
    try {
      await firstValueFrom(this.api.cancel(r.id));
      this.toast.success('Leave cancelled');
      await this.load();
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t cancel', LEAVE_ERRORS[p.code] ?? p.detail);
    } finally {
      this.busy.set(null);
    }
  }
}
