import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import {
  DialogService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiFormField,
  UiIcon,
  UiInput,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
} from '../../../shared/ui';
import {
  ACTION_LABEL,
  type AggregationOption,
  buildItems,
  type Decision,
  defaultAction,
  fromSuggestion,
  overfull,
  type PromoAction,
  type PromoClass,
  type PromoOverview,
  type PromoStudent,
  type PromoSuggestion,
  tally,
  targetClass,
} from '../data-access/promotion.models';
import { StudentsApi } from '../data-access/students.api';
import { problemMessage } from '../../../core/http/problem';

const RESULTS = ['exams.results.view', 'exams.results.manage'];

/** `/students/promotion` — the year-end wizard: decide per class, then apply in one go. */
@Component({
  selector: 'app-promotion-page',
  imports: [
    FormsModule,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiFormField,
    UiIcon,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Year-end promotion"
      description="Move each class into the next academic year: promote, detain, graduate or record who leaves."
      [breadcrumbs]="[{ label: 'Students', link: '/students' }, { label: 'Promotion' }]"
    />

    <ui-card class="mb-5">
      <div class="grid gap-4 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
        <ui-form-field label="From year" for="pr-from">
          <select uiSelect id="pr-from" [ngModel]="fromId()" (ngModelChange)="setFrom($event)">
            @for (y of fromYears(); track y.id) {
              <option [value]="y.id">{{ y.name }} ({{ y.status }})</option>
            }
          </select>
        </ui-form-field>
        <ui-icon name="arrow-right" class="hidden pb-2.5 text-fg-subtle sm:block" />
        <ui-form-field label="Into year" for="pr-to">
          <select uiSelect id="pr-to" [ngModel]="toId()" (ngModelChange)="setTo($event)">
            @for (y of toYears(); track y.id) {
              <option [value]="y.id">{{ y.name }} ({{ y.status }})</option>
            } @empty {
              <option value="">No later open year</option>
            }
          </select>
        </ui-form-field>
      </div>
    </ui-card>

    @if (!toId()) {
      <ui-card>
        <ui-empty-state
          icon="calendar"
          title="Create next year first"
          description="Students are promoted into a later academic year of this branch that isn't closed. Add it under Settings → Academic years."
        >
          <a uiButton variant="outline" routerLink="/settings">Open settings</a>
        </ui-empty-state>
      </ui-card>
    } @else if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the classes" [description]="err">
          <button uiButton variant="outline" (click)="loadOverview()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!overview()) {
      <div class="grid gap-5 lg:grid-cols-[18rem_1fr]">
        <ui-card><ui-skeleton class="h-80 w-full" /></ui-card>
        <ui-card><ui-skeleton class="h-80 w-full" /></ui-card>
      </div>
    } @else if (!overview()!.classes.length) {
      <ui-card>
        <ui-empty-state
          icon="school"
          title="No classes"
          description="Add classes in Academics first."
        />
      </ui-card>
    } @else {
      <div class="grid items-start gap-5 lg:grid-cols-[18rem_1fr]">
        <ui-card flush>
          <h2 class="px-4 pt-4 pb-2 text-sm font-semibold text-fg">Classes</h2>
          <ul aria-label="Classes">
            @for (c of overview()!.classes; track c.id) {
              <li>
                <button
                  type="button"
                  class="flex w-full items-center gap-3 border-t border-border px-4 py-2.5 text-left text-sm hover:bg-surface-2"
                  [class.bg-primary-50]="c.id === classId()"
                  [attr.aria-current]="c.id === classId() ? 'true' : null"
                  (click)="pickClass(c.id)"
                >
                  <span class="flex-1 font-medium text-fg">{{ c.name }}</span>
                  @if (c.active === 0 && c.done > 0) {
                    <ui-badge tone="success">Done</ui-badge>
                  } @else if (c.active === 0) {
                    <span class="text-xs text-fg-subtle">No students</span>
                  } @else {
                    <span class="text-xs text-fg-muted tabular-nums">{{ c.active }} to decide</span>
                  }
                </button>
              </li>
            }
          </ul>
        </ui-card>

        @if (cls(); as c) {
          <ui-card flush>
            <div class="flex flex-wrap items-center gap-3 px-4 pt-4 pb-3">
              <div class="flex-1">
                <h2 class="text-sm font-semibold text-fg">{{ c.name }}</h2>
                <p class="text-xs text-fg-muted">
                  @if (c.next_class_id) {
                    Promote into {{ className(c.next_class_id) }} · detain stays in {{ c.name }}
                  } @else {
                    Last class: students graduate
                  }
                </p>
              </div>
              @if (canResults && aggregations().length) {
                <select
                  uiSelect
                  class="w-56"
                  aria-label="Use exam results"
                  [ngModel]="aggregationId()"
                  (ngModelChange)="useResults($event)"
                >
                  <option value="">Don't use exam results</option>
                  @for (a of aggregations(); track a.id) {
                    <option [value]="a.id">Suggest from {{ a.name }}</option>
                  }
                </select>
              }
            </div>

            @if (rosterError(); as err) {
              <ui-empty-state
                icon="circle-alert"
                title="Couldn't load students"
                [description]="err"
              >
                <button uiButton variant="outline" (click)="loadRoster()">Try again</button>
              </ui-empty-state>
            } @else if (!roster()) {
              <div class="px-4 pb-4"><ui-skeleton class="h-60 w-full" /></div>
            } @else if (!roster()!.length) {
              <ui-empty-state
                icon="circle-check"
                title="Nobody left to decide"
                description="Every student of this class has been promoted, detained, graduated or has left."
              />
            } @else {
              <div
                class="flex flex-wrap items-end gap-3 border-y border-border bg-surface-2 px-4 py-3"
              >
                <ui-form-field label="Set everyone to" for="pr-all" class="w-44">
                  <select uiSelect id="pr-all" #all (change)="setAll($any(all.value))">
                    <option value="" selected>—</option>
                    @for (a of actionsFor(c); track a) {
                      <option [value]="a">{{ actionLabel[a] }}</option>
                    }
                  </select>
                </ui-form-field>
                @if (sectionsFor(c, 'promote').length) {
                  <ui-form-field label="Promoted students' section" for="pr-sec" class="w-52">
                    <select uiSelect id="pr-sec" #sec (change)="setSectionAll(sec.value || null)">
                      <option value="" selected>—</option>
                      @for (s of sectionsFor(c, 'promote'); track s.id) {
                        <option [value]="s.id">{{ s.name }} ({{ seats(s) }})</option>
                      }
                    </select>
                  </ui-form-field>
                }
              </div>
              <div class="overflow-x-auto">
                <table class="w-full text-sm">
                  <thead class="text-left text-xs text-fg-muted">
                    <tr class="border-b border-border">
                      <th scope="col" class="px-4 py-2 font-medium">Student</th>
                      @if (suggestions()) {
                        <th scope="col" class="hidden px-3 py-2 font-medium md:table-cell">
                          Result
                        </th>
                      }
                      <th scope="col" class="px-3 py-2 font-medium">Decision</th>
                      <th scope="col" class="px-4 py-2 font-medium">Section next year</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (r of roster(); track r.enrollment_id) {
                      @let d = decisions()[r.enrollment_id];
                      <tr class="border-b border-border last:border-0">
                        <th scope="row" class="px-4 py-2 text-left font-normal">
                          <span class="block font-medium text-fg">{{ r.full_name }}</span>
                          <span class="block text-xs text-fg-muted"
                            >{{ r.admission_no }}{{ r.section_name ? ' · ' + r.section_name : ''
                            }}{{ r.roll_no ? ' · roll ' + r.roll_no : '' }}</span
                          >
                        </th>
                        @if (suggestions(); as sg) {
                          <td class="hidden px-3 py-2 md:table-cell">
                            @if (sg[r.enrollment_id]; as s) {
                              <ui-badge
                                [tone]="
                                  s.suggestion === 'detain'
                                    ? 'danger'
                                    : s.suggestion === 'review'
                                      ? 'warning'
                                      : 'success'
                                "
                                >{{ s.result }}</ui-badge
                              >
                            } @else {
                              <span class="text-xs text-fg-subtle">No result</span>
                            }
                          </td>
                        }
                        @if (r.already_placed) {
                          <td class="px-3 py-2 text-xs text-fg-muted" colspan="2">
                            Already in {{ r.placed_in }} next year
                          </td>
                        } @else {
                          <td class="px-3 py-2">
                            <select
                              uiSelect
                              class="w-40"
                              [attr.aria-label]="'Decision for ' + r.full_name"
                              [ngModel]="d.action"
                              (ngModelChange)="setAction(r.enrollment_id, $event)"
                            >
                              @for (a of actionsFor(c); track a) {
                                <option [value]="a">{{ actionLabel[a] }}</option>
                              }
                            </select>
                          </td>
                          <td class="px-4 py-2">
                            @if (target(c, d.action)) {
                              <select
                                uiSelect
                                class="w-44"
                                [attr.aria-label]="'Section for ' + r.full_name"
                                [ngModel]="d.sectionId ?? ''"
                                (ngModelChange)="setSection(r.enrollment_id, $event || null)"
                              >
                                <option value="">Decide later</option>
                                @for (s of sectionsFor(c, d.action); track s.id) {
                                  <option [value]="s.id">{{ s.name }} ({{ seats(s) }})</option>
                                }
                              </select>
                            } @else {
                              <span class="text-xs text-fg-subtle">—</span>
                            }
                          </td>
                        }
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              <div class="flex flex-col gap-3 border-t border-border px-4 py-3">
                @if (counts().leave) {
                  <ui-form-field
                    label="Reason for leaving"
                    for="pr-reason"
                    hint="Saved on each leaving student's record."
                  >
                    <input
                      uiInput
                      id="pr-reason"
                      maxlength="500"
                      [ngModel]="reason()"
                      (ngModelChange)="reason.set($event)"
                    />
                  </ui-form-field>
                }
                @if (full().length) {
                  <p role="alert" class="text-sm text-danger">
                    Not enough seats in {{ fullNames() }}; pick another section or raise its
                    capacity.
                  </p>
                }
                <div class="flex flex-wrap items-center gap-3">
                  <p class="flex-1 text-sm text-fg-muted">{{ summary() }}</p>
                  <button
                    uiButton
                    [loading]="applying()"
                    [disabled]="!items().length || full().length > 0"
                    (click)="apply()"
                  >
                    Apply to {{ items().length }}
                    {{ items().length === 1 ? 'student' : 'students' }}
                  </button>
                </div>
              </div>
            }
          </ui-card>
        }
      </div>
    }
  `,
})
export class PromotionPage {
  private readonly api = inject(StudentsApi);
  private readonly ctx = inject(TenantContext);
  private readonly toast = inject(ToastService);
  private readonly dialogs = inject(DialogService);
  protected readonly canResults = inject(AuthService).canAny(RESULTS);
  protected readonly actionLabel = ACTION_LABEL;

  protected readonly fromYears = computed(() =>
    this.ctx.yearsForBranch().filter((y) => y.status !== 'planned'),
  );
  protected readonly fromId = signal<string>('');
  protected readonly toYears = computed(() => {
    const from = this.ctx.yearsForBranch().find((y) => y.id === this.fromId());
    return this.ctx
      .yearsForBranch()
      .filter(
        (y) => y.status !== 'closed' && !!from && (y.start_date ?? '') > (from.start_date ?? ''),
      )
      .sort((a, b) => (a.start_date ?? '').localeCompare(b.start_date ?? ''));
  });
  protected readonly toId = signal<string>('');
  protected readonly overview = signal<PromoOverview | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly classId = signal<string | null>(null);
  protected readonly cls = computed(
    () => this.overview()?.classes.find((c) => c.id === this.classId()) ?? null,
  );
  protected readonly roster = signal<PromoStudent[] | null>(null);
  protected readonly rosterError = signal<string | null>(null);
  protected readonly decisions = signal<Record<string, Decision>>({});
  protected readonly aggregations = signal<AggregationOption[]>([]);
  protected readonly aggregationId = signal('');
  protected readonly suggestions = signal<Record<string, PromoSuggestion> | null>(null);
  protected readonly reason = signal('');
  protected readonly applying = signal(false);
  private seq = 0;
  private rosterSeq = 0;
  private rosterLoading = false;

  protected readonly items = computed(() => {
    const c = this.cls();
    return c && this.roster() ? buildItems(c, this.roster()!, this.decisions()) : [];
  });
  protected readonly counts = computed(() => tally(this.items()));
  protected readonly full = computed(() => overfull(this.overview()?.sections ?? [], this.items()));
  protected readonly fullNames = computed(() =>
    this.full()
      .map((s) => `${this.className(s.class_id)} ${s.name}`)
      .join(', '),
  );
  protected readonly summary = computed(() => {
    const t = this.counts();
    const parts = (Object.keys(t) as PromoAction[])
      .filter((k) => t[k])
      .map((k) => `${t[k]} ${ACTION_LABEL[k].toLowerCase()}`);
    return parts.length ? parts.join(' · ') : 'Nothing to apply.';
  });

  constructor() {
    effect(() => {
      const years = this.fromYears();
      untracked(() => {
        // A refreshed year list must not reset a wizard already on a valid year.
        if (years.some((y) => y.id === this.fromId())) return;
        const active = years.find((y) => y.status === 'active') ?? years[0];
        this.setFrom(active?.id ?? '');
      });
    });
  }

  protected className(id: string): string {
    return this.overview()?.classes.find((c) => c.id === id)?.name ?? '';
  }

  protected setFrom(id: string): void {
    this.fromId.set(id);
    this.toId.set(this.toYears()[0]?.id ?? '');
    this.classId.set(null);
    void this.loadOverview();
  }

  protected setTo(id: string): void {
    this.toId.set(id);
    void this.loadOverview();
  }

  async loadOverview(): Promise<void> {
    const mine = ++this.seq;
    this.overview.set(null);
    this.error.set(null);
    // Drop any roster load for the previous years.
    this.rosterSeq++;
    this.rosterLoading = false;
    this.roster.set(null);
    if (!this.fromId() || !this.toId()) return;
    try {
      const ov = await firstValueFrom(this.api.promotionOverview(this.fromId(), this.toId()));
      if (mine !== this.seq) return;
      this.overview.set(ov);
      const keep = ov.classes.find((c) => c.id === this.classId());
      this.pickClass((keep ?? ov.classes.find((c) => c.active > 0) ?? ov.classes[0])?.id ?? null);
      if (this.canResults) {
        firstValueFrom(this.api.aggregations(this.ctx.branchId()!, this.fromId()))
          .then((a) => mine === this.seq && this.aggregations.set(a))
          .catch(() => this.aggregations.set([]));
      }
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected pickClass(id: string | null): void {
    // Re-picking the open class keeps its roster and the decisions made so far.
    if (id === this.classId() && (this.roster() || this.rosterLoading)) return;
    if (id !== this.classId()) {
      this.aggregationId.set('');
      this.suggestions.set(null);
    }
    this.classId.set(id);
    void this.loadRoster();
  }

  async loadRoster(): Promise<void> {
    const c = this.cls();
    const mine = ++this.rosterSeq;
    this.roster.set(null);
    this.rosterError.set(null);
    if (!c) return;
    this.rosterLoading = true;
    try {
      const rows = await firstValueFrom(this.api.promotionRoster(this.fromId(), this.toId(), c.id));
      if (mine !== this.rosterSeq) return;
      const d: Record<string, Decision> = {};
      for (const r of rows) d[r.enrollment_id] = { action: defaultAction(c), sectionId: null };
      this.decisions.set(d);
      this.roster.set(rows);
      if (this.suggestions()) this.applySuggestions();
    } catch (e) {
      if (mine === this.rosterSeq)
        this.rosterError.set(toProblem(e).detail ?? 'Something went wrong.');
    } finally {
      if (mine === this.rosterSeq) this.rosterLoading = false;
    }
  }

  protected actionsFor(c: PromoClass): PromoAction[] {
    return c.next_class_id ? ['promote', 'detain', 'leave'] : ['graduate', 'detain', 'leave'];
  }

  protected target(c: PromoClass, a: PromoAction): string | null {
    return targetClass(c, a);
  }

  protected sectionsFor(c: PromoClass, a: PromoAction) {
    const klass = targetClass(c, a);
    return (this.overview()?.sections ?? []).filter((s) => s.class_id === klass);
  }

  protected seats(s: { capacity: number | null; enrolled: number }): string {
    return s.capacity == null
      ? `${s.enrolled} placed`
      : `${Math.max(0, s.capacity - s.enrolled)} free`;
  }

  protected setAction(id: string, action: PromoAction): void {
    this.decisions.update((d) => ({ ...d, [id]: { action, sectionId: null } }));
  }

  protected setSection(id: string, sectionId: string | null): void {
    this.decisions.update((d) => ({ ...d, [id]: { ...d[id], sectionId } }));
  }

  protected setAll(action: PromoAction | ''): void {
    if (!action) return;
    this.decisions.update((d) =>
      Object.fromEntries(Object.keys(d).map((k) => [k, { action, sectionId: null }])),
    );
  }

  protected setSectionAll(sectionId: string | null): void {
    this.decisions.update((d) =>
      Object.fromEntries(
        Object.entries(d).map(([k, v]) => [k, v.action === 'promote' ? { ...v, sectionId } : v]),
      ),
    );
  }

  protected async useResults(id: string): Promise<void> {
    this.aggregationId.set(id);
    if (!id) {
      this.suggestions.set(null);
      return;
    }
    try {
      const list = await firstValueFrom(this.api.promotionSuggestions(id));
      this.suggestions.set(Object.fromEntries(list.map((s) => [s.enrollment_id, s])));
      this.applySuggestions();
    } catch (e) {
      this.aggregationId.set('');
      this.toast.error("Couldn't load the results", toProblem(e).detail);
    }
  }

  private applySuggestions(): void {
    const c = this.cls();
    const sg = this.suggestions();
    if (!c || !sg) return;
    this.decisions.update((d) =>
      Object.fromEntries(
        Object.entries(d).map(([k, v]) => [
          k,
          sg[k] ? { action: fromSuggestion(c, sg[k].suggestion), sectionId: null } : v,
        ]),
      ),
    );
  }

  protected async apply(): Promise<void> {
    const c = this.cls()!;
    const items = this.items();
    const ok = await this.dialogs.confirm({
      title: `Apply decisions for ${c.name}?`,
      message: `${this.summary()}. Students move into ${this.overview()!.to_year.name}; this can't be undone from here.`,
      confirmText: 'Apply',
    });
    if (!ok) return;
    this.applying.set(true);
    try {
      const res = await firstValueFrom(
        this.api.applyPromotion({
          from_year_id: this.fromId(),
          to_year_id: this.toId(),
          leave_reason: this.reason().trim() || null,
          items,
        }),
      );
      const done = res.promoted + res.detained + res.graduated + res.left;
      this.toast.success(`${c.name}: ${done} ${done === 1 ? 'student' : 'students'} moved on`);
      this.reason.set('');
      await this.loadOverview();
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't apply", problemMessage(p));
    } finally {
      this.applying.set(false);
    }
  }
}
