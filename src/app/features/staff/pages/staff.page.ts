import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TenantContext } from '../../../core/auth/tenant-context';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  DrawerService,
  ToastService,
  UiAvatar,
  UiBadge,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiEmptyState,
  UiFilterBar,
  UiPageHeader,
  UiPagination,
  UiSelect,
  UiSkeleton,
  type TableColumn,
} from '../../../shared/ui';
import { EmployeeDrawer, type EmployeeDrawerData } from '../components/employee.drawer';
import { StaffListStore } from '../data-access/staff-list.store';
import {
  EMPLOYEE_STATUS,
  type Employee,
  type EmployeeStatus,
  type EmployeeSummary,
  TYPE_LABEL,
} from '../data-access/staff.models';

const VIEW_KEY = 'staff.view';

/** /staff — the staff directory for the switcher branch, as a table or cards. */
@Component({
  selector: 'app-staff-page',
  imports: [
    DatePipe,
    HasPermissionDirective,
    NgTemplateOutlet,
    UiAvatar,
    UiBadge,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiFilterBar,
    UiPageHeader,
    UiPagination,
    UiSelect,
    UiSkeleton,
  ],
  providers: [StaffListStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Staff"
      [description]="ctx.branch()?.name ?? ''"
      [breadcrumbs]="[{ label: 'People' }, { label: 'Staff' }]"
    >
      <button uiButton icon="user-plus" (click)="add()" *hasPermission="'hr.employee.manage'">
        Add staff
      </button>
    </ui-page-header>

    <ui-filter-bar
      class="mb-3"
      placeholder="Name, code, phone or email"
      [search]="store.filters().q"
      (searchChange)="store.setFilters({ q: $event })"
      [activeCount]="activeCount()"
      (clear)="store.reset()"
    >
      <select
        uiSelect
        class="sm:w-44!"
        aria-label="Department"
        (change)="store.setFilters({ department_id: $any($event.target).value })"
      >
        <option value="" [selected]="!store.filters().department_id">All departments</option>
        @for (d of store.departments(); track d.id) {
          <option [value]="d.id" [selected]="d.id === store.filters().department_id">
            {{ d.name }}
          </option>
        }
      </select>
      <select
        uiSelect
        class="sm:w-44!"
        aria-label="Designation"
        (change)="store.setFilters({ designation_id: $any($event.target).value })"
      >
        <option value="" [selected]="!store.filters().designation_id">All designations</option>
        @for (d of store.designations(); track d.id) {
          <option [value]="d.id" [selected]="d.id === store.filters().designation_id">
            {{ d.name }}
          </option>
        }
      </select>
      <select
        uiSelect
        class="sm:w-36!"
        aria-label="Role type"
        (change)="store.setFilters({ is_teaching: $any($event.target).value })"
      >
        <option value="" [selected]="!store.filters().is_teaching">Everyone</option>
        <option value="true" [selected]="store.filters().is_teaching === 'true'">Teaching</option>
        <option value="false" [selected]="store.filters().is_teaching === 'false'">
          Non-teaching
        </option>
      </select>
      <select
        uiSelect
        class="sm:w-36!"
        aria-label="Status"
        (change)="store.setFilters({ status: $any($event.target).value })"
      >
        <option value="" [selected]="!store.filters().status">Any status</option>
        @for (s of statuses; track s) {
          <option [value]="s" [selected]="s === store.filters().status">
            {{ statusInfo[s].label }}
          </option>
        }
      </select>
    </ui-filter-bar>

    <div class="mb-3 flex justify-end">
      <div class="inline-flex rounded-md border border-border p-0.5" role="group" aria-label="View">
        <button
          uiButton
          size="sm"
          icon="menu"
          [variant]="view() === 'table' ? 'secondary' : 'ghost'"
          [attr.aria-pressed]="view() === 'table'"
          (click)="setView('table')"
        >
          Table
        </button>
        <button
          uiButton
          size="sm"
          icon="dashboard"
          [variant]="view() === 'cards' ? 'secondary' : 'ghost'"
          [attr.aria-pressed]="view() === 'cards'"
          (click)="setView('cards')"
        >
          Cards
        </button>
      </div>
    </div>

    @if (store.error()) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load staff"
          [description]="store.error()!"
        >
          <button uiButton variant="outline" (click)="store.load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (view() === 'cards') {
      @if (store.loading() && !store.items().length) {
        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          @for (i of [1, 2, 3, 4, 5, 6]; track i) {
            <ui-skeleton class="h-36" />
          }
        </div>
      } @else if (!store.items().length) {
        <ui-card>
          <ng-container *ngTemplateOutlet="empty" />
        </ui-card>
      } @else {
        <ul class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" [class.opacity-60]="store.loading()">
          @for (e of store.items(); track e.id) {
            <li>
              <button
                type="button"
                class="flex h-full w-full flex-col gap-3 rounded-xl border border-border bg-surface p-4 text-left shadow-xs transition hover:border-primary-300 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-primary-500"
                (click)="open(e)"
              >
                <div class="flex items-start gap-3">
                  <ui-avatar [name]="e.full_name" [size]="44" />
                  <div class="min-w-0 flex-1">
                    <p class="truncate font-medium text-fg">{{ e.full_name }}</p>
                    <p class="truncate text-sm text-fg-muted">
                      {{ e.designation_name || 'No designation' }}
                    </p>
                    <p class="truncate text-xs text-fg-subtle">
                      {{ e.employee_code }}{{ e.department_name ? ' · ' + e.department_name : '' }}
                    </p>
                  </div>
                  <ui-badge [tone]="statusInfo[e.status].tone" dot>
                    {{ statusInfo[e.status].label }}
                  </ui-badge>
                </div>
                <div class="mt-auto flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-muted">
                  @if (e.phone) {
                    <span>{{ e.phone }}</span>
                  }
                  <span>Since {{ e.joining_date | date: 'MMM y' }}</span>
                  @if (e.is_teaching) {
                    <span class="text-primary-600 dark:text-primary-300">Teaching</span>
                  }
                </div>
              </button>
            </li>
          }
        </ul>
        <ng-container *ngTemplateOutlet="pager" />
      }
    } @else {
      <ui-card flush>
        <ui-data-table
          [columns]="columns"
          [rows]="store.items()"
          [loading]="store.loading()"
          clickable
          (rowClick)="open($event)"
        >
          <ng-template uiCell="full_name" let-row>
            @let e = em(row);
            <div class="flex items-center gap-3">
              <ui-avatar [name]="e.full_name" />
              <div class="min-w-0">
                <p class="truncate font-medium text-fg">{{ e.full_name }}</p>
                <p class="text-xs text-fg-muted">
                  {{ e.employee_code
                  }}<span class="sm:hidden">{{
                    e.designation_name ? ' · ' + e.designation_name : ''
                  }}</span>
                </p>
              </div>
            </div>
          </ng-template>
          <ng-template uiCell="designation_name" let-row>
            @let e = em(row);
            <p class="text-fg">{{ e.designation_name || '—' }}</p>
            <p class="text-xs text-fg-muted">
              {{ e.department_name || 'No department' }} · {{ typeLabel[e.employment_type] }}
            </p>
          </ng-template>
          <ng-template uiCell="phone" let-row>
            @let e = em(row);
            <p class="whitespace-nowrap text-fg">{{ e.phone || '—' }}</p>
            @if (e.email) {
              <p class="truncate text-xs text-fg-muted">{{ e.email }}</p>
            }
          </ng-template>
          <ng-template uiCell="joining_date" let-row>
            <span class="whitespace-nowrap">{{ em(row).joining_date | date: 'MMM d, y' }}</span>
          </ng-template>
          <ng-template uiCell="status" let-row>
            @let e = em(row);
            <ui-badge [tone]="statusInfo[e.status].tone" dot>{{
              statusInfo[e.status].label
            }}</ui-badge>
          </ng-template>
          <div empty>
            <ng-container *ngTemplateOutlet="empty" />
          </div>
        </ui-data-table>
        <ng-container *ngTemplateOutlet="pager" />
      </ui-card>
    }

    <ng-template #empty>
      <ui-empty-state
        icon="users"
        [title]="store.filtered() ? 'No matching staff' : 'No staff yet'"
        [description]="
          store.filtered()
            ? 'Try a different search or clear the filters.'
            : 'Add teachers and support staff to build your directory.'
        "
      >
        @if (!store.filtered()) {
          <button uiButton icon="user-plus" (click)="add()" *hasPermission="'hr.employee.manage'">
            Add staff
          </button>
        }
      </ui-empty-state>
    </ng-template>

    <ng-template #pager>
      @if (store.items().length && (store.hasMore() || store.page() > 1)) {
        <ui-pagination
          [hasPrev]="store.page() > 1"
          [hasNext]="store.hasMore()"
          [summary]="'Page ' + store.page()"
          (prev)="store.prev()"
          (next)="store.next()"
        />
      }
    </ng-template>
  `,
})
export class StaffPage {
  protected readonly store = inject(StaffListStore);
  protected readonly ctx = inject(TenantContext);
  private readonly router = inject(Router);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);

  protected readonly statusInfo = EMPLOYEE_STATUS;
  protected readonly statuses = Object.keys(EMPLOYEE_STATUS) as EmployeeStatus[];
  protected readonly typeLabel = TYPE_LABEL;
  protected readonly view = signal<'table' | 'cards'>(readView());
  protected readonly columns: TableColumn<EmployeeSummary>[] = [
    { key: 'full_name', header: 'Name' },
    { key: 'designation_name', header: 'Role', class: 'hidden sm:table-cell' },
    { key: 'phone', header: 'Contact', class: 'hidden lg:table-cell' },
    { key: 'joining_date', header: 'Joined', class: 'hidden md:table-cell w-32' },
    { key: 'status', header: 'Status', class: 'w-32' },
  ];

  protected activeCount(): number {
    const f = this.store.filters();
    return [
      f.department_id,
      f.designation_id,
      f.is_teaching,
      f.status !== 'active' ? 'x' : '',
    ].filter(Boolean).length;
  }

  protected setView(v: 'table' | 'cards'): void {
    this.view.set(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      // Storage unavailable: the choice lasts for this visit.
    }
  }

  protected em(row: unknown): EmployeeSummary {
    return row as EmployeeSummary;
  }

  protected open(row: unknown): void {
    void this.router.navigate(['/staff', (row as EmployeeSummary).id]);
  }

  protected add(): void {
    this.drawer
      .open<Employee | true, EmployeeDrawerData, EmployeeDrawer>(
        EmployeeDrawer,
        {
          departments: this.store.departments(),
          designations: this.store.designations(),
          save: (input) => this.store.create(input),
        },
        '40rem',
      )
      .closed.subscribe((saved) => {
        if (!saved || saved === true) return;
        this.toast.success(`${saved.full_name} added`, `Employee code ${saved.employee_code}`);
        void this.router.navigate(['/staff', saved.id]);
      });
  }
}

function readView(): 'table' | 'cards' {
  try {
    return localStorage.getItem(VIEW_KEY) === 'cards' ? 'cards' : 'table';
  } catch {
    return 'table';
  }
}
