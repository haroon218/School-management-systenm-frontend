import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import {
  DialogService,
  type RejectedFile,
  type Step,
  type TableColumn,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCardHeader,
  UiCellDef,
  UiDataTable,
  UiEmptyState,
  UiFileUpload,
  UiIcon,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
  UiSpinner,
  UiStatCard,
  UiStepper,
} from '../../../shared/ui';
import {
  FIELD_GROUPS,
  FIELD_LABEL,
  IMPORT_ERRORS,
  IMPORT_FIELDS,
  IMPORT_STATUS,
  type StudentImport,
  TEMPLATE_CSV,
} from '../data-access/import.models';
import { ImportStore } from '../data-access/import.store';
import { problemMessage } from '../../../core/http/problem';

interface ErrorRow {
  id: string;
  row: number;
  field: string;
  message: string;
}

const MAX_BYTES = 5 * 1024 * 1024;

/** /students/import — upload a CSV, map its columns, let the server dry-run it, then commit. */
@Component({
  selector: 'app-student-import-page',
  imports: [
    DatePipe,
    DecimalPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiCardHeader,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiFileUpload,
    UiIcon,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
    UiSpinner,
    UiStatCard,
    UiStepper,
  ],
  providers: [ImportStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Import students"
      [description]="(ctx.branch()?.name ?? '') + ' · ' + (ctx.academicYear()?.name ?? '')"
      [breadcrumbs]="[{ label: 'Students', link: '/students' }, { label: 'Import' }]"
    >
      <button uiButton variant="outline" icon="download" (click)="downloadTemplate()">
        Template
      </button>
    </ui-page-header>

    <ui-stepper class="mb-5" [steps]="steps" [active]="step()" label="Import steps" />

    @if (error(); as err) {
      <div
        class="mb-4 flex gap-2 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger"
        role="alert"
      >
        <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />
        {{ err }}
      </div>
    }

    @switch (step()) {
      @case (0) {
        <div class="grid gap-4 lg:grid-cols-[1fr_20rem]">
          <ui-card>
            <ui-card-header
              title="Choose a CSV file"
              subtitle="One student per row, with a header row. Up to 2,000 students per file."
            />
            <ui-file-upload
              accept=".csv,text/csv"
              [maxBytes]="maxBytes"
              hint="CSV up to 5 MB · Excel: File → Save As → CSV UTF-8"
              (selected)="pick($event)"
              (rejected)="rejected($event)"
            />
            <div class="mt-5 grid gap-3 text-sm sm:grid-cols-3">
              <div>
                <p class="font-medium text-fg">Required</p>
                <p class="text-fg-muted">Name (or first name), date of birth, gender</p>
              </div>
              <div>
                <p class="font-medium text-fg">Dates</p>
                <p class="text-fg-muted">14/03/2017 (day first) or 2017-03-14</p>
              </div>
              <div>
                <p class="font-medium text-fg">Parents</p>
                <p class="text-fg-muted">Father/mother phone — existing parents are matched</p>
              </div>
            </div>
          </ui-card>

          <ui-card>
            <ui-card-header title="Recent imports" />
            @if (store.historyLoading()) {
              <div class="space-y-2">
                <ui-skeleton class="h-10" />
                <ui-skeleton class="h-10" />
              </div>
            } @else if (!store.history().length) {
              <p class="text-sm text-fg-subtle">No imports yet.</p>
            } @else {
              <ul class="-mx-2 space-y-1">
                @for (h of store.history(); track h.id) {
                  <li>
                    <button
                      type="button"
                      class="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-surface-2"
                      (click)="open(h)"
                    >
                      <span class="min-w-0">
                        <span class="block truncate text-fg">{{
                          h.file_name || 'Untitled file'
                        }}</span>
                        <span class="block text-xs text-fg-muted">
                          {{ h.total_rows | number }} rows ·
                          {{ h.created_at | date: 'MMM d, h:mm a' }}
                        </span>
                      </span>
                      <ui-badge [tone]="status(h).tone">{{ status(h).label }}</ui-badge>
                    </button>
                  </li>
                }
              </ul>
            }
          </ui-card>
        </div>
      }

      @case (1) {
        <ui-card flush>
          <ui-card-header
            class="px-5 pt-5"
            [title]="store.fileName() ?? 'File'"
            [subtitle]="
              (store.rowCount() | number) +
              ' rows · ' +
              store.mappedCount() +
              ' of ' +
              store.headers().length +
              ' columns mapped'
            "
          >
            <button uiButton variant="ghost" size="sm" (click)="store.resetMapping()">
              Reset to automatic
            </button>
          </ui-card-header>

          <div class="flex flex-wrap gap-2 px-5 pb-3">
            @for (r of required(); track r.label) {
              <ui-badge [tone]="r.ok ? 'success' : 'warning'" dot>{{ r.label }}</ui-badge>
            }
          </div>

          <ul class="divide-y divide-border border-t border-border">
            @for (h of store.headers(); track $index) {
              <li class="grid gap-2 px-5 py-3 sm:grid-cols-[1fr_auto_16rem] sm:items-center">
                <div class="min-w-0">
                  <p class="truncate font-medium text-fg">{{ h || '(blank header)' }}</p>
                  <p class="truncate text-xs text-fg-muted">{{ samples($index) }}</p>
                </div>
                <span class="hidden text-fg-subtle sm:block" aria-hidden="true"
                  ><ui-icon name="arrow-right" [size]="16"
                /></span>
                <select
                  uiSelect
                  [attr.aria-label]="'Field for column ' + h"
                  (change)="store.setMapping(h, $any($event.target).value)"
                >
                  <option value="" [selected]="!store.mapping()[h]">Don't import</option>
                  @for (g of groups; track g) {
                    <optgroup [label]="g">
                      @for (f of fieldsIn(g); track f.id) {
                        <option [value]="f.id" [selected]="store.mapping()[h] === f.id">
                          {{ f.label }}
                        </option>
                      }
                    </optgroup>
                  }
                </select>
              </li>
            }
          </ul>

          @if (needsYear()) {
            <p class="border-t border-border px-5 py-3 text-sm text-fg-muted">
              <ui-icon name="info" [size]="14" class="mr-1 inline" />
              Students with a class are enrolled in
              <span class="font-medium text-fg">{{ ctx.academicYear()?.name ?? '—' }}</span>
              (change it with the year switcher).
            </p>
          }

          <div
            class="flex flex-col-reverse gap-2 border-t border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <button uiButton variant="ghost" (click)="startOver()">Choose another file</button>
            <div class="flex items-center gap-3">
              @if (store.mappingError(); as m) {
                <p class="text-sm text-danger">{{ m }}</p>
              }
              <button
                uiButton
                icon="check"
                [loading]="store.sending()"
                [disabled]="!!store.mappingError() || (needsYear() && !ctx.academicYearId())"
                (click)="validate()"
              >
                Check {{ store.rowCount() | number }} rows
              </button>
            </div>
          </div>
        </ui-card>
      }

      @case (2) {
        @let j = job()!;
        @if (j.status === 'validating') {
          <ui-card>
            <ui-empty-state
              icon="clipboard"
              [title]="'Checking ' + (j.total_rows | number) + ' rows…'"
              description="Each row is tried as a real admission and rolled back. Nothing is saved yet."
            >
              <ui-spinner />
            </ui-empty-state>
          </ui-card>
        } @else if (j.status === 'failed') {
          <ui-card>
            <ui-empty-state
              icon="circle-alert"
              title="The check failed"
              [description]="j.failure ?? ''"
            >
              <button uiButton variant="outline" (click)="startOver()">Start over</button>
            </ui-empty-state>
          </ui-card>
        } @else {
          <div class="mb-4 grid gap-4 sm:grid-cols-3">
            <ui-stat-card label="Rows" [value]="j.total_rows" icon="file-text" />
            <ui-stat-card
              label="Ready"
              [value]="store.validRows()"
              icon="circle-check"
              tone="success"
            />
            <ui-stat-card
              label="With errors"
              [value]="j.error_rows"
              icon="warning"
              [tone]="j.error_rows ? 'danger' : 'success'"
            />
          </div>

          @if (j.ignored_columns.length) {
            <p class="mb-4 text-sm text-fg-muted">
              Not imported: {{ j.ignored_columns.join(', ') }}
            </p>
          }

          @if (errorRows().length) {
            <ui-card flush class="mb-4">
              <ui-card-header
                class="px-5 pt-5"
                title="Rows to fix"
                [subtitle]="
                  'Line numbers match your file (the header is line 1). ' +
                  (errorRows().length > 200 ? 'Showing the first 200.' : '')
                "
              />
              <ui-data-table [columns]="errorCols" [rows]="errorRows().slice(0, 200)">
                <ng-template uiCell="row" let-row>
                  <span class="tabular-nums">Line {{ er(row).row }}</span>
                </ng-template>
                <ng-template uiCell="message" let-row>
                  <span class="text-danger">{{ er(row).message }}</span>
                </ng-template>
              </ui-data-table>
            </ui-card>
          }

          @if (previewCols().length) {
            <ui-card flush class="mb-4">
              <ui-card-header
                class="px-5 pt-5"
                title="Preview"
                subtitle="The first rows as they'll be read."
              />
              <div class="overflow-x-auto">
                <ui-data-table [columns]="previewCols()" [rows]="previewRows()" />
              </div>
            </ui-card>
          }

          <div class="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
            <button uiButton variant="ghost" (click)="startOver()">Start over</button>
            <div class="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
              @if (j.error_rows && store.validRows()) {
                <p class="text-sm text-fg-muted">Fix the file and upload it again, or</p>
              }
              <button
                uiButton
                icon="upload"
                [loading]="store.sending()"
                [disabled]="!store.validRows()"
                (click)="commit()"
              >
                @if (j.error_rows) {
                  Import {{ store.validRows() | number }} valid rows
                } @else {
                  Import {{ j.total_rows | number }} students
                }
              </button>
            </div>
          </div>
        }
      }

      @case (3) {
        @let j = job()!;
        <ui-card>
          @if (j.status === 'committing') {
            <ui-empty-state
              icon="upload"
              [title]="'Importing ' + (store.validRows() | number) + ' students…'"
              description="You can leave this page; the import keeps running."
            />
            <div
              class="mx-auto mb-4 h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-surface-3"
              role="progressbar"
              aria-label="Importing"
            >
              <div class="h-full w-1/3 animate-pulse rounded-full bg-primary-500"></div>
            </div>
          } @else if (j.status === 'done') {
            <ui-empty-state
              icon="circle-check"
              [title]="(j.committed_rows | number) + ' students imported'"
              [description]="
                j.error_rows
                  ? j.error_rows + ' rows with errors were left out.'
                  : 'Every row was imported.'
              "
            >
              <div class="flex gap-2">
                <button uiButton variant="outline" (click)="startOver()">
                  Import another file
                </button>
                <a uiButton routerLink="/students">View students</a>
              </div>
            </ui-empty-state>
          } @else {
            <ui-empty-state
              icon="circle-alert"
              title="The import failed — nothing was saved"
              [description]="j.failure ?? 'A row failed while importing.'"
            >
              <button uiButton variant="outline" (click)="startOver()">Start over</button>
            </ui-empty-state>
          }
        </ui-card>
      }
    }

    @if (store.pollError()) {
      <div
        class="mt-4 flex items-center gap-3 rounded-lg bg-warning-soft px-4 py-3 text-sm text-warning"
        role="status"
      >
        <ui-icon name="warning" [size]="16" class="shrink-0" />
        Lost touch with the server; the import may still be running.
        <button uiButton variant="outline" size="sm" (click)="store.resumePolling()">
          Check again
        </button>
      </div>
    }
  `,
})
export class StudentImportPage {
  protected readonly store = inject(ImportStore);
  protected readonly ctx = inject(TenantContext);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(DialogService);

  protected readonly maxBytes = MAX_BYTES;
  protected readonly groups = FIELD_GROUPS;
  protected readonly steps: Step[] = [
    { label: 'Upload', description: 'CSV file' },
    { label: 'Columns', description: 'Match fields' },
    { label: 'Check', description: 'Row errors' },
    { label: 'Import', description: 'Admit students' },
  ];
  protected readonly errorCols: TableColumn<ErrorRow>[] = [
    { key: 'row', header: 'Row', class: 'w-24' },
    { key: 'field', header: 'Column', class: 'w-40' },
    { key: 'message', header: 'Problem' },
  ];

  protected readonly error = signal<string | null>(null);
  protected readonly job = this.store.job;

  protected readonly step = computed(() => {
    const j = this.job();
    if (!j) return this.store.headers().length ? 1 : 0;
    if (j.status === 'committing' || j.status === 'done') return 3;
    return j.status === 'failed' && this.committed() ? 3 : 2;
  });
  /** Set once the user commits in this visit, so a failure shows on the Import step. */
  private readonly committed = signal(false);

  protected readonly needsYear = computed(() =>
    Object.values(this.store.mapping()).includes('class'),
  );

  protected readonly required = computed(() => {
    const used = new Set(Object.values(this.store.mapping()));
    return [
      { label: 'Name', ok: used.has('name') || used.has('first_name') },
      { label: 'Date of birth', ok: used.has('dob') },
      { label: 'Gender', ok: used.has('gender') },
    ];
  });

  protected readonly errorRows = computed<ErrorRow[]>(() =>
    (this.job()?.errors ?? []).map((e, i) => ({
      id: `${e.row}-${i}`,
      row: e.row,
      field: e.field ? (FIELD_LABEL[e.field] ?? e.field) : '—',
      message: e.message,
    })),
  );

  protected readonly previewCols = computed<TableColumn<Record<string, string>>[]>(() => {
    const preview = this.job()?.preview ?? [];
    const present = new Set(preview.flatMap((r) => Object.keys(r)));
    return IMPORT_FIELDS.filter((f) => present.has(f.id))
      .slice(0, 8)
      .map((f) => ({ key: f.id, header: f.label, class: 'whitespace-nowrap' }));
  });
  protected readonly previewRows = computed(() =>
    (this.job()?.preview ?? []).map((r, i) => ({ id: String(i), ...r })),
  );

  protected fieldsIn(group: string) {
    return IMPORT_FIELDS.filter((f) => f.group === group);
  }

  protected samples(col: number): string {
    const vals = this.store
      .samples()
      .map((r) => r[col]?.trim())
      .filter(Boolean);
    return vals.length ? vals.join(' · ') : 'No values in the first rows';
  }

  protected status(j: StudentImport) {
    return IMPORT_STATUS[j.status];
  }

  protected er(row: unknown): ErrorRow {
    return row as ErrorRow;
  }

  protected async pick(files: File[]): Promise<void> {
    const f = files[0];
    if (!f) return;
    this.error.set(null);
    if (!/\.csv$/i.test(f.name) && f.type !== 'text/csv') {
      this.error.set('Choose a .csv file. In Excel use File → Save As → CSV UTF-8.');
      return;
    }
    const msg = this.store.setFile(f.name, await f.text());
    this.error.set(msg);
  }

  protected rejected(r: RejectedFile[]): void {
    this.error.set(r[0]?.reason ?? 'That file can’t be used.');
  }

  protected async validate(): Promise<void> {
    this.error.set(null);
    try {
      await this.store.start(this.ctx.academicYearId());
    } catch (e) {
      const p = toProblem(e);
      this.error.set(
        problemMessage(p, { codes: IMPORT_ERRORS, fallback: 'Could not upload the file.' }),
      );
    }
  }

  protected async commit(): Promise<void> {
    const j = this.job();
    if (!j) return;
    const skip = j.error_rows > 0;
    if (skip) {
      const ok = await this.dialog.confirm({
        title: `Import ${this.store.validRows()} of ${j.total_rows} rows?`,
        message: `${j.error_rows} rows with errors will be left out. You can import them later from a corrected file.`,
        confirmText: 'Import valid rows',
      });
      if (!ok) return;
    }
    this.error.set(null);
    this.committed.set(true);
    try {
      await this.store.commit(skip);
      this.toast.success('Import started', 'Students are being admitted.');
    } catch (e) {
      this.committed.set(false);
      const p = toProblem(e);
      this.error.set(IMPORT_ERRORS[p.code] ?? p.detail ?? 'Could not start the import.');
    }
  }

  protected open(h: StudentImport): void {
    this.error.set(null);
    this.committed.set(false);
    void this.store.open(h);
  }

  protected startOver(): void {
    this.error.set(null);
    this.committed.set(false);
    this.store.reset();
    void this.store.loadHistory();
  }

  protected downloadTemplate(): void {
    const url = URL.createObjectURL(new Blob([TEMPLATE_CSV], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'students-template.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url));
  }
}
