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
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiDatePicker,
  UiEmptyState,
  UiFormField,
  UiIcon,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
  todayIso,
} from '../../../shared/ui';
import { AttendanceNav } from '../components/attendance-nav';
import { type GridMark, type GridRow, MarkGrid } from '../components/mark-grid';
import { AttendanceApi } from '../data-access/attendance.api';
import {
  ATTENDANCE_ERRORS,
  closedLabel,
  countMarks,
  type DailySection,
  EDIT_BLOCK_TEXT,
  type MarkRecord,
  percentage,
  pctTone,
  type SectionDay,
  STATUS_META,
  STUDENT_STATUSES,
} from '../data-access/attendance.models';

/** `/attendance/mark?section=&date=` — take a section's daily register: everyone present, tap the exceptions. */
@Component({
  selector: 'app-attendance-mark-page',
  imports: [
    AttendanceNav,
    DatePipe,
    FormsModule,
    MarkGrid,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiDatePicker,
    UiEmptyState,
    UiFormField,
    UiIcon,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Mark attendance"
      [description]="
        (current() ? current()!.class_name + ' · ' + current()!.section_name + ' · ' : '') +
        (day() | date: 'EEEE, MMMM d')
      "
      [breadcrumbs]="[{ label: 'Attendance', link: '/attendance' }, { label: 'Mark' }]"
    />
    <app-attendance-nav />

    <ui-card class="mb-4">
      <div class="grid gap-4 sm:grid-cols-[1fr_12rem]">
        <ui-form-field label="Section" for="mark-section">
          <select
            uiSelect
            id="mark-section"
            [ngModel]="section() ?? ''"
            (ngModelChange)="go({ section: $event || null })"
            [disabled]="!sections()"
          >
            <option value="">Choose a section…</option>
            @for (s of sections() ?? []; track s.section_id) {
              <option [value]="s.section_id">
                {{ s.class_name }} · {{ s.section_name }}{{ s.marked ? ' ✓' : '' }}
              </option>
            }
          </select>
        </ui-form-field>
        <ui-form-field label="Date" for="mark-date">
          <ui-date-picker
            id="mark-date"
            [max]="today"
            [ngModel]="day()"
            (ngModelChange)="go({ date: $event && $event !== today ? $event : null })"
          />
        </ui-form-field>
      </div>
    </ui-card>

    @if (!section()) {
      <ui-card>
        <ui-empty-state
          icon="user-check"
          title="Choose a section"
          description="Pick the section and date to take its register. ✓ marks registers already taken."
        />
      </ui-card>
    } @else if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the register" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!data()) {
      <ui-card><ui-skeleton class="h-72 w-full" /></ui-card>
    } @else {
      @let d = data()!;
      @if (d.lessons?.length) {
        <div
          class="mb-3 flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Register"
        >
          <button
            type="button"
            class="rounded-full border px-3 py-1 text-sm transition-colors"
            [class]="pillClass(!period())"
            [attr.aria-pressed]="!period()"
            (click)="go({ period: null })"
          >
            Daily
          </button>
          @for (l of d.lessons; track l.period_id) {
            <button
              type="button"
              class="flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors"
              [class]="pillClass(period() === l.period_id)"
              [attr.aria-pressed]="period() === l.period_id"
              [title]="l.start_time + '–' + l.end_time + ' · ' + (l.teacher_name || 'No teacher')"
              (click)="go({ period: l.period_id })"
            >
              {{ l.period_name }}
              <span class="text-xs opacity-75">{{ l.subject_name || 'Free' }}</span>
              @if (l.marked) {
                <ui-icon name="check" [size]="14" />
              }
            </button>
          }
        </div>
        @if (d.period; as l) {
          <p class="-mt-1 mb-3 text-xs text-fg-muted">
            {{ l.period_name }} · {{ l.start_time }}–{{ l.end_time }} ·
            {{ l.subject_name || 'No subject' }} · {{ l.teacher_name || 'No teacher' }}
            @if (l.substituted) {
              <ui-badge tone="info" class="ml-1">Cover</ui-badge>
            }
          </p>
        }
      }
      @if (d.closed_reason) {
        <p
          class="mb-3 flex items-center gap-2 rounded-lg border border-border bg-surface-2 px-4 py-3 text-sm text-fg-muted"
          role="status"
        >
          <ui-icon name="calendar" [size]="16" />
          School closed — {{ closed(d.closed_reason) }}.
        </p>
      }
      @if (d.edit_block && d.edit_block !== 'closed_day') {
        <p
          class="mb-3 flex items-center gap-2 rounded-lg border px-4 py-3 text-sm"
          [class]="
            d.editable
              ? 'border-warning/40 bg-warning-soft text-fg'
              : 'border-border bg-surface-2 text-fg-muted'
          "
          role="status"
        >
          <ui-icon name="info" [size]="16" />
          {{ blockText[d.edit_block] }}
          @if (d.editable) {
            You can still save it with your override permission; the change is audited.
          }
        </p>
      } @else if (d.closed_reason && d.editable) {
        <p class="-mt-1 mb-3 text-xs text-fg-muted">
          You can still save this register with your override permission; the change is audited.
        </p>
      } @else if (!d.editable) {
        <p
          class="mb-3 flex items-center gap-2 rounded-lg border border-border bg-surface-2 px-4 py-3 text-sm text-fg-muted"
          role="status"
        >
          <ui-icon name="info" [size]="16" />
          You can view this register; only the class or subject teacher can mark it.
        </p>
      }

      <ui-card flush>
        <div
          class="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-3 sm:px-5"
        >
          <div class="min-w-0 flex-1">
            <p class="text-sm font-medium text-fg">
              {{ d.students.length }} {{ d.students.length === 1 ? 'student' : 'students' }}
              @if (d.session) {
                <ui-badge tone="success" dot class="ml-1">Taken</ui-badge>
              } @else {
                <ui-badge tone="warning" dot class="ml-1">Not taken</ui-badge>
              }
            </p>
            <p class="text-xs text-fg-muted">
              @if (d.session) {
                By {{ d.session.taken_by_name || 'staff' }} at
                {{ d.session.taken_at | date: 'MMM d, h:mm a' }}
              } @else {
                Everyone starts as present — mark the exceptions.
              }
            </p>
          </div>
          @if (d.editable) {
            <button uiButton variant="outline" size="sm" icon="check" (click)="allPresent()">
              All present
            </button>
          }
        </div>
        @if (!d.students.length) {
          <ui-empty-state
            icon="users"
            title="No students on this date"
            description="Students enrolled in this section on this date appear here."
          />
        } @else {
          <app-mark-grid
            [rows]="rows()"
            [marks]="marks()"
            [statuses]="statuses"
            [readonly]="!d.editable"
            showRoll
            (setStatus)="setStatus($event.id, $event.status)"
            (setRemarks)="setRemarks($event.id, $event.remarks)"
          />
        }
      </ui-card>

      <!-- Sticky summary + save. -->
      <div
        class="sticky bottom-0 z-10 -mx-4 mt-4 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6"
      >
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p class="flex flex-1 flex-wrap items-center gap-x-3 gap-y-1 text-sm" aria-live="polite">
            @for (s of statuses; track s) {
              @if (live()[s]) {
                <span
                  ><span class="font-semibold text-fg tabular-nums">{{ live()[s] }}</span>
                  <span class="text-fg-muted"> {{ meta[s].label.toLowerCase() }}</span></span
                >
              }
            }
            @if (livePct() != null) {
              <ui-badge [tone]="tone(livePct())">{{ livePct() }}%</ui-badge>
            }
          </p>
          @if (d.editable) {
            @if (dirty() && d.session) {
              <button uiButton variant="ghost" (click)="reset()">Undo changes</button>
            }
            <button
              uiButton
              icon="check"
              [loading]="saving()"
              [disabled]="!d.students.length || (!!d.session && !dirty())"
              (click)="save()"
            >
              {{ d.session ? 'Save changes' : 'Save register' }}
            </button>
          } @else {
            <a
              uiButton
              variant="outline"
              routerLink="/attendance/register"
              [queryParams]="{ section: section(), month: day().slice(0, 7) }"
              >Monthly register</a
            >
          }
        </div>
      </div>
    }
  `,
})
export class MarkPage {
  /** `?section=` and `?date=` (default today). */
  readonly section = input<string>();
  readonly date = input<string>();
  /** `?period=` — a lesson's register instead of the daily one. */
  readonly period = input<string>();

  private readonly ctx = inject(TenantContext);
  private readonly api = inject(AttendanceApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly today = todayIso();
  protected readonly statuses = STUDENT_STATUSES;
  protected readonly meta = STATUS_META;
  protected readonly blockText = EDIT_BLOCK_TEXT;
  protected readonly closed = closedLabel;
  protected readonly tone = pctTone;

  protected readonly day = computed(() => this.date() || this.today);
  protected readonly sections = signal<DailySection[] | null>(null);
  protected readonly current = computed(() =>
    this.sections()?.find((s) => s.section_id === this.section()),
  );
  protected readonly data = signal<SectionDay | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);
  /** Working copy; starts from the saved register, or everyone present. */
  protected readonly marks = signal<Record<string, GridMark>>({});
  private readonly saved = signal<Record<string, GridMark>>({});
  private seq = 0;
  private sectionsSeq = 0;

  protected readonly rows = computed<GridRow[]>(() =>
    (this.data()?.students ?? []).map((s) => ({
      id: s.student_id,
      title: s.full_name,
      subtitle: s.admission_no,
      roll: s.roll_no,
    })),
  );
  protected readonly live = computed(() =>
    countMarks(Object.values(this.marks()).map((m) => m.status)),
  );
  protected readonly livePct = computed(() => percentage(this.live()));
  protected readonly dirty = computed(() => {
    const a = this.marks();
    const b = this.saved();
    return Object.keys(a).some(
      (k) => a[k].status !== b[k]?.status || a[k].remarks !== b[k]?.remarks,
    );
  });

  constructor() {
    // Section list for the picker (with ✓ for taken registers) follows branch and date.
    effect(() => {
      const branch = this.ctx.branchId();
      const day = this.day();
      untracked(() => void this.loadSections(branch, day));
    });
    effect(() => {
      this.section();
      this.day();
      this.period();
      untracked(() => void this.load());
    });
  }

  private async loadSections(branch: string | null, day: string): Promise<void> {
    if (!branch) return;
    const mine = ++this.sectionsSeq;
    try {
      const d = await firstValueFrom(this.api.daily(branch, day));
      if (mine === this.sectionsSeq) this.sections.set(d.sections);
    } catch {
      if (mine === this.sectionsSeq) this.sections.set([]);
    }
  }

  async load(): Promise<void> {
    const id = this.section();
    const mine = ++this.seq;
    this.error.set(null);
    this.data.set(null);
    if (!id) return;
    try {
      const d = await firstValueFrom(this.api.sectionDay(id, this.day(), this.period() || undefined));
      if (mine !== this.seq) return;
      this.adopt(d);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  private adopt(d: SectionDay): void {
    const m: Record<string, GridMark> = {};
    for (const s of d.students) {
      m[s.student_id] = { status: s.status ?? 'present', remarks: s.remarks ?? '' };
    }
    this.data.set(d);
    this.marks.set(m);
    this.saved.set(d.session ? structuredClone(m) : {});
  }

  protected pillClass(on: boolean): string {
    return on
      ? 'border-primary-600 bg-primary-600 text-white'
      : 'border-border bg-surface text-fg hover:bg-surface-2';
  }

  protected go(q: { section?: string | null; date?: string | null; period?: string | null }): void {
    // A lesson belongs to one section and day: changing either drops it.
    if ((q.section !== undefined || q.date !== undefined) && q.period === undefined) q.period = null;
    void this.router.navigate([], {
      queryParams: q,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected setStatus(id: string, status: GridMark['status']): void {
    this.marks.update((m) => ({
      ...m,
      [id]: { status, remarks: status === 'present' ? '' : (m[id]?.remarks ?? '') },
    }));
  }

  protected setRemarks(id: string, remarks: string): void {
    this.marks.update((m) => ({ ...m, [id]: { ...m[id], remarks } }));
  }

  protected allPresent(): void {
    this.marks.update((m) =>
      Object.fromEntries(Object.keys(m).map((k) => [k, { status: 'present', remarks: '' }])),
    );
  }

  protected reset(): void {
    this.marks.set(structuredClone(this.saved()));
  }

  async save(): Promise<void> {
    const d = this.data();
    if (!d || this.saving()) return;
    // Present is the default, so only the exceptions travel.
    const records: MarkRecord[] = Object.entries(this.marks())
      .filter(([, m]) => m.status !== 'present' || m.remarks.trim())
      .map(([student_id, m]) => ({
        student_id,
        status: m.status,
        ...(m.remarks.trim() ? { remarks: m.remarks.trim() } : {}),
      }));
    this.saving.set(true);
    try {
      const out = await firstValueFrom(
        this.api.mark(d.section.id, {
          date: d.date,
          ...(d.period ? { period_id: d.period.period_id } : {}),
          default_status: 'present',
          records,
        }),
      );
      this.adopt(out);
      const c = out.counts;
      this.toast.success(
        'Attendance saved',
        `${c.present + c.late} in · ${c.absent} absent${c.leave ? ` · ${c.leave} on leave` : ''}`,
      );
      this.sections.update(
        (list) =>
          list?.map((s) =>
            s.section_id === d.section.id && !d.period ? { ...s, marked: true } : s,
          ) ?? null,
      );
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't save attendance", ATTENDANCE_ERRORS[p.code] ?? p.detail);
    } finally {
      this.saving.set(false);
    }
  }
}
