import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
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
} from '../../../shared/ui';
import { LeaveNav } from '../components/leave-nav';
import { LeaveTypeDrawer, type LeaveTypeData } from '../components/leave-type.drawer';
import { LeaveApi } from '../data-access/leave.api';
import { daysLabel, type LeaveType } from '../data-access/leave.models';

/** `/leave/types` — the school's leave types and yearly quotas. */
@Component({
  selector: 'app-leave-types-page',
  imports: [
    LeaveNav,
    UiBadge,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiPageHeader,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Leave types"
      description="Yearly quotas and carry-forward. New balances start from these."
      [breadcrumbs]="[{ label: 'Leave', link: '/leave' }, { label: 'Leave types' }]"
    >
      <button uiButton icon="plus" (click)="edit(null)">Add leave type</button>
    </ui-page-header>
    <app-leave-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load leave types" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <ui-data-table [columns]="columns" [rows]="types() ?? []" [loading]="!types()">
          <ng-template uiCell="name" let-row>
            <span class="text-fg">{{ row.name }}</span>
            <span class="ml-2 text-xs text-fg-muted">{{ row.code }}</span>
          </ng-template>
          <ng-template uiCell="yearly_quota" let-row>
            {{ row.is_paid ? daysLabel(row.yearly_quota) : 'No limit' }}
          </ng-template>
          <ng-template uiCell="carry_forward_max" let-row>
            {{
              row.is_paid && row.carry_forward_max
                ? 'Up to ' + daysLabel(row.carry_forward_max)
                : '—'
            }}
          </ng-template>
          <ng-template uiCell="is_active" let-row>
            <span class="flex flex-wrap gap-1">
              <ui-badge [tone]="row.is_paid ? 'primary' : 'neutral'">{{
                row.is_paid ? 'Paid' : 'Unpaid'
              }}</ui-badge>
              @if (!row.is_active) {
                <ui-badge tone="warning">Inactive</ui-badge>
              }
            </span>
          </ng-template>
          <ng-template uiCell="id" let-row>
            <button
              uiButton
              variant="ghost"
              size="sm"
              icon="pencil"
              [attr.aria-label]="'Edit ' + row.name"
              (click)="edit(row)"
            >
              Edit
            </button>
          </ng-template>
          <ui-empty-state
            empty
            icon="calendar"
            title="No leave types"
            description="Add the kinds of leave staff can take."
          />
        </ui-data-table>
      </ui-card>
    }
  `,
})
export class LeaveTypesPage {
  private readonly api = inject(LeaveApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  protected readonly daysLabel = daysLabel;
  protected readonly types = signal<LeaveType[] | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly columns: TableColumn<LeaveType>[] = [
    { key: 'name', header: 'Leave type' },
    { key: 'yearly_quota', header: 'Per year' },
    { key: 'carry_forward_max', header: 'Carry forward', class: 'hidden sm:table-cell' },
    { key: 'is_active', header: '' },
    { key: 'id', header: '', align: 'right' },
  ];

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.types.set(null);
    try {
      this.types.set(await firstValueFrom(this.api.types()));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected edit(t: LeaveType | null): void {
    this.drawer
      .open<boolean, LeaveTypeData, LeaveTypeDrawer>(LeaveTypeDrawer, {
        type: t,
        save: async (input) => {
          const saved = await firstValueFrom(this.api.saveType(t?.id ?? null, input));
          this.types.update((list) => {
            const rest = (list ?? []).filter((x) => x.id !== saved.id);
            return [...rest, saved].sort((a, b) => a.sort - b.sort);
          });
        },
      })
      .closed.subscribe(
        (ok) => ok && this.toast.success(t ? 'Leave type saved' : 'Leave type added'),
      );
  }
}
