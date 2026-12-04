import { CdkMenuTrigger } from '@angular/cdk/menu';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { AuthService } from '../../../core/auth/auth.service';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  DialogService,
  DrawerService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiEmptyState,
  UiIcon,
  UiInput,
  UiMenu,
  UiMenuItem,
  UiPageHeader,
  UiSelect,
  type TableColumn,
} from '../../../shared/ui';
import { AcademicsNav } from '../components/academics-nav';
import { SubjectDrawer, type SubjectDrawerData } from '../components/subject.drawer';
import {
  ACADEMICS_ERRORS,
  SUBJECT_TYPES,
  subjectTone,
  type Subject,
  type SubjectType,
} from '../data-access/academics.models';
import { SubjectsStore } from '../data-access/subjects.store';

const TYPE_LABEL = Object.fromEntries(SUBJECT_TYPES.map((t) => [t.value, t.label]));

/** /academics/subjects — the school's subjects (shared by every branch and year). */
@Component({
  selector: 'app-subjects-page',
  imports: [
    AcademicsNav,
    CdkMenuTrigger,
    HasPermissionDirective,
    UiBadge,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiIcon,
    UiInput,
    UiMenu,
    UiMenuItem,
    UiPageHeader,
    UiSelect,
  ],
  providers: [SubjectsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Academics"
      description="Subjects are shared by every branch; each class picks its own in the curriculum."
      [breadcrumbs]="[{ label: 'Academics', link: '/academics' }, { label: 'Subjects' }]"
    >
      <button
        uiButton
        icon="plus"
        *hasPermission="'academics.structure.manage'"
        (click)="open(null)"
      >
        Add subject
      </button>
    </ui-page-header>
    <app-academics-nav />

    @if (store.error()) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load subjects"
          [description]="store.error()!"
        >
          <button uiButton variant="outline" (click)="store.load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <div class="mb-3 flex flex-wrap gap-2">
        <div class="relative w-full sm:w-64">
          <ui-icon
            name="search"
            [size]="16"
            class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-subtle"
          />
          <input
            uiInput
            type="search"
            class="pl-9"
            placeholder="Search name or code"
            aria-label="Search subjects"
            [value]="store.q()"
            (input)="store.setQuery($any($event.target).value)"
          />
        </div>
        <select
          uiSelect
          class="w-44!"
          aria-label="Subject type"
          [value]="store.type()"
          (change)="store.setType($any($event.target).value)"
        >
          <option value="">All types</option>
          @for (t of types; track t.value) {
            <option [value]="t.value">{{ t.label }}</option>
          }
        </select>
      </div>
      <ui-card flush>
        <ui-data-table
          [columns]="columns"
          [rows]="store.filtered()"
          [loading]="store.loading()"
          [clickable]="canManage()"
          (rowClick)="open($event)"
        >
          <ng-template uiCell="name" let-row>
            @let s = subject(row);
            <div class="flex items-center gap-3">
              <span
                class="inline-flex h-7 min-w-12 items-center justify-center rounded-md px-2 text-xs font-semibold"
                [class]="tone(s.color)"
              >
                {{ s.code }}
              </span>
              <span class="font-medium text-fg">{{ s.name }}</span>
            </div>
          </ng-template>
          <ng-template uiCell="type" let-row>
            @let s = subject(row);
            <ui-badge
              [tone]="s.type === 'core' ? 'primary' : s.type === 'elective' ? 'info' : 'neutral'"
            >
              {{ typeLabel[s.type] }}
            </ui-badge>
          </ng-template>
          <ng-template uiCell="assessment_mode" let-row>
            {{ subject(row).assessment_mode === 'marks' ? 'Marks' : 'Grade only' }}
          </ng-template>
          <ng-template uiCell="id" let-row>
            @if (canManage()) {
              <button
                uiButton
                variant="ghost"
                size="icon"
                icon="ellipsis"
                [attr.aria-label]="'Actions for ' + subject(row).name"
                [cdkMenuTriggerFor]="menu"
                (click)="$event.stopPropagation()"
              ></button>
              <ng-template #menu>
                <ui-menu>
                  <button uiMenuItem icon="pencil" (cdkMenuItemTriggered)="open(subject(row))">
                    Edit
                  </button>
                  <button
                    uiMenuItem
                    icon="trash"
                    tone="danger"
                    (cdkMenuItemTriggered)="remove(subject(row))"
                  >
                    Delete
                  </button>
                </ui-menu>
              </ng-template>
            }
          </ng-template>
          <ui-empty-state
            empty
            icon="book-open"
            [title]="store.items().length ? 'No matching subjects' : 'No subjects yet'"
            [description]="
              store.items().length
                ? 'Try another search or type.'
                : 'Add the subjects your school teaches.'
            "
          />
        </ui-data-table>
      </ui-card>
    }
  `,
})
export class SubjectsPage {
  protected readonly store = inject(SubjectsStore);
  private readonly auth = inject(AuthService);
  private readonly drawers = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);

  protected readonly types = SUBJECT_TYPES;
  protected readonly typeLabel = TYPE_LABEL as Record<SubjectType, string>;
  protected readonly tone = subjectTone;
  protected readonly canManage = computed(() => this.auth.can('academics.structure.manage'));
  protected readonly columns: TableColumn<Subject>[] = [
    { key: 'name', header: 'Subject' },
    { key: 'type', header: 'Type', class: 'w-36' },
    { key: 'assessment_mode', header: 'Assessed by', class: 'hidden w-36 sm:table-cell' },
    { key: 'id', header: '', class: 'w-12', align: 'right' },
  ];

  protected subject(row: unknown): Subject {
    return row as Subject;
  }

  protected open(s: Subject | null): void {
    if (!this.canManage()) return;
    const data: SubjectDrawerData = { subject: s, save: (id, input) => this.store.save(id, input) };
    this.drawers
      .open<boolean, SubjectDrawerData, SubjectDrawer>(SubjectDrawer, data)
      .closed.subscribe((ok) => {
        if (ok) this.toast.success(s ? 'Subject saved' : 'Subject added');
      });
  }

  protected async remove(s: Subject): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Delete ${s.name}?`,
      message: 'Subjects that are part of a class curriculum can’t be deleted.',
      confirmText: 'Delete subject',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await this.store.remove(s.id);
      this.toast.success('Subject deleted');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error(ACADEMICS_ERRORS[p.code] ?? p.detail ?? 'Could not delete the subject.');
    }
  }
}
