import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import {
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiDatePicker,
  UiEmptyState,
  UiIcon,
  UiPageHeader,
  UiSkeleton,
  todayIso,
} from '../../../shared/ui';
import { type GridMark, type GridRow, MarkGrid } from '../components/mark-grid';
import { AttendanceApi } from '../data-access/attendance.api';
import {
  ATTENDANCE_ERRORS,
  CAME_IN,
  closedLabel,
  countMarks,
  EDIT_BLOCK_TEXT,
  overtimeMinutes,
  STAFF_STATUSES,
  STATUS_META,
  type StaffDay,
} from '../data-access/attendance.models';

/** `/attendance/staff?date=` — the branch's staff attendance for a day. */
@Component({
  selector: 'app-staff-attendance-page',
  imports: [
    DatePipe,
    FormsModule,
    MarkGrid,
    UiBadge,
    UiButton,
    UiCard,
    UiDatePicker,
    UiEmptyState,
    UiIcon,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Staff attendance"
      [description]="(ctx.branch()?.name ?? '') + ' · ' + (day() | date: 'EEEE, MMMM d')"
      [breadcrumbs]="[{ label: 'Attendance', link: '/attendance' }, { label: 'Staff' }]"
    >
      <label class="sr-only" for="staff-date">Date</label>
      <ui-date-picker
        id="staff-date"
        class="w-40"
        [max]="today"
        [ngModel]="day()"
        (ngModelChange)="setDate($event)"
      />
    </ui-page-header>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load staff attendance"
          [description]="err"
        >
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!data()) {
      <ui-card><ui-skeleton class="h-72 w-full" /></ui-card>
    } @else {
      @let d = data()!;
      @if (d.closed_reason || d.edit_block) {
        <p
          class="mb-3 flex items-center gap-2 rounded-lg border border-border bg-surface-2 px-4 py-3 text-sm text-fg-muted"
          role="status"
        >
          <ui-icon name="info" [size]="16" />
          {{
            d.closed_reason
              ? 'School closed — ' + closed(d.closed_reason) + '.'
              : blockText[d.edit_block!]
          }}
          @if (d.edit_block && d.editable) {
            You can still save it with your override permission.
          }
        </p>
      }
      <ui-card flush>
        <div class="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3 sm:px-5">
          <p class="flex-1 text-sm font-medium text-fg">
            {{ d.employees.length }} staff
            @if (d.marked) {
              <ui-badge tone="success" dot class="ml-1">Taken</ui-badge>
            } @else {
              <ui-badge tone="warning" dot class="ml-1">Not taken</ui-badge>
            }
          </p>
          @if (d.editable) {
            <button uiButton variant="outline" size="sm" icon="check" (click)="allPresent()">
              All present
            </button>
          }
        </div>
        @if (!d.employees.length) {
          <ui-empty-state
            icon="users"
            title="No staff in this branch"
            description="Employees of the branch who are working on this date appear here."
          />
        } @else {
          <app-mark-grid
            [rows]="rows()"
            [marks]="marks()"
            [statuses]="statuses"
            [readonly]="!d.editable"
            extras
            (setStatus)="setStatus($event.id, $event.status)"
            (setRemarks)="setRemarks($event.id, $event.remarks)"
            (setEarly)="patchMark($event.id, { early: $event.early })"
            (setOvertime)="patchMark($event.id, { overtime: $event.hours })"
          />
        }
      </ui-card>
      @if (d.editable && d.employees.length) {
        <div
          class="sticky bottom-0 z-10 -mx-4 mt-4 flex flex-wrap items-center gap-3 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6"
        >
          <p class="flex flex-1 flex-wrap gap-x-3 text-sm" aria-live="polite">
            @for (s of statuses; track s) {
              @if (live()[s]) {
                <span
                  ><span class="font-semibold text-fg tabular-nums">{{ live()[s] }}</span>
                  <span class="text-fg-muted"> {{ meta[s].label.toLowerCase() }}</span></span
                >
              }
            }
          </p>
          <button
            uiButton
            icon="check"
            [loading]="saving()"
            [disabled]="(d.marked && !dirty()) || badOvertime()"
            (click)="save()"
          >
            {{ d.marked ? 'Save changes' : 'Save attendance' }}
          </button>
        </div>
      }
    }
  `,
})
export class StaffAttendancePage {
  /** `?date=` (default today). */
  readonly date = input<string>();

  protected readonly ctx = inject(TenantContext);
  private readonly api = inject(AttendanceApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly today = todayIso();
  protected readonly statuses = STAFF_STATUSES;
  protected readonly meta = STATUS_META;
  protected readonly blockText = EDIT_BLOCK_TEXT;
  protected readonly closed = closedLabel;

  protected readonly day = computed(() => this.date() || this.today);
  protected readonly data = signal<StaffDay | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly marks = signal<Record<string, GridMark>>({});
  private readonly saved = signal<Record<string, GridMark>>({});
  private seq = 0;

  protected readonly rows = computed<GridRow[]>(() =>
    (this.data()?.employees ?? []).map((e) => ({
      id: e.employee_id,
      title: e.full_name,
      subtitle: [e.employee_code, e.designation_name].filter(Boolean).join(' · '),
    })),
  );
  protected readonly live = computed(() =>
    countMarks(Object.values(this.marks()).map((m) => m.status)),
  );
  protected readonly dirty = computed(() => {
    const a = this.marks();
    const b = this.saved();
    return Object.keys(a).some(
      (k) =>
        a[k].status !== b[k]?.status ||
        a[k].remarks !== b[k]?.remarks ||
        !!a[k].early !== !!b[k]?.early ||
        overtimeMinutes(a[k].overtime ?? '') !== overtimeMinutes(b[k]?.overtime ?? ''),
    );
  });
  /** Someone's overtime isn't 0–16 hours. */
  protected readonly badOvertime = computed(() =>
    Object.values(this.marks()).some(
      (m) => CAME_IN.includes(m.status) && overtimeMinutes(m.overtime ?? '') === null,
    ),
  );

  constructor() {
    effect(() => {
      this.ctx.branchId();
      this.day();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const branch = this.ctx.branchId();
    if (!branch) return;
    const mine = ++this.seq;
    this.error.set(null);
    this.data.set(null);
    try {
      const d = await firstValueFrom(this.api.staffDay(branch, this.day()));
      if (mine === this.seq) this.adopt(d);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  private adopt(d: StaffDay): void {
    const m: Record<string, GridMark> = {};
    for (const e of d.employees) {
      m[e.employee_id] = {
        status: e.status ?? 'present',
        remarks: e.remarks ?? '',
        early: e.early_leave,
        overtime: e.overtime_minutes
          ? String(Math.round((e.overtime_minutes / 60) * 100) / 100)
          : '',
      };
    }
    this.data.set(d);
    this.marks.set(m);
    this.saved.set(d.marked ? structuredClone(m) : {});
  }

  protected setDate(d: string | null): void {
    void this.router.navigate([], {
      queryParams: { date: d && d !== this.today ? d : null },
      replaceUrl: true,
    });
  }

  protected setStatus(id: string, status: GridMark['status']): void {
    this.marks.update((m) => {
      const came = CAME_IN.includes(status);
      return {
        ...m,
        [id]: {
          status,
          remarks: status === 'present' ? '' : (m[id]?.remarks ?? ''),
          early: came ? m[id]?.early : false,
          overtime: came ? m[id]?.overtime : '',
        },
      };
    });
  }

  protected patchMark(id: string, p: Partial<GridMark>): void {
    this.marks.update((m) => ({ ...m, [id]: { ...m[id], ...p } }));
  }

  protected setRemarks(id: string, remarks: string): void {
    this.marks.update((m) => ({ ...m, [id]: { ...m[id], remarks } }));
  }

  protected allPresent(): void {
    this.marks.update((m) =>
      Object.fromEntries(
        Object.entries(m).map(([k, v]) => [
          k,
          { status: 'present', remarks: '', early: v.early, overtime: v.overtime },
        ]),
      ),
    );
  }

  async save(): Promise<void> {
    const d = this.data();
    if (!d || this.saving()) return;
    const records = Object.entries(this.marks())
      .map(([employee_id, m]) => {
        const came = CAME_IN.includes(m.status);
        const ot = came ? (overtimeMinutes(m.overtime ?? '') ?? 0) : 0;
        return {
          employee_id,
          status: m.status,
          ...(m.remarks.trim() ? { remarks: m.remarks.trim() } : {}),
          ...(came && m.early ? { early_leave: true } : {}),
          ...(ot ? { overtime_minutes: ot } : {}),
        };
      })
      .filter((r) => r.status !== 'present' || r.remarks || r.early_leave || r.overtime_minutes);
    this.saving.set(true);
    try {
      const out = await firstValueFrom(
        this.api.markStaff({
          branch_id: d.branch_id,
          date: d.date,
          default_status: 'present',
          records,
        }),
      );
      this.adopt(out);
      this.toast.success('Staff attendance saved');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't save staff attendance", ATTENDANCE_ERRORS[p.code] ?? p.detail);
    } finally {
      this.saving.set(false);
    }
  }
}
