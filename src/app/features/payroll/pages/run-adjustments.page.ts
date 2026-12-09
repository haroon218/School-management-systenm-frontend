import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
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
  UiIcon,
  UiPageHeader,
  UiSkeleton,
  UiStatCard,
} from '../../../shared/ui';
import type { ComboOption } from '../../../shared/ui/combobox/combobox';
import { saveBlob } from '../../../shared/utils/download';
import { AdjustmentDrawer, type AdjustmentDrawerData } from '../components/adjustment.drawer';
import {
  AdjustmentImportDialog,
  type AdjustmentImportData,
} from '../components/adjustment-import.dialog';
import { RecoveryDrawer, type RecoveryDrawerData } from '../components/recovery.drawer';
import { PayrollApi } from '../data-access/payroll.api';
import {
  ADJUSTMENT_ERRORS,
  CATEGORY_LABEL,
  LOAN_KIND_LABEL,
  periodLabel,
  RUN_STATUS,
  type AdjustmentImport,
  type AdjustmentRow,
  type PayrollRun,
  type RecoveryRow,
  type RunAdjustments,
} from '../data-access/payroll.models';
import { RUN_MANAGE } from '../data-access/payroll.perms';

/** `/payroll/runs/:id/one-time` — a run's bonuses, arrears, fines and recovery changes (P1, API D105). */
@Component({
  selector: 'app-run-adjustments-page',
  imports: [
    HasPermissionDirective,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiIcon,
    UiPageHeader,
    UiSkeleton,
    UiStatCard,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let r = run();
    @let a = data();
    <ui-page-header
      title="One-time pay"
      [description]="r ? label(r.period) + ' · ' + r.branch_name : undefined"
      [breadcrumbs]="[
        { label: 'Payroll', link: '/payroll' },
        { label: 'Runs', link: '/payroll/runs' },
        { label: r ? label(r.period) : '…', link: '/payroll/runs/' + id() },
        { label: 'One-time pay' },
      ]"
    >
      @if (a?.editable) {
        <ng-container *hasPermission="manage">
          <button
            uiButton
            variant="outline"
            icon="download"
            [loading]="busy() === 'template'"
            (click)="template()"
          >
            Template
          </button>
          <button
            uiButton
            variant="outline"
            icon="upload"
            [loading]="busy() === 'import'"
            (click)="file.click()"
          >
            Import
          </button>
          <button uiButton icon="plus" [loading]="busy() === 'add'" (click)="edit(null)">
            Add item
          </button>
        </ng-container>
      }
    </ui-page-header>
    <input
      #file
      type="file"
      class="hidden"
      accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      (change)="importFile($any($event.target))"
    />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load one-time pay" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!a || !r) {
      <div class="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
        @for (i of [1, 2, 3]; track i) {
          <ui-skeleton class="h-24 rounded-lg" />
        }
      </div>
      <ui-skeleton class="h-64 rounded-lg" />
    } @else {
      @if (!a.editable) {
        <div
          class="mb-4 flex gap-2 rounded-md bg-surface-2 px-3 py-2.5 text-sm text-fg-muted"
          role="status"
        >
          <ui-icon name="lock" [size]="16" class="mt-0.5 shrink-0" />
          This run is {{ status[r.status].label.toLowerCase() }}. Reopen it to change one-time pay.
        </div>
      } @else if (!a.computed) {
        <div
          class="mb-4 flex gap-2 rounded-md bg-surface-2 px-3 py-2.5 text-sm text-fg-muted"
          role="status"
        >
          <ui-icon name="info" [size]="16" class="mt-0.5 shrink-0" />
          These reach payslips when the run is computed.
        </div>
      }
      <div class="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <ui-stat-card label="Items" icon="receipt" [value]="a.items.length" />
        <ui-stat-card
          label="One-time earnings"
          icon="trending-up"
          [value]="a.earnings_minor | money: { compact: true }"
        />
        <ui-stat-card
          label="One-time deductions"
          icon="trending-down"
          [value]="a.deductions_minor | money: { compact: true }"
        />
      </div>

      <ui-card flush class="mb-5">
        <h2 class="border-b border-border px-4 py-3 text-sm font-semibold text-fg">
          Earnings and deductions
        </h2>
        <ui-data-table [columns]="columns" [rows]="a.items">
          <ng-template uiCell="employee_name" let-row>
            <span class="text-fg">{{ row.employee_name }}</span>
            <span class="block text-xs text-fg-muted">{{ row.employee_code }}</span>
          </ng-template>
          <ng-template uiCell="label" let-row>
            <span class="text-fg">{{ row.label }}</span>
            <span class="block text-xs text-fg-muted">
              {{ cat[asItem(row).category] }}{{ row.is_taxable ? ' · taxable' : ''
              }}{{ row.note ? ' · ' + row.note : '' }}
            </span>
          </ng-template>
          <ng-template uiCell="amount_minor" let-row>
            <span
              class="tabular-nums"
              [class]="row.kind === 'deduction' ? 'text-danger' : 'text-fg'"
              >{{ row.kind === 'deduction' ? '−' : '+' }}{{ row.amount_minor | money }}</span
            >
          </ng-template>
          <ng-template uiCell="applied_minor" let-row>
            @if (row.applied_minor === null) {
              <span class="text-fg-muted">—</span>
            } @else if (row.applied_minor < row.amount_minor) {
              <ui-badge tone="warning">{{ row.applied_minor | money }} taken</ui-badge>
            } @else {
              <ui-badge tone="success" dot>On payslip</ui-badge>
            }
          </ng-template>
          <ng-template uiCell="id" let-row>
            @if (a.editable) {
              <span *hasPermission="manage" class="flex justify-end gap-1">
                <button
                  uiButton
                  size="sm"
                  variant="ghost"
                  icon="pencil"
                  [attr.aria-label]="'Edit ' + row.label + ' for ' + row.employee_name"
                  (click)="edit(row)"
                ></button>
                <button
                  uiButton
                  size="sm"
                  variant="ghost"
                  icon="trash"
                  [attr.aria-label]="'Remove ' + row.label + ' for ' + row.employee_name"
                  (click)="remove(row)"
                ></button>
              </span>
            }
          </ng-template>
          <ui-empty-state
            empty
            icon="wallet"
            title="No one-time items"
            description="Add a bonus, arrears or a fine, or import them from a spreadsheet."
          />
        </ui-data-table>
      </ui-card>

      <ui-card flush>
        <h2 class="border-b border-border px-4 py-3 text-sm font-semibold text-fg">
          Loan and advance recovery
        </h2>
        <ui-data-table [columns]="recColumns" [rows]="a.recoveries">
          <ng-template uiCell="employee_name" let-row>
            <span class="text-fg">{{ row.employee_name }}</span>
            <span class="block text-xs text-fg-muted">
              {{ kindLabel[asRec(row).kind] }} · {{ row.outstanding_minor | money }} owed
            </span>
          </ng-template>
          <ng-template uiCell="planned_minor" let-row>
            <span class="tabular-nums text-fg">{{ row.planned_minor | money }}</span>
            @if (row.override_minor !== null) {
              <span class="block text-xs text-fg-muted">
                {{ row.override_minor === 0 ? 'Skipped this month' : 'Changed for this month'
                }}{{ row.note ? ' · ' + row.note : '' }}
              </span>
            }
          </ng-template>
          <ng-template uiCell="recovered_minor" let-row>
            @if (row.recovered_minor === null) {
              <span class="text-fg-muted">—</span>
            } @else {
              <span class="tabular-nums text-fg">{{ row.recovered_minor | money }}</span>
            }
          </ng-template>
          <ng-template uiCell="loan_id" let-row>
            @if (a.editable) {
              <span *hasPermission="manage" class="flex justify-end">
                <button
                  uiButton
                  size="sm"
                  variant="ghost"
                  [attr.aria-label]="'Change recovery for ' + row.employee_name"
                  (click)="recovery(row)"
                >
                  Change
                </button>
              </span>
            }
          </ng-template>
          <ui-empty-state
            empty
            icon="wallet"
            title="Nothing to recover"
            description="No loan or advance is due from this branch's staff this month."
          />
        </ui-data-table>
      </ui-card>
      <p class="mt-4 text-sm text-fg-muted">
        Back to the
        <a
          class="text-primary-700 hover:underline dark:text-primary-300"
          [routerLink]="['/payroll/runs', id()]"
          >run</a
        >
        to review payslips.
      </p>
    }
  `,
})
export class RunAdjustmentsPage {
  private readonly api = inject(PayrollApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);

  readonly id = input.required<string>();
  protected readonly run = signal<PayrollRun | null>(null);
  protected readonly data = signal<RunAdjustments | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal<string | null>(null);
  protected readonly manage = RUN_MANAGE;
  protected readonly label = periodLabel;
  protected readonly status = RUN_STATUS;
  protected readonly cat = CATEGORY_LABEL;
  protected readonly kindLabel = LOAN_KIND_LABEL;
  private staff: ComboOption[] | null = null;

  protected readonly columns: TableColumn<AdjustmentRow>[] = [
    { key: 'employee_name', header: 'Employee' },
    { key: 'label', header: 'Item' },
    { key: 'amount_minor', header: 'Amount', align: 'right' },
    { key: 'applied_minor', header: 'Payslip', class: 'hidden sm:table-cell' },
    { key: 'id', header: '', align: 'right' },
  ];
  protected readonly recColumns: TableColumn<RecoveryRow>[] = [
    { key: 'employee_name', header: 'Employee' },
    { key: 'planned_minor', header: 'This month', align: 'right' },
    { key: 'recovered_minor', header: 'Recovered', align: 'right', class: 'hidden sm:table-cell' },
    { key: 'loan_id', header: '', align: 'right' },
  ];

  protected asItem = (r: unknown) => r as AdjustmentRow;
  protected asRec = (r: unknown) => r as RecoveryRow;

  constructor() {
    queueMicrotask(() => void this.load());
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.data.set(null);
    try {
      const [run, data] = await Promise.all([
        firstValueFrom(this.api.run(this.id())),
        firstValueFrom(this.api.adjustments(this.id())),
      ]);
      this.run.set(run);
      this.data.set(data);
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  /** Keeps the run's status and totals in step after a change recomputed it. */
  private async refreshRun(next: RunAdjustments): Promise<void> {
    this.data.set(next);
    try {
      this.run.set(await firstValueFrom(this.api.run(this.id())));
    } catch {
      // The list is already current; the header catches up on the next load.
    }
  }

  private async employees(): Promise<ComboOption[]> {
    if (this.staff) return this.staff;
    const branch = this.run()?.branch_id;
    const reg = await firstValueFrom(this.api.register({}));
    this.staff = reg.rows
      .filter((r) => r.has_salary && (!branch || r.branch_id === branch))
      .map((r) => ({ value: r.employee_id, label: r.full_name, hint: r.employee_code }));
    return this.staff;
  }

  protected async edit(item: AdjustmentRow | null): Promise<void> {
    let employees: ComboOption[];
    this.busy.set('add');
    try {
      employees = await this.employees();
    } catch (e) {
      this.toast.error('Couldn’t load staff', toProblem(e).detail);
      return;
    } finally {
      this.busy.set(null);
    }
    this.drawer
      .open<boolean, AdjustmentDrawerData, AdjustmentDrawer>(AdjustmentDrawer, {
        employees,
        item: item ?? undefined,
        save: async (input) => {
          const next = await firstValueFrom(
            item
              ? this.api.updateAdjustment(this.id(), item.id, input)
              : this.api.addAdjustments(this.id(), [input]),
          );
          await this.refreshRun(next);
        },
      })
      .closed.subscribe((ok) => {
        if (ok) this.toast.success(item ? 'Item saved' : 'Item added');
      });
  }

  protected async remove(item: AdjustmentRow): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Remove ${item.label}?`,
      message: `It comes off ${item.employee_name}'s payslip for this run.`,
      confirmText: 'Remove',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await this.refreshRun(await firstValueFrom(this.api.deleteAdjustment(this.id(), item.id)));
      this.toast.success('Item removed');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t remove it', ADJUSTMENT_ERRORS[p.code] ?? p.detail);
    }
  }

  protected recovery(row: RecoveryRow): void {
    this.drawer
      .open<boolean, RecoveryDrawerData, RecoveryDrawer>(RecoveryDrawer, {
        row,
        save: async (amount, note) =>
          this.refreshRun(
            await firstValueFrom(this.api.setRecovery(this.id(), row.loan_id, amount, note)),
          ),
      })
      .closed.subscribe((ok) => {
        if (ok) this.toast.success('Recovery updated');
      });
  }

  protected async template(): Promise<void> {
    this.busy.set('template');
    try {
      const blob = await firstValueFrom(this.api.adjustmentTemplate(this.id()));
      saveBlob(blob, `one-time-pay-${this.run()?.period ?? 'run'}.csv`);
    } catch (e) {
      this.toast.error('Couldn’t download the template', toProblem(e).detail);
    } finally {
      this.busy.set(null);
    }
  }

  protected async importFile(el: HTMLInputElement): Promise<void> {
    const f = el.files?.[0];
    el.value = '';
    if (!f) return;
    let preview: AdjustmentImport;
    this.busy.set('import');
    try {
      preview = await firstValueFrom(this.api.importAdjustments(this.id(), f));
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't read the file", ADJUSTMENT_ERRORS[p.code] ?? p.detail);
      return;
    } finally {
      this.busy.set(null);
    }
    const ok = await firstValueFrom(
      this.dialogs.open<boolean, AdjustmentImportData, AdjustmentImportDialog>(
        AdjustmentImportDialog,
        { file: f.name, preview },
      ).closed,
    );
    if (!ok) return;
    this.busy.set('import');
    try {
      const items = preview.records.map(
        ({ employee_name: _n, employee_code: _c, row: _r, ...rest }) => rest,
      );
      await this.refreshRun(await firstValueFrom(this.api.addAdjustments(this.id(), items)));
      this.toast.success(
        `Added ${items.length} ${items.length === 1 ? 'item' : 'items'}`,
        this.data()?.computed ? 'Payslips are recomputed.' : undefined,
      );
    } catch (e) {
      const p = toProblem(e);
      this.toast.error(
        'Couldn’t save the items',
        p.errors?.[0]?.message ?? ADJUSTMENT_ERRORS[p.code] ?? p.detail,
      );
    } finally {
      this.busy.set(null);
    }
  }
}
