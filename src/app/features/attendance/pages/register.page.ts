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
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import {
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiFormField,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
  addMonths,
  todayIso,
} from '../../../shared/ui';
import { AttendanceNav } from '../components/attendance-nav';
import { AttendanceApi } from '../data-access/attendance.api';
import {
  type AttendanceStatus,
  closedLabel,
  type DailySection,
  pctTone,
  type Register,
  registerCsv,
  STATUS_META,
  STUDENT_STATUSES,
} from '../data-access/attendance.models';

/** Soft, token-based cell colours per status. */
const CELL: Record<AttendanceStatus, string> = {
  present: 'bg-success-soft text-success',
  absent: 'bg-danger-soft text-danger',
  late: 'bg-warning-soft text-warning',
  half_day: 'bg-info-soft text-info',
  leave: 'bg-primary-50 text-primary-700 dark:bg-primary-900/40 dark:text-primary-300',
  excused: 'bg-surface-3 text-fg-muted',
};

/** `/attendance/register?section=&month=` — students × days for a month, with totals and CSV export. */
@Component({
  selector: 'app-attendance-register-page',
  imports: [
    AttendanceNav,
    DatePipe,
    FormsModule,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiFormField,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Monthly register"
      [description]="
        (current() ? current()!.class_name + ' · ' + current()!.section_name + ' · ' : '') +
        (monthIso() | date: 'MMMM y')
      "
      [breadcrumbs]="[{ label: 'Attendance', link: '/attendance' }, { label: 'Register' }]"
    >
      @if (data()) {
        <button uiButton variant="outline" icon="download" (click)="export()">Export CSV</button>
      }
    </ui-page-header>
    <app-attendance-nav />

    <ui-card class="mb-4">
      <div class="grid items-end gap-4 sm:grid-cols-[1fr_auto]">
        <ui-form-field label="Section" for="reg-section">
          <select
            uiSelect
            id="reg-section"
            [ngModel]="section() ?? ''"
            (ngModelChange)="go({ section: $event || null })"
            [disabled]="!sections()"
          >
            <option value="">Choose a section…</option>
            @for (s of sections() ?? []; track s.section_id) {
              <option [value]="s.section_id">{{ s.class_name }} · {{ s.section_name }}</option>
            }
          </select>
        </ui-form-field>
        <div class="flex items-center gap-1" role="group" aria-label="Month">
          <button
            uiButton
            variant="outline"
            size="icon"
            icon="chevron-left"
            aria-label="Previous month"
            (click)="shift(-1)"
          ></button>
          <span class="w-32 text-center text-sm font-medium text-fg">{{
            monthIso() | date: 'MMMM y'
          }}</span>
          <button
            uiButton
            variant="outline"
            size="icon"
            icon="chevron-right"
            aria-label="Next month"
            [disabled]="ym() >= thisMonth"
            (click)="shift(1)"
          ></button>
        </div>
      </div>
    </ui-card>

    @if (!section()) {
      <ui-card>
        <ui-empty-state
          icon="calendar-check"
          title="Choose a section"
          description="The register shows every student's marks for the month, with totals."
        />
      </ui-card>
    } @else if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the register" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!data()) {
      <ui-card><ui-skeleton class="h-80 w-full" /></ui-card>
    } @else {
      @let r = data()!;
      <div class="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-fg-muted">
        <span
          ><span class="font-semibold text-fg tabular-nums">{{ r.marked_days }}</span> of
          {{ r.working_days }} school days taken</span
        >
        <span
          ><span class="font-semibold text-fg tabular-nums">{{ r.totals.absent }}</span>
          absences</span
        >
        @if (r.percentage != null) {
          <span
            >Section attendance
            <ui-badge [tone]="tone(r.percentage)">{{ r.percentage }}%</ui-badge></span
          >
        }
      </div>
      @if (!r.students.length) {
        <ui-card>
          <ui-empty-state icon="users" title="No students in this section this month" />
        </ui-card>
      } @else {
        <ui-card flush>
          <div class="overflow-x-auto">
            <table class="w-full border-collapse text-xs">
              <caption class="sr-only">
                Attendance register,
                {{
                  monthIso() | date: 'MMMM y'
                }}. Columns are days; letters are statuses (see legend).
              </caption>
              <thead>
                <tr class="border-b border-border">
                  <th
                    scope="col"
                    class="sticky left-0 z-[1] min-w-40 bg-surface px-3 py-2 text-left text-xs font-medium text-fg-muted"
                  >
                    Student
                  </th>
                  @for (d of r.days; track d.date) {
                    <th
                      scope="col"
                      class="w-6 min-w-6 px-0 py-1.5 text-center font-medium"
                      [class.bg-surface-2]="!!d.closed_reason"
                      [class.text-fg-subtle]="!!d.closed_reason"
                      [class.text-fg-muted]="!d.closed_reason"
                      [attr.title]="
                        (d.date | date: 'EEE d MMM') +
                        (d.closed_reason ? ' — ' + closed(d.closed_reason) : '')
                      "
                    >
                      <span class="block text-[10px] uppercase">{{ d.date | date: 'EEEEE' }}</span>
                      <span class="block tabular-nums">{{ d.date.slice(8) }}</span>
                    </th>
                  }
                  <th scope="col" class="px-2 py-2 text-right font-medium text-fg-muted">P</th>
                  <th scope="col" class="px-2 py-2 text-right font-medium text-fg-muted">A</th>
                  <th scope="col" class="px-2 py-2 text-right font-medium text-fg-muted">L</th>
                  <th scope="col" class="px-3 py-2 text-right font-medium text-fg-muted">%</th>
                </tr>
              </thead>
              <tbody>
                @for (s of r.students; track s.student_id) {
                  <tr class="border-b border-border last:border-0 hover:bg-surface-2/60">
                    <th
                      scope="row"
                      class="sticky left-0 z-[1] bg-surface px-3 py-1.5 text-left font-normal"
                    >
                      <a
                        class="block truncate text-sm font-medium text-fg hover:text-primary-600 hover:underline"
                        [routerLink]="['/attendance/students', s.student_id]"
                        >{{ s.full_name }}</a
                      >
                      <span class="block text-[11px] text-fg-subtle"
                        >{{ s.roll_no ? 'Roll ' + s.roll_no + ' · ' : ''
                        }}{{ s.admission_no }}</span
                      >
                    </th>
                    @for (st of s.statuses; track $index) {
                      <td
                        class="p-0.5 text-center"
                        [class.bg-surface-2]="!!r.days[$index].closed_reason"
                      >
                        @if (st) {
                          <span
                            class="mx-auto flex size-5 items-center justify-center rounded text-[10px] font-semibold"
                            [class]="cell[st]"
                            [attr.title]="meta[st].label"
                            >{{ meta[st].short }}</span
                          >
                        }
                      </td>
                    }
                    <td class="px-2 text-right text-fg tabular-nums">
                      {{ s.counts.present + s.counts.late }}
                    </td>
                    <td
                      class="px-2 text-right tabular-nums"
                      [class.text-danger]="s.counts.absent"
                      [class.text-fg-muted]="!s.counts.absent"
                    >
                      {{ s.counts.absent }}
                    </td>
                    <td class="px-2 text-right text-fg-muted tabular-nums">{{ s.counts.late }}</td>
                    <td class="px-3 text-right">
                      @if (s.percentage != null) {
                        <ui-badge [tone]="tone(s.percentage)">{{ s.percentage }}</ui-badge>
                      } @else {
                        <span class="text-fg-subtle">—</span>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </ui-card>
        <ul class="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-fg-muted" aria-label="Legend">
          @for (s of statuses; track s) {
            <li class="flex items-center gap-1.5">
              <span
                class="flex size-5 items-center justify-center rounded text-[10px] font-semibold"
                [class]="cell[s]"
                >{{ meta[s].short }}</span
              >
              {{ meta[s].label }}
            </li>
          }
          <li class="flex items-center gap-1.5">
            <span class="size-5 rounded border border-border bg-surface-2"></span> School closed
          </li>
          <li>P counts present + late; % = (present + late + ½ half day) ÷ marks not excused.</li>
        </ul>
      }
    }
  `,
})
export class RegisterPage {
  /** `?section=` and `?month=YYYY-MM` (default this month). */
  readonly section = input<string>();
  readonly month = input<string>();

  private readonly ctx = inject(TenantContext);
  private readonly api = inject(AttendanceApi);
  private readonly router = inject(Router);
  protected readonly thisMonth = todayIso().slice(0, 7);
  protected readonly statuses = STUDENT_STATUSES;
  protected readonly meta = STATUS_META;
  protected readonly cell = CELL;
  protected readonly closed = closedLabel;
  protected readonly tone = pctTone;

  protected readonly ym = computed(() =>
    /^\d{4}-\d{2}$/.test(this.month() ?? '') ? this.month()! : this.thisMonth,
  );
  protected readonly monthIso = computed(() => `${this.ym()}-01`);
  protected readonly sections = signal<DailySection[] | null>(null);
  protected readonly current = computed(() =>
    this.sections()?.find((s) => s.section_id === this.section()),
  );
  protected readonly data = signal<Register | null>(null);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  constructor() {
    effect(() => {
      const branch = this.ctx.branchId();
      untracked(() => {
        if (!branch) return;
        this.api.daily(branch).subscribe({
          next: (d) => this.sections.set(d.sections),
          error: () => this.sections.set([]),
        });
      });
    });
    effect(() => {
      this.section();
      this.ym();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const id = this.section();
    const mine = ++this.seq;
    this.error.set(null);
    this.data.set(null);
    if (!id) return;
    try {
      const r = await firstValueFrom(this.api.register(id, this.ym()));
      if (mine === this.seq) this.data.set(r);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected go(q: { section?: string | null; month?: string | null }): void {
    void this.router.navigate([], {
      queryParams: q,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected shift(n: number): void {
    const m = addMonths(this.monthIso(), n).slice(0, 7);
    this.go({ month: m === this.thisMonth ? null : m });
  }

  protected export(): void {
    const r = this.data();
    if (!r) return;
    const blob = new Blob([registerCsv(r)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `attendance-${r.section.class_name}-${r.section.name}-${r.month}.csv`
      .toLowerCase()
      .replace(/\s+/g, '-');
    a.click();
    URL.revokeObjectURL(a.href);
  }
}
