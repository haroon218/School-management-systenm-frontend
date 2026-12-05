import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  DialogService,
  DrawerService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCardHeader,
  UiEmptyState,
  UiSkeleton,
  formatDate,
} from '../../../shared/ui';
import { StaffApi } from '../data-access/staff.api';
import {
  type Employee,
  type EmployeeExit,
  EXIT_KIND_LABEL,
  HR_RECORD_ERRORS,
  SETTLEMENT_STATUS,
} from '../data-access/staff.models';
import { ExitDrawer, type ExitDrawerData } from './exit.drawer';
import { SettlementDrawer, type SettlementDrawerData } from './settlement.drawer';

/** Exit record and final settlement on the staff profile (D048). */
@Component({
  selector: 'app-staff-exit',
  imports: [
    HasPermissionDirective,
    UiBadge,
    UiButton,
    UiCard,
    UiCardHeader,
    UiEmptyState,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-card>
      @if (error(); as err) {
        <ui-empty-state icon="circle-alert" title="Couldn’t load the exit" [description]="err">
          <button uiButton variant="outline" size="sm" (click)="load()">Try again</button>
        </ui-empty-state>
      } @else if (exit() === undefined) {
        <ui-skeleton class="h-32" />
      } @else if (exit(); as x) {
        <ui-card-header title="Exit" [subtitle]="kindLabel[x.kind]">
          <ui-badge [tone]="settlement[x.settlement_status].tone" dot>{{
            settlement[x.settlement_status].label
          }}</ui-badge>
        </ui-card-header>
        <dl class="grid grid-cols-[10rem_1fr] gap-y-2.5 text-sm">
          <dt class="text-fg-muted">Last working day</dt>
          <dd class="text-fg">{{ date(x.last_working_day) }}</dd>
          <dt class="text-fg-muted">Notice given</dt>
          <dd class="text-fg">{{ x.notice_date ? date(x.notice_date) : '—' }}</dd>
          <dt class="text-fg-muted">Details</dt>
          <dd class="text-fg">{{ x.reason || '—' }}</dd>
          <dt class="text-fg-muted">Recorded by</dt>
          <dd class="text-fg">{{ x.recorded_by_name || '—' }}</dd>
          @if (x.settlement_status !== 'pending') {
            <dt class="text-fg-muted">Settlement</dt>
            <dd class="text-fg">
              {{ x.settlement_note || settlement[x.settlement_status].label }}
              @if (x.settled_by_name) {
                <span class="block text-xs text-fg-muted">by {{ x.settled_by_name }}</span>
              }
            </dd>
          }
        </dl>
        <div *hasPermission="['hr.employee.manage']" class="mt-4 flex flex-wrap gap-2">
          <button uiButton variant="outline" size="sm" (click)="settle(x)">
            {{ x.settlement_status === 'pending' ? 'Record settlement' : 'Change settlement' }}
          </button>
          @if (x.settlement_status === 'pending') {
            <button uiButton variant="ghost" size="sm" icon="rotate-ccw" (click)="undo()">
              Undo exit
            </button>
          }
        </div>
      } @else {
        <ui-empty-state
          icon="logout"
          [title]="leftWithoutRecord() ? 'Left without an exit record' : 'Still with the school'"
          [description]="
            leftWithoutRecord()
              ? 'Their status was changed directly, so there are no exit details.'
              : 'Record a resignation, termination or retirement here when someone leaves.'
          "
        >
          @if (!leftWithoutRecord()) {
            <button
              *hasPermission="['hr.employee.manage']"
              uiButton
              variant="outline"
              icon="logout"
              (click)="record()"
            >
              Record exit
            </button>
          }
        </ui-empty-state>
      }
    </ui-card>
  `,
})
export class StaffExit {
  readonly employee = input.required<Employee>();
  /** Fires when the employee's status changed (exit recorded or undone). */
  readonly changed = output<void>();
  private readonly api = inject(StaffApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly kindLabel = EXIT_KIND_LABEL;
  protected readonly settlement = SETTLEMENT_STATUS;
  protected readonly date = formatDate;
  /** undefined = loading, null = none. */
  protected readonly exit = signal<EmployeeExit | null | undefined>(undefined);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.employee().id;
      untracked(() => void this.load());
    });
  }

  protected leftWithoutRecord(): boolean {
    const s = this.employee().status;
    return s === 'resigned' || s === 'terminated';
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.exit.set(undefined);
    try {
      this.exit.set(await firstValueFrom(this.api.exit(this.employee().id)));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected record(): void {
    const e = this.employee();
    let cancelled = 0;
    this.drawer
      .open<boolean, ExitDrawerData, ExitDrawer>(ExitDrawer, {
        employee: e.full_name,
        joiningDate: e.joining_date,
        save: async (input) => {
          const x = await firstValueFrom(this.api.recordExit(e.id, input));
          cancelled = x.leave_cancelled ?? 0;
          this.exit.set(x);
        },
      })
      .closed.subscribe((ok) => {
        if (!ok) return;
        this.toast.success(
          'Exit recorded',
          cancelled ? `${cancelled} later leave request(s) were cancelled.` : undefined,
        );
        this.changed.emit();
      });
  }

  protected settle(x: EmployeeExit): void {
    const e = this.employee();
    this.drawer
      .open<boolean, SettlementDrawerData, SettlementDrawer>(SettlementDrawer, {
        employee: e.full_name,
        exit: x,
        save: async (status, note) =>
          this.exit.set(await firstValueFrom(this.api.settleExit(e.id, status, note))),
      })
      .closed.subscribe((ok) => ok && this.toast.success('Settlement saved'));
  }

  protected async undo(): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: 'Undo this exit?',
      message: `${this.employee().full_name} goes back to their previous status. Ended contracts and cancelled leave stay as they are.`,
      confirmText: 'Undo exit',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.undoExit(this.employee().id));
      this.exit.set(null);
      this.toast.success('Exit undone');
      this.changed.emit();
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t undo', HR_RECORD_ERRORS[p.code] ?? p.detail);
    }
  }
}
