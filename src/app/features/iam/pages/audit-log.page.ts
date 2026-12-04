import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  DrawerService,
  UiAvatar,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiDatePicker,
  UiEmptyState,
  UiPageHeader,
  UiPagination,
  UiSelect,
  type TableColumn,
} from '../../../shared/ui';
import { AuditDetailDrawer } from '../components/audit-detail.drawer';
import { IamNav } from '../components/iam-nav';
import { AuditStore } from '../data-access/audit.store';
import {
  AUDIT_ENTITY_TYPES,
  actionLabel,
  humanize,
  type AuditEntry,
} from '../data-access/iam.models';

/** /settings/audit-log — who changed what, newest first. Click a row for the before/after view. */
@Component({
  selector: 'app-audit-log-page',
  imports: [
    DatePipe,
    FormsModule,
    IamNav,
    UiAvatar,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiDatePicker,
    UiEmptyState,
    UiPageHeader,
    UiPagination,
    UiSelect,
  ],
  providers: [AuditStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Users & roles"
      description="Every important change in your school, with who made it and when."
      [breadcrumbs]="[{ label: 'Administration' }, { label: 'Users & roles' }]"
    />

    <app-iam-nav />

    <div class="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
      <select
        uiSelect
        class="sm:w-48!"
        aria-label="Record type"
        (change)="store.setFilters({ entity_type: $any($event.target).value || undefined })"
      >
        <option value="" [selected]="!store.filters().entity_type">All records</option>
        @for (t of entityTypes; track t) {
          <option [value]="t" [selected]="store.filters().entity_type === t">
            {{ humanize(t) }}
          </option>
        }
      </select>
      <ui-date-picker
        class="sm:w-44"
        placeholder="From"
        aria-label="From date"
        [ngModel]="store.filters().from ?? null"
        (ngModelChange)="store.setFilters({ from: $event ?? undefined })"
      />
      <ui-date-picker
        class="sm:w-44"
        placeholder="To"
        aria-label="To date"
        [ngModel]="store.filters().to ?? null"
        (ngModelChange)="store.setFilters({ to: $event ?? undefined })"
      />
      @if (activeFilters()) {
        <button
          uiButton
          variant="ghost"
          size="sm"
          icon="x"
          (click)="store.setFilters({ entity_type: undefined, from: undefined, to: undefined })"
        >
          Clear ({{ activeFilters() }})
        </button>
      }
    </div>

    @if (store.error()) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load the audit log"
          [description]="store.error()!"
        >
          <button uiButton variant="outline" (click)="store.load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <ui-data-table
          [columns]="columns"
          [rows]="store.items()"
          [loading]="store.loading()"
          clickable
          (rowClick)="open($event)"
        >
          <ng-template uiCell="created_at" let-row>
            <span class="whitespace-nowrap text-fg-muted tabular-nums">
              {{ entry(row).created_at | date: 'MMM d, y · h:mm a' }}
            </span>
          </ng-template>
          <ng-template uiCell="actor_name" let-row>
            @let e = entry(row);
            <div class="flex items-center gap-2">
              <ui-avatar [name]="e.actor_name ?? 'System'" [size]="24" />
              <span class="truncate text-fg">{{ e.actor_name ?? 'System' }}</span>
            </div>
          </ng-template>
          <ng-template uiCell="action" let-row>
            @let e = entry(row);
            <p class="font-medium text-fg">{{ label(e.action) }}</p>
            <p class="text-xs text-fg-subtle">{{ e.action }}</p>
          </ng-template>
          <ng-template uiCell="entity_type" let-row>
            <span class="text-fg-muted">{{ humanize(entry(row).entity_type) }}</span>
          </ng-template>

          <ui-empty-state
            empty
            icon="file-text"
            [title]="activeFilters() ? 'Nothing matches these filters' : 'No activity yet'"
            [description]="
              activeFilters()
                ? 'Try a wider date range or another record type.'
                : 'Changes to users, roles and settings show up here.'
            "
          />
        </ui-data-table>
        <ui-pagination
          [hasPrev]="store.cursorStack().length > 0"
          [hasNext]="store.hasMore()"
          [summary]="store.items().length + ' entries'"
          (prev)="store.prev()"
          (next)="store.next()"
        />
      </ui-card>
    }
  `,
})
export class AuditLogPage {
  protected readonly store = inject(AuditStore);
  private readonly drawers = inject(DrawerService);

  protected readonly entityTypes = AUDIT_ENTITY_TYPES;
  protected readonly humanize = humanize;
  protected readonly label = actionLabel;
  protected readonly columns: TableColumn<AuditEntry>[] = [
    { key: 'created_at', header: 'When', class: 'w-48' },
    { key: 'actor_name', header: 'By', class: 'hidden md:table-cell' },
    { key: 'action', header: 'What happened' },
    { key: 'entity_type', header: 'Record', class: 'hidden sm:table-cell' },
  ];
  protected readonly activeFilters = computed(() => {
    const f = this.store.filters();
    return [f.entity_type, f.from, f.to].filter(Boolean).length;
  });

  protected entry(row: unknown): AuditEntry {
    return row as AuditEntry;
  }

  protected open(e: AuditEntry): void {
    this.drawers.open(AuditDetailDrawer, e, '36rem');
  }
}
