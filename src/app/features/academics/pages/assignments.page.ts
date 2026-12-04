import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import {
  ToastService,
  UiButton,
  UiCard,
  UiCardHeader,
  UiEmptyState,
  UiIcon,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
  UiSpinner,
} from '../../../shared/ui';
import { AcademicsNav } from '../components/academics-nav';
import { ACADEMICS_ERRORS } from '../data-access/academics.models';
import { AssignmentsStore } from '../data-access/assignments.store';

/** /academics/assignments — a teacher for every subject of a section, and each teacher's load. */
@Component({
  selector: 'app-assignments-page',
  imports: [
    AcademicsNav,
    UiButton,
    UiCard,
    UiCardHeader,
    UiEmptyState,
    UiIcon,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
    UiSpinner,
  ],
  providers: [AssignmentsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Academics"
      [description]="
        'Subject teachers for ' +
        (ctx.academicYear()?.name ?? 'the year') +
        ' at ' +
        (ctx.branch()?.name ?? 'this branch') +
        '.'
      "
      [breadcrumbs]="[{ label: 'Academics', link: '/academics' }, { label: 'Teacher assignments' }]"
    />
    <app-academics-nav />

    @if (store.error() && !store.sections().length) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load assignments"
          [description]="store.error()!"
        >
          <button uiButton variant="outline" (click)="store.loadAll()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (store.loading() && !store.sections().length) {
      <div class="grid gap-4 lg:grid-cols-[13rem_1fr_18rem]">
        <ui-skeleton class="h-64" />
        <ui-skeleton class="h-80" />
        <ui-skeleton class="h-64" />
      </div>
    } @else if (!store.sections().length) {
      <ui-card>
        <ui-empty-state
          icon="users"
          [title]="'No sections in ' + (ctx.academicYear()?.name ?? 'this year')"
          description="Add sections under Classes & sections, then assign their teachers here."
        />
      </ui-card>
    } @else {
      @if (store.readOnly()) {
        <div
          class="mb-4 flex gap-2 rounded-lg bg-info-soft px-4 py-3 text-sm text-info"
          role="status"
        >
          <ui-icon name="info" [size]="16" class="mt-0.5 shrink-0" />
          {{ ctx.academicYear()?.name }} is closed, so assignments are read-only.
        </div>
      } @else if (store.teachersError()) {
        <div
          class="mb-4 flex gap-2 rounded-lg bg-warning-soft px-4 py-3 text-sm text-warning"
          role="status"
        >
          <ui-icon name="warning" [size]="16" class="mt-0.5 shrink-0" />
          Picking teachers needs access to the staff directory. Ask an admin for “View employees”.
        </div>
      } @else if (!store.teachers().length) {
        <div
          class="mb-4 flex gap-2 rounded-lg bg-warning-soft px-4 py-3 text-sm text-warning"
          role="status"
        >
          <ui-icon name="warning" [size]="16" class="mt-0.5 shrink-0" />
          No active teaching staff at this branch yet. Add teachers under Staff first.
        </div>
      }

      <div class="grid gap-4 lg:grid-cols-[13rem_1fr] xl:grid-cols-[13rem_1fr_18rem]">
        <div>
          <select
            uiSelect
            class="lg:hidden"
            aria-label="Section"
            (change)="store.selectSection($any($event.target).value)"
          >
            @for (g of store.groups(); track g.cls.id) {
              <optgroup [label]="g.cls.name">
                @for (s of g.sections; track s.id) {
                  <option [value]="s.id" [selected]="s.id === store.sectionId()">
                    {{ g.cls.name }} {{ s.name }}
                  </option>
                }
              </optgroup>
            }
          </select>
          <nav
            aria-label="Sections"
            class="hidden max-h-[70vh] flex-col gap-3 overflow-y-auto lg:flex"
          >
            @for (g of store.groups(); track g.cls.id) {
              <div>
                <p class="px-3 pb-1 text-xs font-medium text-fg-subtle">{{ g.cls.name }}</p>
                @for (s of g.sections; track s.id) {
                  <button
                    type="button"
                    class="flex w-full items-center justify-between rounded-md px-3 py-1.5 text-left text-sm transition"
                    [class]="
                      s.id === store.sectionId()
                        ? 'bg-primary-50 font-medium text-primary-700 dark:bg-primary-900/40 dark:text-primary-200'
                        : 'text-fg-muted hover:bg-surface-2 hover:text-fg'
                    "
                    [attr.aria-current]="s.id === store.sectionId() ? 'true' : null"
                    (click)="store.selectSection(s.id)"
                  >
                    Section {{ s.name }}
                    <span class="text-xs tabular-nums text-fg-subtle">{{ s.assigned }}</span>
                  </button>
                }
              </div>
            }
          </nav>
        </div>

        <ui-card flush class="min-w-0">
          <ui-card-header
            class="px-5 pt-5"
            [title]="(store.section()?.class_name ?? '') + ' ' + (store.section()?.name ?? '')"
            [subtitle]="
              assignedCount() + ' of ' + store.subjects().length + ' subjects have a teacher'
            "
          />
          @if (store.loadingSection()) {
            <div class="space-y-2 p-5">
              @for (i of [1, 2, 3, 4]; track i) {
                <ui-skeleton class="h-9" />
              }
            </div>
          } @else if (!store.subjects().length) {
            <ui-empty-state
              icon="book-open"
              title="No subjects for this class"
              description="Add subjects to the class under Curriculum first."
            />
          } @else {
            <ul class="divide-y divide-border">
              @for (cs of store.subjects(); track cs.subject_id) {
                @let a = store.current().get(cs.subject_id);
                <li class="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center">
                  <div class="min-w-0 flex-1">
                    <p class="font-medium text-fg">{{ cs.subject_name }}</p>
                    <p class="text-xs text-fg-muted">
                      {{ cs.subject_code
                      }}{{ cs.periods_per_week ? ' · ' + cs.periods_per_week + ' periods/wk' : ''
                      }}{{ cs.is_optional ? ' · optional' : '' }}
                    </p>
                  </div>
                  <div class="flex items-center gap-2">
                    @if (store.busy() === cs.subject_id) {
                      <ui-spinner [size]="16" />
                    } @else if (!a) {
                      <ui-icon name="warning" [size]="16" class="text-warning" aria-hidden="true" />
                    }
                    <select
                      uiSelect
                      class="sm:w-60!"
                      [attr.aria-label]="'Teacher for ' + cs.subject_name"
                      [disabled]="!canPick() || store.busy() !== null"
                      (change)="pick(cs.subject_id, cs.subject_name, $any($event.target))"
                    >
                      <option value="" [selected]="!a">Not assigned</option>
                      @if (a && !teacherIds().has(a.employee_id)) {
                        <option [value]="a.employee_id" selected>{{ a.employee_name }}</option>
                      }
                      @for (t of store.teachers(); track t.id) {
                        <option [value]="t.id" [selected]="t.id === a?.employee_id">
                          {{ t.full_name }} · {{ loadOf(t.id) }}
                        </option>
                      }
                    </select>
                  </div>
                </li>
              }
            </ul>
          }
        </ui-card>

        <ui-card class="lg:col-span-2 xl:col-span-1">
          <ui-card-header
            title="Teacher load"
            [subtitle]="'Subjects taught in ' + (ctx.academicYear()?.name ?? 'the year')"
          />
          @if (!store.load().length) {
            <p class="text-sm text-fg-subtle">No assignments yet.</p>
          } @else {
            <ul class="space-y-3">
              @for (t of store.load(); track t.employee_id) {
                <li>
                  <div class="flex justify-between text-sm">
                    <span class="truncate text-fg">{{ t.name }}</span>
                    <span class="shrink-0 text-fg-muted tabular-nums"
                      >{{ t.subjects }} · {{ t.sections }} sec</span
                    >
                  </div>
                  <div
                    class="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-3"
                    aria-hidden="true"
                  >
                    <div
                      class="h-full rounded-full bg-primary-500"
                      [style.width.%]="(t.subjects / maxLoad()) * 100"
                    ></div>
                  </div>
                </li>
              }
            </ul>
          }
        </ui-card>
      </div>
    }
  `,
})
export class AssignmentsPage {
  protected readonly store = inject(AssignmentsStore);
  protected readonly ctx = inject(TenantContext);
  private readonly toast = inject(ToastService);

  protected readonly canPick = computed(
    () => !this.store.readOnly() && !this.store.teachersError() && this.store.teachers().length > 0,
  );
  protected readonly teacherIds = computed(() => new Set(this.store.teachers().map((t) => t.id)));
  protected readonly assignedCount = computed(
    () => this.store.subjects().filter((s) => this.store.current().has(s.subject_id)).length,
  );
  protected readonly maxLoad = computed(() =>
    Math.max(1, ...this.store.load().map((t) => t.subjects)),
  );
  private readonly loadMap = computed(
    () => new Map(this.store.load().map((t) => [t.employee_id, t.subjects])),
  );

  protected loadOf(id: string): string {
    const n = this.loadMap().get(id) ?? 0;
    return n === 1 ? '1 subject' : `${n} subjects`;
  }

  protected async pick(
    subjectId: string,
    subjectName: string,
    select: HTMLSelectElement,
  ): Promise<void> {
    const prev = this.store.current().get(subjectId)?.employee_id ?? '';
    const next = select.value || null;
    try {
      await this.store.setTeacher(subjectId, next);
      this.toast.success(
        next ? `${subjectName} teacher assigned` : `${subjectName} teacher removed`,
      );
    } catch (e) {
      select.value = this.store.current().get(subjectId)?.employee_id ?? prev;
      const p = toProblem(e);
      this.toast.error(ACADEMICS_ERRORS[p.code] ?? p.detail ?? 'Could not assign the teacher.');
    }
  }
}
