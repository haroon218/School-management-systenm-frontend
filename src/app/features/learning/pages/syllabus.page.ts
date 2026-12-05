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
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import {
  DialogService,
  DrawerService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
} from '../../../shared/ui';
import { LearningNav } from '../components/learning-nav';
import { UnitDrawer, type UnitFormData } from '../components/unit.drawer';
import { PlansApi } from '../data-access/plans.api';
import {
  PLAN_ERRORS,
  UNIT_STATUS,
  type Coverage,
  type Syllabus,
  type SyllabusUnit,
} from '../data-access/plans.models';

/** `/learning/syllabus/:classId/:subjectId` — a class subject's units and topics, with a section's coverage. */
@Component({
  selector: 'app-syllabus-page',
  imports: [
    DatePipe,
    FormsModule,
    LearningNav,
    NgTemplateOutlet,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      [title]="s() ? s()!.subject_name + ' · ' + s()!.class_name : 'Syllabus'"
      description="Units and topics for the year. A topic is covered once a lesson on it is marked done."
      [breadcrumbs]="[
        { label: 'Learning', link: '/learning' },
        { label: 'Syllabus', link: '/learning/syllabus' },
        { label: s()?.subject_name ?? '…' },
      ]"
    >
      @if (s()?.editable) {
        <button uiButton icon="plus" (click)="addUnit()">Add unit</button>
      }
    </ui-page-header>
    <app-learning-nav />

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <select
        uiSelect
        class="sm:w-56!"
        aria-label="Section"
        [ngModel]="section() ?? ''"
        (ngModelChange)="pickSection($event)"
      >
        <option value="">Syllabus only</option>
        @for (c of sections(); track c.section_id) {
          <option [value]="c.section_id">
            Coverage in {{ c.class_name }} {{ c.section_name }}
          </option>
        }
      </select>
      @if (s(); as sy) {
        <p class="text-sm text-fg-muted" data-testid="syllabus-summary">
          @if (sy.section_id) {
            {{ sy.covered_count }} of {{ sy.topic_count }} topics covered ({{ sy.percent }}%) ·
            {{ sy.done_periods }} of {{ sy.planned_periods }} periods
          } @else {
            {{ sy.topic_count }} topics · {{ sy.planned_periods }} planned periods
          }
        </p>
      }
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the syllabus" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (s() === null) {
      <ui-card
        ><div class="flex flex-col gap-2">
          @for (i of [1, 2, 3]; track i) {
            <ui-skeleton class="h-12" />
          }</div
      ></ui-card>
    } @else if (!s()!.units.length) {
      <ui-card>
        <ui-empty-state
          icon="book-open"
          title="No syllabus yet"
          description="Add the units and topics to be taught this year, or copy last year’s."
        >
          @if (s()!.editable) {
            <div class="flex gap-2">
              <button uiButton variant="outline" icon="copy" [loading]="copying()" (click)="copy()">
                Copy from last year
              </button>
              <button uiButton icon="plus" (click)="addUnit()">Add unit</button>
            </div>
          }
        </ui-empty-state>
      </ui-card>
    } @else {
      <div class="flex flex-col gap-3">
        @for (u of s()!.units; track u.id; let first = $first, last = $last) {
          <ui-card flush [attr.data-testid]="'unit-' + u.title">
            <ng-container
              *ngTemplateOutlet="row; context: { $implicit: u, first, last, topic: false }"
            />
            @if (u.topics.length) {
              <ul class="divide-y divide-border border-t border-border">
                @for (t of u.topics; track t.id; let tf = $first, tl = $last) {
                  <li class="pl-6" [attr.data-testid]="'topic-' + t.title">
                    <ng-container
                      *ngTemplateOutlet="
                        row;
                        context: { $implicit: t, first: tf, last: tl, topic: true }
                      "
                    />
                  </li>
                }
              </ul>
            }
          </ui-card>
        }
      </div>
    }

    <ng-template #row let-u let-first="first" let-last="last" let-topic="topic">
      <div class="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div class="min-w-0">
          <p [class]="topic ? 'text-sm text-fg' : 'font-medium text-fg'">{{ u.title }}</p>
          <p class="text-xs text-fg-muted">
            {{
              u.planned_periods !== null
                ? u.planned_periods + ' periods planned'
                : 'No period estimate'
            }}
            @if (s()!.section_id && u.done_periods) {
              · {{ u.done_periods }} taught
            }
            @if (u.last_done) {
              · last {{ u.last_done | date: 'd MMM' }}
            }
          </p>
        </div>
        <div class="flex items-center gap-1">
          @if (badge(u); as b) {
            <ui-badge [tone]="b.tone" class="mr-1">{{ b.label }}</ui-badge>
          }
          @if (s()!.editable) {
            <button
              uiButton
              variant="ghost"
              size="sm"
              [attr.aria-label]="'Move ' + u.title + ' up'"
              [disabled]="first"
              (click)="move(u, -1)"
              icon="arrow-up"
            ></button>
            <button
              uiButton
              variant="ghost"
              size="sm"
              [attr.aria-label]="'Move ' + u.title + ' down'"
              [disabled]="last"
              (click)="move(u, 1)"
              icon="arrow-down"
            ></button>
            @if (!topic) {
              <button uiButton variant="ghost" size="sm" (click)="addTopic(u)">Add topic</button>
            }
            <button uiButton variant="ghost" size="sm" (click)="rename(u)">Edit</button>
            <button uiButton variant="ghost" size="sm" (click)="remove(u)">Delete</button>
          }
        </div>
      </div>
    </ng-template>
  `,
})
export class SyllabusPage {
  readonly classId = input.required<string>();
  readonly subjectId = input.required<string>();
  /** ?section= — show that section's coverage. */
  readonly section = input<string | undefined>();
  private readonly api = inject(PlansApi);
  private readonly router = inject(Router);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected badge(u: SyllabusUnit) {
    return u.status ? UNIT_STATUS[u.status] : null;
  }
  protected readonly s = signal<Syllabus | null>(null);
  protected readonly coverage = signal<Coverage[]>([]);
  protected readonly sections = computed(() => this.coverage());
  protected readonly copying = signal(false);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  constructor() {
    effect(() => {
      const [c, j] = [this.classId(), this.subjectId()];
      this.section();
      untracked(() => {
        void this.load();
        firstValueFrom(this.api.coverage({ class_id: c, subject_id: j })).then(
          (r) => this.coverage.set(r),
          () => undefined,
        );
      });
    });
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    try {
      const s = await firstValueFrom(
        this.api.syllabus(this.classId(), this.subjectId(), this.section() || undefined),
      );
      if (mine === this.seq) this.s.set(s);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected pickSection(id: string): void {
    void this.router.navigate([], { queryParams: { section: id || null }, replaceUrl: true });
  }

  private openUnit(
    heading: string,
    unit: SyllabusUnit | undefined,
    save: UnitFormData['save'],
  ): void {
    this.drawer
      .open<SyllabusUnit, UnitFormData, UnitDrawer>(UnitDrawer, { heading, unit, save })
      .closed.subscribe((r) => {
        if (!r) return;
        this.toast.success(unit ? 'Saved' : 'Added');
        void this.load();
      });
  }

  protected addUnit(): void {
    this.openUnit('Add unit', undefined, (title, planned_periods) =>
      firstValueFrom(
        this.api.addUnit({
          class_id: this.classId(),
          subject_id: this.subjectId(),
          title,
          planned_periods,
        }),
      ),
    );
  }

  protected addTopic(parent: SyllabusUnit): void {
    this.openUnit(`Add a topic to “${parent.title}”`, undefined, (title, planned_periods) =>
      firstValueFrom(
        this.api.addUnit({
          class_id: this.classId(),
          subject_id: this.subjectId(),
          parent_id: parent.id,
          title,
          planned_periods,
        }),
      ),
    );
  }

  protected rename(u: SyllabusUnit): void {
    this.openUnit(u.parent_id ? 'Edit topic' : 'Edit unit', u, (title, periods) =>
      firstValueFrom(this.api.updateUnit(u.id, title, periods)),
    );
  }

  protected async move(u: SyllabusUnit, by: -1 | 1): Promise<void> {
    const s = this.s();
    if (!s) return;
    try {
      await firstValueFrom(this.api.moveUnit(s, u, by));
      void this.load();
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t move it', PLAN_ERRORS[p.code] ?? p.detail);
    }
  }

  protected async remove(u: SyllabusUnit): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `Delete “${u.title}”?`,
      message: u.topics.length
        ? 'Its topics are deleted too.'
        : 'It will be removed from the syllabus.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.removeUnit(u.id));
      this.toast.success('Deleted');
      void this.load();
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t delete', PLAN_ERRORS[p.code] ?? p.detail);
    }
  }

  protected async copy(): Promise<void> {
    this.copying.set(true);
    try {
      this.s.set(await firstValueFrom(this.api.copy(this.classId(), this.subjectId())));
      this.toast.success('Copied last year’s syllabus');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t copy', PLAN_ERRORS[p.code] ?? p.detail);
    } finally {
      this.copying.set(false);
    }
  }
}
