import { CdkMenuTrigger } from '@angular/cdk/menu';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { AuthService } from '../../../core/auth/auth.service';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  DialogService,
  DrawerService,
  ToastService,
  UiButton,
  UiCard,
  UiEmptyState,
  UiIcon,
  UiMenu,
  UiMenuItem,
  UiMenuSeparator,
  UiPageHeader,
  UiSkeleton,
} from '../../../shared/ui';
import { AcademicsNav } from '../components/academics-nav';
import { ClassDrawer, type ClassDrawerData } from '../components/class.drawer';
import { CloneDrawer, type CloneDrawerData } from '../components/clone.drawer';
import { SectionDrawer, type SectionDrawerData } from '../components/section.drawer';
import {
  ACADEMICS_ERRORS,
  type CloneResult,
  type SchoolClass,
  type Section,
} from '../data-access/academics.models';
import { StructureStore } from '../data-access/structure.store';

/** Next unused single letter (A, B, C …) for a new section. */
export function nextSectionName(taken: string[]): string {
  const used = new Set(taken.map((t) => t.toUpperCase()));
  for (let i = 0; i < 26; i++) {
    const n = String.fromCharCode(65 + i);
    if (!used.has(n)) return n;
  }
  return '';
}

/** /academics/classes — classes of the switcher branch with their sections in the switcher year. */
@Component({
  selector: 'app-classes-page',
  imports: [
    AcademicsNav,
    CdkMenuTrigger,
    HasPermissionDirective,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiMenu,
    UiMenuItem,
    UiMenuSeparator,
    UiPageHeader,
    UiSkeleton,
  ],
  providers: [StructureStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Academics"
      [description]="
        (ctx.branch()?.name ?? '') + ' · ' + (ctx.academicYear()?.name ?? 'No academic year')
      "
      [breadcrumbs]="[{ label: 'Academics' }, { label: 'Classes & sections' }]"
    >
      @if (canManage()) {
        @if (canClone()) {
          <button uiButton variant="outline" icon="copy" (click)="openClone()">
            Copy from a year
          </button>
        }
        <button uiButton icon="plus" (click)="editClass(null)">Add class</button>
      }
    </ui-page-header>
    <app-academics-nav />

    @if (store.readOnly()) {
      <div
        class="mb-4 flex gap-2 rounded-lg bg-info-soft px-4 py-3 text-sm text-info"
        role="status"
      >
        <ui-icon name="info" [size]="16" class="mt-0.5 shrink-0" />
        {{ ctx.academicYear()?.name }} is closed, so its sections are read-only.
      </div>
    }

    @if (store.error()) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load classes"
          [description]="store.error()!"
        >
          <button uiButton variant="outline" (click)="store.load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (store.loading() && !store.classes().length) {
      <ui-card flush>
        @for (i of [1, 2, 3, 4]; track i) {
          <div class="flex items-center gap-4 border-b border-border px-5 py-4 last:border-0">
            <ui-skeleton class="h-5 w-28" />
            <ui-skeleton class="h-7 w-20" />
            <ui-skeleton class="h-7 w-20" />
          </div>
        }
      </ui-card>
    } @else if (!store.classes().length) {
      <ui-card>
        <ui-empty-state
          icon="school"
          title="No classes yet"
          description="Add the classes (grades) this branch teaches, then their sections for the year."
        >
          <button
            uiButton
            icon="plus"
            *hasPermission="'academics.structure.manage'"
            (click)="editClass(null)"
          >
            Add class
          </button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <div class="mb-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-fg-muted">
        <span
          ><b class="font-semibold text-fg tabular-nums">{{ store.classes().length }}</b>
          classes</span
        >
        <span
          ><b class="font-semibold text-fg tabular-nums">{{ store.sections().length }}</b>
          sections</span
        >
        @if (seats() !== null) {
          <span
            ><b class="font-semibold text-fg tabular-nums">{{ seats() }}</b> seats</span
          >
        }
      </div>
      <ui-card flush>
        <ul class="divide-y divide-border">
          @for (row of store.rows(); track row.cls.id) {
            <li class="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start">
              <div class="w-44 shrink-0">
                <p class="font-medium text-fg">{{ row.cls.name }}</p>
                <p class="mt-0.5 flex items-center gap-2 text-xs text-fg-muted">
                  <code class="rounded bg-surface-2 px-1.5 py-0.5">{{ row.cls.code }}</code>
                  @if (row.cls.level_name) {
                    <span>{{ row.cls.level_name }}</span>
                  }
                </p>
              </div>
              <div class="flex min-w-0 flex-1 flex-wrap gap-2">
                @for (s of row.sections; track s.id) {
                  <button
                    type="button"
                    class="flex min-w-36 flex-col items-start rounded-lg border border-border bg-surface-2 px-3 py-2 text-left transition enabled:hover:border-primary-300 disabled:cursor-default"
                    [disabled]="!canEditSections()"
                    [attr.aria-label]="'Edit section ' + row.cls.name + ' ' + s.name"
                    (click)="editSection(row.cls, s)"
                  >
                    <span class="flex w-full items-center justify-between gap-2">
                      <span class="font-semibold text-fg">{{ s.name }}</span>
                      @if (s.room_code) {
                        <span class="text-xs text-fg-subtle">{{ s.room_code }}</span>
                      }
                    </span>
                    <span class="mt-0.5 text-xs text-fg-muted">
                      {{ s.capacity ? s.capacity + ' seats' : 'No limit' }}
                    </span>
                    <span
                      class="mt-0.5 max-w-40 truncate text-xs"
                      [class]="s.class_teacher_id ? 'text-fg-muted' : 'text-fg-subtle'"
                    >
                      {{ teacherOf(s) }}
                    </span>
                  </button>
                } @empty {
                  <p class="self-center text-sm text-fg-subtle">
                    No sections in {{ ctx.academicYear()?.name }}.
                  </p>
                }
                @if (canEditSections()) {
                  <button
                    type="button"
                    class="flex min-h-[4.25rem] items-center gap-1.5 rounded-lg border border-dashed border-border px-3 text-sm text-fg-muted transition hover:border-primary-300 hover:text-fg"
                    [attr.aria-label]="'Add section to ' + row.cls.name"
                    (click)="editSection(row.cls, null)"
                  >
                    <ui-icon name="plus" [size]="15" />Section
                  </button>
                }
              </div>
              @if (canManage()) {
                <button
                  uiButton
                  variant="ghost"
                  size="icon"
                  icon="ellipsis"
                  class="self-end sm:self-start"
                  [attr.aria-label]="'Actions for ' + row.cls.name"
                  [cdkMenuTriggerFor]="menu"
                ></button>
                <ng-template #menu>
                  <ui-menu>
                    <button uiMenuItem icon="pencil" (cdkMenuItemTriggered)="editClass(row.cls)">
                      Edit class
                    </button>
                    @if (row.sections.length && canEditSections()) {
                      <ui-menu-separator />
                      @for (s of row.sections; track s.id) {
                        <button
                          uiMenuItem
                          icon="trash"
                          tone="danger"
                          (cdkMenuItemTriggered)="deleteSection(s)"
                        >
                          Delete section {{ s.name }}
                        </button>
                      }
                    }
                    <ui-menu-separator />
                    <button
                      uiMenuItem
                      icon="trash"
                      tone="danger"
                      (cdkMenuItemTriggered)="deleteClass(row.cls)"
                    >
                      Delete class
                    </button>
                  </ui-menu>
                </ng-template>
              }
            </li>
          }
        </ul>
      </ui-card>
      @if (!store.sections().length && canClone()) {
        <ui-card class="mt-4">
          <ui-empty-state
            icon="copy"
            [title]="'No sections in ' + (ctx.academicYear()?.name ?? 'this year')"
            description="Copy last year’s sections and curriculum in one step, or add sections class by class."
          >
            <button uiButton icon="copy" (click)="openClone()">Copy from a year</button>
          </ui-empty-state>
        </ui-card>
      }
    }
  `,
})
export class ClassesPage {
  protected readonly store = inject(StructureStore);
  protected readonly ctx = inject(TenantContext);
  private readonly auth = inject(AuthService);
  private readonly drawers = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);

  protected readonly canManage = computed(() => this.auth.can('academics.structure.manage'));
  protected readonly canAssign = computed(() => this.auth.can('academics.assignment.manage'));
  protected readonly canEditSections = computed(
    () => this.canManage() && !this.store.readOnly() && !!this.ctx.academicYearId(),
  );
  protected readonly canClone = computed(
    () =>
      this.canEditSections() &&
      !this.store.loading() &&
      this.store.classes().length > 0 &&
      this.store.sections().length === 0 &&
      this.store.sourceYears().length > 0,
  );
  protected readonly seats = computed(() => {
    const caps = this.store.sections().map((s) => s.capacity);
    return caps.length && caps.every((c) => c !== null) ? caps.reduce((a, b) => a! + b!, 0) : null;
  });

  protected teacherOf(s: Section): string {
    if (!s.class_teacher_id) return 'No class teacher';
    return this.store.teacherName().get(s.class_teacher_id) ?? 'Class teacher set';
  }

  protected editClass(cls: SchoolClass | null): void {
    const data: ClassDrawerData = {
      cls,
      levels: this.store.levels(),
      nextSort: Math.max(0, ...this.store.classes().map((c) => c.sort)) + 1,
      save: (id, input) => this.store.saveClass(id, input),
    };
    this.drawers
      .open<boolean, ClassDrawerData, ClassDrawer>(ClassDrawer, data)
      .closed.subscribe((ok) => {
        if (ok) this.toast.success(cls ? 'Class saved' : 'Class added');
      });
  }

  protected editSection(cls: SchoolClass, section: Section | null): void {
    if (!this.canEditSections()) return;
    const taken = this.store
      .sections()
      .filter((s) => s.class_id === cls.id)
      .map((s) => s.name);
    const data: SectionDrawerData = {
      cls,
      section,
      yearName: this.ctx.academicYear()?.name ?? '',
      suggestedName: nextSectionName(taken),
      rooms: this.store.rooms(),
      teachers: this.store.teachers(),
      canAssign: this.canAssign() && this.store.teachers().length > 0,
      save: (id, input) => this.store.saveSection(id, input),
      setClassTeacher: (id, emp) => this.store.setClassTeacher(id, emp),
    };
    this.drawers
      .open<boolean, SectionDrawerData, SectionDrawer>(SectionDrawer, data)
      .closed.subscribe((ok) => {
        if (ok) this.toast.success(section ? 'Section saved' : 'Section added');
      });
  }

  protected openClone(): void {
    const data: CloneDrawerData = {
      targetName: this.ctx.academicYear()?.name ?? 'this year',
      years: this.store.sourceYears(),
      clone: (from) => this.store.clone(from),
    };
    this.drawers
      .open<CloneResult, CloneDrawerData, CloneDrawer>(CloneDrawer, data)
      .closed.subscribe((res) => {
        if (res)
          this.toast.success(
            `Copied ${res.sections} sections and ${res.class_subjects} class subjects`,
          );
      });
  }

  protected async deleteClass(cls: SchoolClass): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Delete ${cls.name}?`,
      message: 'The class is removed from every year. Classes that have sections can’t be deleted.',
      confirmText: 'Delete class',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await this.store.deleteClass(cls.id);
      this.toast.success('Class deleted');
    } catch (e) {
      this.fail(e, 'Could not delete the class.');
    }
  }

  protected async deleteSection(s: Section): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Delete section ${s.class_name} ${s.name}?`,
      message: 'Sections with students, teachers or records can’t be deleted.',
      confirmText: 'Delete section',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await this.store.deleteSection(s.id);
      this.toast.success('Section deleted');
    } catch (e) {
      this.fail(e, 'Could not delete the section.');
    }
  }

  private fail(e: unknown, fallback: string): void {
    const p = toProblem(e);
    this.toast.error(ACADEMICS_ERRORS[p.code] ?? p.detail ?? fallback);
  }
}
