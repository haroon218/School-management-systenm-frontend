import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import {
  DrawerService,
  type TableColumn,
  ToastService,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiEmptyState,
  UiFormField,
  UiPageHeader,
  UiSelect,
} from '../../../shared/ui';
import { BalanceDrawer, type BalanceData } from '../components/balance.drawer';
import { EmployeePicker } from '../components/employee-picker';
import { LeaveNav, MANAGE } from '../components/leave-nav';
import { LeaveApi } from '../data-access/leave.api';
import { daysLabel, type LeaveBalance } from '../data-access/leave.models';

/** `/leave/balances` — one staff member's balances for a year; HR can adjust them. */
@Component({
  selector: 'app-leave-balances-page',
  imports: [
    EmployeePicker,
    FormsModule,
    HasPermissionDirective,
    LeaveNav,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiFormField,
    UiPageHeader,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Leave balances"
      description="Allocated, carried forward, used and pending days per staff member."
      [breadcrumbs]="[{ label: 'Leave', link: '/leave' }, { label: 'Balances' }]"
    />
    <app-leave-nav />

    <div class="mb-4 flex flex-wrap items-end gap-3">
      <ui-form-field label="Staff member" for="bal-emp" class="w-64">
        <app-employee-picker id="bal-emp" [value]="employee()" (valueChange)="pick($event)" />
      </ui-form-field>
      <ui-form-field label="Year" for="bal-year" class="w-28">
        <select uiSelect id="bal-year" [ngModel]="year()" (ngModelChange)="setYear(+$event)">
          @for (y of years; track y) {
            <option [value]="y">{{ y }}</option>
          }
        </select>
      </ui-form-field>
    </div>

    @if (!employee()) {
      <ui-card>
        <ui-empty-state
          icon="users"
          title="Choose a staff member"
          description="Search for someone to see their leave balances."
        />
      </ui-card>
    } @else if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load balances" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <ui-data-table
          [columns]="columns"
          [rows]="rows() ?? []"
          [loading]="!rows()"
          trackBy="leave_type_id"
        >
          <ng-template uiCell="allocated" let-row>{{ row.allocated }}</ng-template>
          <ng-template uiCell="remaining" let-row>
            <span class="font-medium text-fg">{{
              row.remaining === null ? 'No limit' : daysLabel(row.remaining)
            }}</span>
          </ng-template>
          <ng-template uiCell="leave_type_id" let-row>
            @if (row.is_paid) {
              <button
                *hasPermission="manage"
                uiButton
                variant="ghost"
                size="sm"
                icon="pencil"
                [attr.aria-label]="'Adjust ' + row.name"
                (click)="adjust(row)"
              >
                Adjust
              </button>
            }
          </ng-template>
          <ui-empty-state
            empty
            icon="calendar"
            title="No leave types"
            description="Add leave types first."
          />
        </ui-data-table>
      </ui-card>
    }
  `,
})
export class LeaveBalancesPage {
  private readonly api = inject(LeaveApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);

  protected readonly manage = MANAGE;
  protected readonly daysLabel = daysLabel;
  private readonly thisYear = +todayIso().slice(0, 4);
  protected readonly years = [this.thisYear + 1, this.thisYear, this.thisYear - 1];
  protected readonly year = signal(this.thisYear);
  protected readonly employee = signal<string | null>(null);
  private employeeName = '';
  protected readonly rows = signal<LeaveBalance[] | null>(null);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  protected readonly columns: TableColumn<LeaveBalance>[] = [
    { key: 'name', header: 'Leave type' },
    { key: 'allocated', header: 'Allocated', align: 'right' },
    { key: 'carried', header: 'Carried', align: 'right', class: 'hidden sm:table-cell' },
    { key: 'used', header: 'Used', align: 'right' },
    { key: 'pending', header: 'Pending', align: 'right', class: 'hidden sm:table-cell' },
    { key: 'remaining', header: 'Left', align: 'right' },
    { key: 'leave_type_id', header: '', align: 'right' },
  ];

  protected pick(id: string | null): void {
    this.employee.set(id);
    if (id) {
      this.api.employees('').subscribe({
        next: (list) => (this.employeeName = list.find((e) => e.id === id)?.full_name ?? ''),
        error: () => undefined,
      });
      void this.load();
    }
  }

  protected setYear(y: number): void {
    this.year.set(y);
    if (this.employee()) void this.load();
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.rows.set(null);
    try {
      const b = await firstValueFrom(this.api.balances(this.employee()!, this.year()));
      if (mine === this.seq) this.rows.set(b);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected adjust(b: LeaveBalance): void {
    const emp = this.employee()!;
    const year = this.year();
    this.drawer
      .open<boolean, BalanceData, BalanceDrawer>(BalanceDrawer, {
        employee: this.employeeName || 'Staff member',
        year,
        balance: b,
        save: async (allocated, carried) => {
          const next = await firstValueFrom(
            this.api.setBalance(emp, b.leave_type_id, year, allocated, carried),
          );
          this.rows.update((r) =>
            (r ?? []).map((x) => (x.leave_type_id === next.leave_type_id ? next : x)),
          );
        },
      })
      .closed.subscribe((ok) => ok && this.toast.success('Balance updated', b.name));
  }
}
