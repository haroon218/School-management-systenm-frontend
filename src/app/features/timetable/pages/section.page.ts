import { DatePipe, NgTemplateOutlet } from '@angular/common';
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
import { AuthService } from '../../../core/auth/auth.service';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import {
  DialogService,
  DrawerService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiFormField,
  UiIcon,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
  todayIso,
} from '../../../shared/ui';
import { CellDrawer, type CellDrawerData, type CellDrawerResult } from '../components/cell.drawer';
import { GenerateDialog, type GenerateDialogData } from '../components/generate.dialog';
import { PublishDialog, type PublishDialogData } from '../components/publish.dialog';
import { MANAGE, TimetableNav } from '../components/timetable-nav';
import { WeekGrid, type WeekCell } from '../components/week-grid';
import { TimetableApi } from '../data-access/timetable.api';
import {
  assignedTeacher,
  clashText,
  conflictsByCell,
  type GenerateMode,
  type GenerateResult,
  type Lookups,
  type SectionTimetable,
  type SlotInput,
  slotKey,
  subjectCounts,
  subjectTone,
  TIMETABLE_ERRORS,
  toInputs,
} from '../data-access/timetable.models';

/** `/timetable?section=` — a section's week: view the published version, edit and publish a draft. */
@Component({
  selector: 'app-timetable-section-page',
  imports: [
    DatePipe,
    FormsModule,
    NgTemplateOutlet,
    RouterLink,
    TimetableNav,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiFormField,
    UiIcon,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
    WeekGrid,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Timetable"
      [description]="
        data()
          ? data()!.section.class_name +
            ' · ' +
            data()!.section.name +
            ' · ' +
            data()!.section.academic_year_name
          : (ctx.branch()?.name ?? '')
      "
      [breadcrumbs]="[{ label: 'Timetable' }]"
    >
      @if (data(); as d) {
        @if (editing()) {
          @if (d.draft) {
            <button uiButton variant="ghost" (click)="discard()" [disabled]="busy()">
              Discard draft
            </button>
          } @else {
            <button uiButton variant="ghost" (click)="cancelEdit()" [disabled]="busy()">
              Cancel
            </button>
          }
          <button
            uiButton
            variant="outline"
            icon="sparkles"
            [disabled]="dirty() || !!busy()"
            [loading]="busy() === 'generate'"
            [attr.title]="dirty() ? 'Save or discard your changes first' : null"
            (click)="generate()"
          >
            Generate
          </button>
          <button
            uiButton
            variant="outline"
            icon="check"
            [disabled]="!dirty() || busy()"
            [loading]="busy() === 'save'"
            (click)="saveDraft()"
          >
            Save draft
          </button>
          <button
            uiButton
            icon="calendar-check"
            [disabled]="!d.draft || dirty() || !!d.conflicts.length || busy()"
            [loading]="busy() === 'publish'"
            (click)="publish()"
          >
            Publish
          </button>
        } @else if (canEdit()) {
          <button uiButton icon="pencil" (click)="startEdit()">
            {{ d.draft ? 'Continue draft' : d.published ? 'Edit timetable' : 'Build timetable' }}
          </button>
        }
      }
    </ui-page-header>
    <app-timetable-nav />

    <ui-card class="mb-4">
      <ui-form-field label="Section" for="tt-section">
        <select
          uiSelect
          id="tt-section"
          [ngModel]="section() ?? ''"
          (ngModelChange)="pickSection($event)"
          [disabled]="!lookups()"
        >
          <option value="">Choose a section…</option>
          @for (g of groups(); track g.class) {
            <optgroup [label]="g.class">
              @for (s of g.sections; track s.id) {
                <option [value]="s.id">{{ g.class }} · {{ s.name }}</option>
              }
            </optgroup>
          }
        </select>
      </ui-form-field>
    </ui-card>

    @if (!section()) {
      <ui-card>
        <ui-empty-state
          icon="calendar"
          title="Choose a section"
          description="See its week, or build and publish a new version."
        />
      </ui-card>
    } @else if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the timetable" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!data()) {
      <ui-card><ui-skeleton class="h-96 w-full" /></ui-card>
    } @else {
      @let d = data()!;
      @if (!d.schedules.length) {
        <ui-card>
          <ui-empty-state
            icon="clock"
            title="No bell schedule yet"
            description="Set up the periods of the school day first."
          >
            <a uiButton variant="outline" routerLink="/timetable/bell-schedules">Bell schedules</a>
          </ui-empty-state>
        </ui-card>
      } @else {
        <div
          class="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-fg-muted"
          role="status"
        >
          @if (editing()) {
            <ui-badge tone="warning" dot>Draft{{ d.draft ? ' v' + d.draft.version : '' }}</ui-badge>
            @if (dirty()) {
              <span>Unsaved changes — save to check clashes.</span>
            } @else if (d.conflicts.length) {
              <span class="text-danger">{{ clashSummary() }}</span>
            } @else if (d.draft) {
              <span>No clashes · saved {{ d.draft.updated_at | date: 'MMM d, h:mm a' }}</span>
            }
          } @else if (d.published) {
            <ui-badge tone="success" dot>Published v{{ d.published.version }}</ui-badge>
            <span>In effect from {{ d.published.effective_from | date: 'MMM d, y' }}</span>
            @if (d.draft) {
              <ui-badge tone="warning">Draft v{{ d.draft.version }} in progress</ui-badge>
            }
          } @else {
            <ui-badge tone="neutral">Not published</ui-badge>
          }
        </div>

        @if (editing()) {
          <ui-card class="mb-4">
            <div class="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Subjects">
              <span class="mr-1 text-xs font-medium text-fg-muted"
                >Click a subject, then cells to fill:</span
              >
              @for (s of d.subject_load; track s.subject_id) {
                @let n = counts().get(s.subject_id) ?? 0;
                <button
                  type="button"
                  class="flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors"
                  [class]="
                    brush() === s.subject_id
                      ? 'border-primary-600 ring-2 ring-primary-600/30 ' + tone(s.subject_id)
                      : 'border-border bg-surface text-fg hover:bg-surface-2'
                  "
                  [attr.aria-pressed]="brush() === s.subject_id"
                  (click)="toggleBrush(s.subject_id)"
                >
                  {{ s.subject_name }}
                  @if (s.periods_per_week != null) {
                    <span
                      class="tabular-nums"
                      [class.text-danger]="n > s.periods_per_week"
                      [class.text-fg-muted]="n <= s.periods_per_week"
                      >{{ n }}/{{ s.periods_per_week }}</span
                    >
                  } @else {
                    <span class="text-fg-muted tabular-nums">{{ n }}</span>
                  }
                </button>
              }
              <button
                type="button"
                class="flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors"
                [class]="
                  brush() === 'erase'
                    ? 'border-danger bg-danger-soft text-danger'
                    : 'border-border bg-surface text-fg-muted hover:bg-surface-2'
                "
                [attr.aria-pressed]="brush() === 'erase'"
                (click)="toggleBrush('erase')"
              >
                <ui-icon name="x" [size]="14" /> Clear cells
              </button>
            </div>
          </ui-card>
        }

        @if (report(); as r) {
          <ui-card class="mb-4" data-testid="generate-report">
            <div class="flex items-start gap-3">
              <span
                class="flex size-9 shrink-0 items-center justify-center rounded-lg"
                [class]="
                  r.no_targets
                    ? 'bg-warning-soft text-warning'
                    : r.unplaced.length
                      ? 'bg-warning-soft text-warning'
                      : 'bg-success-soft text-success'
                "
              >
                <ui-icon
                  [name]="r.no_targets || r.unplaced.length ? 'warning' : 'sparkles'"
                  [size]="18"
                />
              </span>
              <div class="min-w-0 flex-1">
                @if (r.no_targets) {
                  <h2 class="text-sm font-semibold text-fg">Nothing to generate</h2>
                  <p class="mt-0.5 text-sm text-fg-muted">
                    No subject of this class has its periods a week set. Add them to the class’s
                    subjects, then try again.
                  </p>
                } @else {
                  <h2 class="text-sm font-semibold text-fg">
                    @if (r.unplaced.length) {
                      Placed {{ r.placed }} lesson{{ r.placed === 1 ? '' : 's' }} ·
                      {{ missingTotal() }} couldn’t fit
                    } @else if (r.placed) {
                      All {{ r.placed }} lesson{{ r.placed === 1 ? '' : 's' }} placed
                    } @else {
                      The week was already complete
                    }
                  </h2>
                  <p class="mt-0.5 text-sm text-fg-muted">
                    Saved as a draft in {{ r.duration_ms }} ms. Review the week, adjust any cell,
                    then publish.
                  </p>
                  @if (r.unplaced.length) {
                    <ul class="mt-3 divide-y divide-border rounded-lg border border-border">
                      @for (u of r.unplaced; track u.subject_id) {
                        <li class="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-2 text-sm">
                          <span
                            class="size-2.5 shrink-0 rounded-full"
                            [class]="tone(u.subject_id)"
                            aria-hidden="true"
                          ></span>
                          <span class="font-medium text-fg">{{ u.subject_name }}</span>
                          <ui-badge tone="warning">{{ u.missing }} missing</ui-badge>
                          <span class="basis-full text-xs text-fg-muted">{{ u.reason }}</span>
                        </li>
                      }
                    </ul>
                  }
                  @if (r.no_teacher.length) {
                    <p class="mt-3 flex gap-1.5 text-xs text-fg-muted">
                      <ui-icon name="info" [size]="14" class="mt-px shrink-0" />
                      No teacher assigned yet: {{ r.no_teacher.join(', ') }}. Their lessons were
                      placed without one.
                    </p>
                  }
                }
              </div>
              <button
                uiButton
                variant="ghost"
                size="icon"
                icon="x"
                aria-label="Dismiss"
                (click)="report.set(null)"
              ></button>
            </div>
          </ui-card>
        }

        @if (!editing() && !d.published) {
          <ui-card>
            <ui-empty-state
              icon="calendar"
              title="No timetable published"
              [description]="
                canEdit()
                  ? 'Build this section’s week, then publish it.'
                  : 'The timetable hasn’t been published yet.'
              "
            />
          </ui-card>
        } @else {
          <ui-card flush>
            <app-week-grid
              [schedules]="d.schedules"
              [caption]="d.section.class_name + ' ' + d.section.name + ' timetable'"
              [highlight]="todayDay"
            >
              <ng-template let-cell>
                @let c = asCell(cell);
                @let s = shown().get(key(c));
                @let clash = editing() && !dirty() ? clashes().get(key(c)) : undefined;
                @if (editing()) {
                  <button
                    type="button"
                    class="flex h-full min-h-14 w-full flex-col items-start rounded-md border px-2 py-1.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:outline-none"
                    [class]="
                      s
                        ? tone(s.subject_id) + (clash ? ' border-danger' : ' border-transparent')
                        : 'border-dashed border-border text-fg-subtle hover:bg-surface-2'
                    "
                    [attr.aria-label]="cellLabel(c, s, !!clash)"
                    (click)="clickCell(c)"
                  >
                    <ng-container *ngTemplateOutlet="body; context: { $implicit: s, c, clash }" />
                  </button>
                } @else if (s) {
                  <div
                    class="flex h-full min-h-14 flex-col rounded-md px-2 py-1.5"
                    [class]="tone(s.subject_id)"
                  >
                    <ng-container *ngTemplateOutlet="body; context: { $implicit: s, c, clash }" />
                  </div>
                }
              </ng-template>
            </app-week-grid>
          </ui-card>
          <ng-template #body let-s let-c="c" let-clash="clash">
            @if (s) {
              <span class="flex w-full items-center gap-1 text-xs font-semibold">
                <span class="truncate">{{ subjectName(s.subject_id) || 'Activity' }}</span>
                @if (clash) {
                  <ui-icon name="circle-alert" [size]="13" class="ml-auto shrink-0 text-danger" />
                }
              </span>
              <span class="block w-full truncate text-[11px] opacity-80">{{
                staffName(s.employee_id)
              }}</span>
              <span class="block w-full truncate text-[11px] opacity-70">{{
                roomName(s.room_id)
              }}</span>
              @if (c.ownTime) {
                <span class="block text-[10px] opacity-60 tabular-nums"
                  >{{ c.period.start_time }}–{{ c.period.end_time }}</span
                >
              }
            } @else {
              <span class="m-auto text-lg leading-none" aria-hidden="true">+</span>
            }
          </ng-template>
        }

        @if (d.history.length) {
          <ui-card class="mt-4">
            <h2 class="mb-2 text-sm font-semibold text-fg">Versions</h2>
            <ul class="divide-y divide-border text-sm">
              @for (v of d.history; track v.id) {
                <li class="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                  <span class="font-medium text-fg">v{{ v.version }}</span>
                  <ui-badge [tone]="v.status === 'published' ? 'success' : 'neutral'">{{
                    v.status === 'published' ? 'Current' : 'Archived'
                  }}</ui-badge>
                  <span class="text-fg-muted">From {{ v.effective_from | date: 'MMM d, y' }}</span>
                  <span class="text-fg-subtle"
                    >Published {{ v.published_at | date: 'MMM d, y'
                    }}{{ v.published_by_name ? ' by ' + v.published_by_name : '' }}</span
                  >
                </li>
              }
            </ul>
          </ui-card>
        }
      }
    }
  `,
})
export class SectionTimetablePage {
  /** `?section=` */
  readonly section = input<string>();

  protected readonly ctx = inject(TenantContext);
  private readonly auth = inject(AuthService);
  private readonly api = inject(TimetableApi);
  private readonly router = inject(Router);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly tone = subjectTone;
  protected readonly todayDay = new Date(`${todayIso()}T00:00:00Z`).getUTCDay();

  protected readonly lookups = signal<Lookups | null>(null);
  protected readonly data = signal<SectionTimetable | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly editing = signal(false);
  protected readonly working = signal(new Map<string, SlotInput>());
  protected readonly dirty = signal(false);
  protected readonly brush = signal<string | null>(null);
  protected readonly busy = signal<'save' | 'publish' | 'discard' | 'generate' | null>(null);
  protected readonly report = signal<GenerateResult | null>(null);
  private seq = 0;

  protected readonly canEdit = computed(
    () => this.auth.canAny(MANAGE) && !!this.data() && !this.data()!.section.year_closed,
  );
  protected readonly groups = computed(() => {
    const out: { class: string; sections: { id: string; name: string }[] }[] = [];
    for (const s of this.lookups()?.sections ?? []) {
      const g = out.at(-1);
      if (g?.class === s.class_name) g.sections.push(s);
      else out.push({ class: s.class_name, sections: [s] });
    }
    return out;
  });
  /** What the grid shows: the working copy while editing, else the published version. */
  protected readonly shown = computed(() =>
    this.editing() ? this.working() : toInputs(this.data()?.published?.slots ?? []),
  );
  protected readonly counts = computed(() => subjectCounts(this.working().values()));
  protected readonly clashSummary = computed(() => clashText(this.data()?.conflicts ?? []));
  protected readonly missingTotal = computed(() =>
    (this.report()?.unplaced ?? []).reduce((n, u) => n + u.missing, 0),
  );
  protected readonly clashes = computed(() => conflictsByCell(this.data()?.conflicts ?? []));

  constructor() {
    effect(() => {
      const branch = this.ctx.branchId();
      const year = this.ctx.academicYearId();
      untracked(() => {
        this.lookups.set(null);
        if (!branch || !year) return;
        this.api.lookups(branch, year).subscribe({
          next: (l) => this.lookups.set(l),
          error: () => this.lookups.set({ sections: [], staff: [], rooms: [], assignments: [] }),
        });
      });
    });
    effect(() => {
      this.section();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const id = this.section();
    const mine = ++this.seq;
    this.error.set(null);
    this.data.set(null);
    this.editing.set(false);
    this.dirty.set(false);
    this.brush.set(null);
    this.report.set(null);
    if (!id) return;
    try {
      const d = await firstValueFrom(this.api.section(id));
      if (mine !== this.seq) return;
      this.data.set(d);
      if (d.draft && this.auth.canAny(MANAGE) && !d.section.year_closed) this.edit(d);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  private edit(d: SectionTimetable): void {
    this.working.set(toInputs((d.draft ?? d.published)?.slots ?? []));
    this.editing.set(true);
    this.dirty.set(false);
  }

  protected asCell = (c: unknown) => c as WeekCell;
  protected key = (c: WeekCell) => slotKey(c.day, c.period.id);

  protected subjectName(id: string | null): string {
    return this.data()?.subject_load.find((s) => s.subject_id === id)?.subject_name ?? '';
  }
  protected staffName(id: string | null): string {
    return this.lookups()?.staff.find((s) => s.id === id)?.full_name ?? '';
  }
  protected roomName(id: string | null): string {
    return this.lookups()?.rooms.find((r) => r.id === id)?.name ?? '';
  }

  protected cellLabel(c: WeekCell, s: SlotInput | undefined, clash: boolean): string {
    const when = `${c.period.name}`;
    if (!s) return `${when}: empty — add a lesson`;
    return `${when}: ${this.subjectName(s.subject_id) || 'Activity'}${
      s.employee_id ? ', ' + this.staffName(s.employee_id) : ''
    }${clash ? ' — clash' : ''}`;
  }

  protected pickSection(id: string): void {
    void this.router.navigate([], { queryParams: { section: id || null }, replaceUrl: true });
  }

  protected startEdit(): void {
    const d = this.data();
    if (d) this.edit(d);
  }

  protected cancelEdit(): void {
    this.editing.set(false);
    this.dirty.set(false);
    this.brush.set(null);
  }

  protected toggleBrush(b: string): void {
    this.brush.update((cur) => (cur === b ? null : b));
  }

  private teacherFor = (subjectId: string) =>
    assignedTeacher(this.lookups()?.assignments ?? [], this.section()!, subjectId);

  private setCell(k: string, v: SlotInput | null): void {
    this.working.update((m) => {
      const next = new Map(m);
      if (v) next.set(k, v);
      else next.delete(k);
      return next;
    });
    this.dirty.set(true);
  }

  protected clickCell(c: WeekCell): void {
    const k = this.key(c);
    const cur = this.working().get(k);
    const b = this.brush();
    if (b === 'erase') {
      if (cur) this.setCell(k, null);
      return;
    }
    if (b) {
      this.setCell(k, {
        weekday: c.day,
        period_id: c.period.id,
        subject_id: b,
        employee_id:
          cur?.subject_id === b
            ? cur.employee_id
            : (this.teacherFor(b) ?? cur?.employee_id ?? null),
        room_id: cur?.room_id ?? null,
      });
      return;
    }
    const l = this.lookups();
    this.drawer
      .open<CellDrawerResult, CellDrawerData, CellDrawer>(CellDrawer, {
        day: c.day,
        period: c.period,
        value: cur,
        subjects: this.data()!.subject_load,
        staff: l?.staff ?? [],
        rooms: l?.rooms ?? [],
        conflicts: this.dirty() ? [] : (this.clashes().get(k) ?? []),
        teacherFor: this.teacherFor,
      })
      .closed.subscribe((r) => {
        if (r === 'clear') this.setCell(k, null);
        else if (r) this.setCell(k, r);
      });
  }

  protected async saveDraft(): Promise<void> {
    const id = this.section();
    if (!id) return;
    this.busy.set('save');
    try {
      const d = await firstValueFrom(this.api.saveDraft(id, [...this.working().values()]));
      this.data.set(d);
      this.edit(d);
      this.toast.success(
        'Draft saved',
        d.conflicts.length
          ? `${clashText(d.conflicts)} to resolve before publishing`
          : 'No clashes with other sections or teacher limits',
      );
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't save the draft", TIMETABLE_ERRORS[p.code] ?? p.detail);
    } finally {
      this.busy.set(null);
    }
  }

  protected generate(): void {
    const d = this.data();
    if (!d || this.dirty()) return;
    const target = d.subject_load.reduce((n, s) => n + (s.periods_per_week ?? 0), 0);
    this.dialogs
      .open<GenerateMode, GenerateDialogData, GenerateDialog>(GenerateDialog, {
        sectionLabel: `${d.section.class_name} · ${d.section.name}`,
        filled: this.working().size,
        target,
      })
      .closed.subscribe((mode) => mode && void this.doGenerate(mode));
  }

  private async doGenerate(mode: GenerateMode): Promise<void> {
    const id = this.section();
    if (!id) return;
    this.busy.set('generate');
    this.report.set(null);
    try {
      const r = await firstValueFrom(this.api.generate(id, mode));
      this.data.set(r.timetable);
      this.edit(r.timetable);
      this.brush.set(null);
      this.report.set(r);
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't generate the timetable", TIMETABLE_ERRORS[p.code] ?? p.detail);
    } finally {
      this.busy.set(null);
    }
  }

  protected async discard(): Promise<void> {
    const id = this.section();
    if (!id) return;
    const ok = await this.dialogs.confirm({
      title: 'Discard this draft?',
      message: 'Your unpublished changes are deleted. The published timetable stays as it is.',
      confirmText: 'Discard',
      tone: 'danger',
    });
    if (!ok) return;
    this.busy.set('discard');
    try {
      const d = await firstValueFrom(this.api.discardDraft(id));
      this.data.set(d);
      this.cancelEdit();
      this.toast.success('Draft discarded');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't discard the draft", TIMETABLE_ERRORS[p.code] ?? p.detail);
    } finally {
      this.busy.set(null);
    }
  }

  protected publish(): void {
    const d = this.data();
    if (!d?.draft) return;
    this.dialogs
      .open<string, PublishDialogData, PublishDialog>(PublishDialog, {
        version: d.draft.version,
        today: todayIso(),
        min: d.published?.effective_from ?? null,
        sectionLabel: `${d.section.class_name} · ${d.section.name}`,
      })
      .closed.subscribe((date) => date && void this.doPublish(date));
  }

  private async doPublish(date: string): Promise<void> {
    const id = this.section();
    if (!id) return;
    this.busy.set('publish');
    try {
      const d = await firstValueFrom(this.api.publish(id, date));
      this.data.set(d);
      this.cancelEdit();
      this.toast.success(`Version ${d.published?.version} published`, `In effect from ${date}`);
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't publish", TIMETABLE_ERRORS[p.code] ?? p.detail);
    } finally {
      this.busy.set(null);
    }
  }
}
