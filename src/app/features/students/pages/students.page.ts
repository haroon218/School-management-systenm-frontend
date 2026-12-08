import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of } from 'rxjs';
import { CustomFieldsApi, customText } from '../../../shared/custom-fields';
import { Router, RouterLink } from '@angular/router';
import { TenantContext } from '../../../core/auth/tenant-context';
import { CsvExport } from '../../../shared/data/csv-export';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  UiAvatar,
  UiBadge,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiEmptyState,
  UiFilterBar,
  UiPageHeader,
  UiPagination,
  UiSelect,
  statusTone,
  todayIso,
  type TableColumn,
} from '../../../shared/ui';
import { PAGE_SIZE, StudentsListStore } from '../data-access/students-list.store';
import {
  STATUS_LABEL,
  ageOn,
  type StudentStatus,
  type StudentSummary,
} from '../data-access/students.models';

/** /students — the student directory for the switcher branch and year. */
/** A list row plus the text of its listed custom fields (`cf_<key>`). */
type StudentRow = StudentSummary & { [k: `cf_${string}`]: string | null };

@Component({
  selector: 'app-students-page',
  imports: [
    HasPermissionDirective,
    RouterLink,
    UiAvatar,
    UiBadge,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiFilterBar,
    UiPageHeader,
    UiPagination,
    UiSelect,
  ],
  providers: [StudentsListStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Students"
      [description]="(ctx.branch()?.name ?? '') + ' · ' + (ctx.academicYear()?.name ?? '')"
      [breadcrumbs]="[{ label: 'People' }, { label: 'Students' }]"
    >
      <a
        uiButton
        variant="outline"
        icon="graduation-cap"
        routerLink="/students/promotion"
        *hasPermission="'students.promotion.manage'"
      >
        Year-end promotion
      </a>
      <a
        uiButton
        variant="outline"
        icon="upload"
        routerLink="/students/import"
        *hasPermission="'students.student.export'"
      >
        Import
      </a>
      <button
        uiButton
        variant="outline"
        icon="download"
        [loading]="csv.busy() === exportPath"
        (click)="export()"
        *hasPermission="'students.student.export'"
      >
        Export
      </button>
      <a uiButton icon="plus" routerLink="/students/new" *hasPermission="'students.student.create'">
        Add student
      </a>
    </ui-page-header>

    <ui-filter-bar
      class="mb-3"
      placeholder="Name, adm. no. or phone"
      [search]="store.filters().q"
      (searchChange)="store.setFilters({ q: $event })"
      [activeCount]="activeCount()"
      (clear)="store.reset()"
    >
      <select
        uiSelect
        class="sm:w-40!"
        aria-label="Class"
        (change)="store.setFilters({ class_id: $any($event.target).value })"
      >
        <option value="" [selected]="!store.filters().class_id">All classes</option>
        @for (c of store.classes(); track c.id) {
          <option [value]="c.id" [selected]="c.id === store.filters().class_id">
            {{ c.name }}
          </option>
        }
      </select>
      <select
        uiSelect
        class="sm:w-36!"
        aria-label="Section"
        [disabled]="!store.filters().class_id"
        (change)="store.setFilters({ section_id: $any($event.target).value })"
      >
        <option value="" [selected]="!store.filters().section_id">All sections</option>
        @for (s of store.sectionOptions(); track s.id) {
          <option [value]="s.id" [selected]="s.id === store.filters().section_id">
            Section {{ s.name }}
          </option>
        }
      </select>
      <select
        uiSelect
        class="sm:w-36!"
        aria-label="Status"
        (change)="store.setFilters({ status: $any($event.target).value })"
      >
        <option value="" [selected]="!store.filters().status">Any status</option>
        @for (s of statuses; track s) {
          <option [value]="s" [selected]="s === store.filters().status">
            {{ statusLabel[s] }}
          </option>
        }
      </select>
    </ui-filter-bar>

    @if (store.error()) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load students"
          [description]="store.error()!"
        >
          <button uiButton variant="outline" (click)="store.load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <ui-data-table
          [columns]="columns()"
          [rows]="rows()"
          [loading]="store.loading()"
          clickable
          (rowClick)="open($event)"
        >
          <ng-template uiCell="full_name" let-row>
            @let s = st(row);
            <div class="flex items-center gap-3">
              <ui-avatar [name]="s.full_name" [size]="32" />
              <div class="min-w-0">
                <p class="truncate font-medium text-fg">{{ s.full_name }}</p>
                <p class="text-xs text-fg-muted">{{ s.admission_no }}</p>
              </div>
            </div>
          </ng-template>
          <ng-template uiCell="enrollment" let-row>
            @let e = st(row).enrollment;
            @if (e) {
              <p class="whitespace-nowrap text-fg">
                {{ e.class_name }}{{ e.section_name ? ' · ' + e.section_name : '' }}
              </p>
              @if (e.roll_no) {
                <p class="text-xs text-fg-muted">Roll {{ e.roll_no }}</p>
              }
            } @else {
              <span class="text-fg-subtle">Not enrolled</span>
            }
          </ng-template>
          <ng-template uiCell="dob" let-row>
            @let s = st(row);
            <span class="text-fg">{{
              s.gender === 'male' ? 'Boy' : s.gender === 'female' ? 'Girl' : '—'
            }}</span>
            @if (age(s); as a) {
              <span class="text-fg-muted"> · {{ a }} yrs</span>
            }
          </ng-template>
          <ng-template uiCell="status" let-row>
            @let s = st(row);
            <ui-badge [tone]="tone(s.status)" dot>{{ statusLabel[s.status] }}</ui-badge>
          </ng-template>
          <ui-empty-state
            empty
            icon="graduation-cap"
            [title]="store.filtered() ? 'No matching students' : 'No students yet'"
            [description]="
              store.filtered()
                ? 'Try a different search or clear the filters.'
                : 'Admit your first student to get started.'
            "
          >
            @if (!store.filtered()) {
              <a
                uiButton
                icon="plus"
                routerLink="/students/new"
                *hasPermission="'students.student.create'"
                >Add student</a
              >
            }
          </ui-empty-state>
        </ui-data-table>
        @if (store.items().length && (store.hasMore() || store.page() > 1)) {
          <ui-pagination
            [hasPrev]="store.page() > 1"
            [hasNext]="store.hasMore()"
            [summary]="'Page ' + store.page()"
            (prev)="store.prev()"
            (next)="store.next()"
          />
        }
      </ui-card>
    }
  `,
})
export class StudentsPage {
  protected readonly store = inject(StudentsListStore);
  protected readonly ctx = inject(TenantContext);
  private readonly router = inject(Router);
  protected readonly csv = inject(CsvExport);
  protected readonly exportPath = '/students/export.csv';

  protected readonly statusLabel = STATUS_LABEL;
  protected readonly statuses = Object.keys(STATUS_LABEL) as StudentStatus[];
  protected readonly tone = statusTone;
  protected readonly pageSize = PAGE_SIZE;
  private readonly today = todayIso();
  /** Custom fields marked "show in lists" (D093) become extra columns on wide screens. */
  private readonly listFields = toSignal(
    inject(CustomFieldsApi)
      .active('student')
      .pipe(
        map((defs) => defs.filter((d) => d.in_list).slice(0, 3)),
        catchError(() => of([])),
      ),
    { initialValue: [] },
  );
  protected readonly columns = computed<TableColumn<StudentRow>[]>(() => [
    { key: 'full_name', header: 'Student' },
    { key: 'enrollment', header: 'Class' },
    { key: 'dob', header: 'Gender · age', class: 'hidden md:table-cell' },
    ...this.listFields().map((f) => ({
      key: `cf_${f.key}` as const,
      header: f.label,
      class: 'hidden lg:table-cell text-fg',
    })),
    { key: 'status', header: 'Status', class: 'w-32' },
  ]);
  protected readonly rows = computed<StudentRow[]>(() => {
    const defs = this.listFields();
    if (!defs.length) return this.store.items() as StudentRow[];
    return this.store.items().map((r) => {
      const row: StudentRow = { ...r };
      for (const f of defs) row[`cf_${f.key}`] = customText(f, r.custom_fields?.[f.key]) || null;
      return row;
    });
  });

  protected activeCount(): number {
    const f = this.store.filters();
    return [f.class_id, f.section_id, f.status !== 'active' ? 'x' : ''].filter(Boolean).length;
  }

  protected st(row: unknown): StudentSummary {
    return row as StudentSummary;
  }

  protected age(s: StudentSummary): number | null {
    return ageOn(s.dob, this.today);
  }

  /** Every student matching the filters (not just this page) as CSV. */
  protected export(): void {
    const f = this.store.filters();
    void this.csv.download({
      path: this.exportPath,
      name: 'students',
      params: {
        q: f.q.trim(),
        class_id: f.class_id,
        section_id: f.section_id,
        status: f.status,
        branch_id: this.ctx.branchId(),
        academic_year_id: this.ctx.academicYearId(),
      },
      demo: () => [
        [
          'Admission no',
          'Name',
          'Gender',
          'Date of birth',
          'Class',
          'Section',
          'Roll no',
          'Status',
        ],
        ...this.store
          .items()
          .map((s) => [
            s.admission_no,
            s.full_name,
            s.gender,
            s.dob,
            s.enrollment?.class_name,
            s.enrollment?.section_name,
            s.enrollment?.roll_no,
            s.status,
          ]),
      ],
    });
  }

  protected open(row: unknown): void {
    void this.router.navigate(['/students', (row as StudentSummary).id]);
  }
}
