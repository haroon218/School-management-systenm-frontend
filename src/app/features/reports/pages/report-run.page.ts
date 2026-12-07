import { CdkMenuTrigger } from '@angular/cdk/menu';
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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import type { EChartsCoreOption } from 'echarts/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import {
  DialogService,
  UiBadge,
  UiButton,
  UiCard,
  UiChart,
  UiDatePicker,
  UiEmptyState,
  UiFormField,
  UiIcon,
  UiInput,
  UiMenu,
  UiMenuItem,
  UiMenuSeparator,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
  UiSwitch,
  ToastService,
  statusTone,
} from '../../../shared/ui';
import { saveBlob } from '../../../shared/utils/download';
import { SaveViewDialog, type SaveViewData } from '../components/save-view.dialog';
import {
  alignOf,
  clean,
  humanize,
  optionsFor,
  paramKeys,
  reconcile,
  searchRows,
  sortRows,
  sumOf,
  validate,
  type Cell,
  type Errors,
  type ReportColumn,
  type ReportDefinition,
  type ReportParam,
  type ReportResult,
  type ReportView,
  type Row,
  type Values,
} from '../data-access/report.models';
import { ReportsApi } from '../data-access/reports.api';

/** Date presets of a range filter. */
interface Preset {
  label: string;
  range: () => [string, string];
}

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const PRESETS: Preset[] = [
  { label: 'Today', range: () => [iso(new Date()), iso(new Date())] },
  {
    label: 'Last 7 days',
    range: () => [iso(new Date(Date.now() - 6 * 86_400_000)), iso(new Date())],
  },
  {
    label: 'This month',
    range: () => {
      const d = new Date();
      return [iso(new Date(d.getFullYear(), d.getMonth(), 1)), iso(d)];
    },
  },
  {
    label: 'Last month',
    range: () => {
      const d = new Date();
      return [
        iso(new Date(d.getFullYear(), d.getMonth() - 1, 1)),
        iso(new Date(d.getFullYear(), d.getMonth(), 0)),
      ];
    },
  },
  {
    label: 'This year',
    range: () => {
      const d = new Date();
      return [iso(new Date(d.getFullYear(), 0, 1)), iso(d)];
    },
  },
];

/**
 * `/reports/:id` — runs any catalog report. The filter bar, validation, table (sort, search, column choice,
 * totals), chart and exports all come from the report's definition, so a new report needs no screen.
 */
@Component({
  selector: 'app-report-run-page',
  imports: [
    CdkMenuTrigger,
    FormsModule,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiChart,
    UiDatePicker,
    UiEmptyState,
    UiFormField,
    UiIcon,
    UiInput,
    UiMenu,
    UiMenuItem,
    UiMenuSeparator,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
    UiSwitch,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block report-print' },
  template: `
    @if (loadError()) {
      <ui-page-header title="Report" [breadcrumbs]="[{ label: 'Reports', link: '/reports' }]" />
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't open this report"
          [description]="loadError()!"
        >
          <a uiButton variant="outline" routerLink="/reports" icon="arrow-left">All reports</a>
        </ui-empty-state>
      </ui-card>
    } @else if (!def()) {
      <ui-skeleton class="mb-4 h-10 w-72" />
      <ui-skeleton class="mb-6 h-28 w-full rounded-lg" />
      <ui-skeleton class="h-72 w-full rounded-lg" />
    } @else {
      @let d = def()!;
      <ui-page-header
        [title]="d.title"
        [description]="d.description"
        [breadcrumbs]="[{ label: 'Reports', link: '/reports' }, { label: d.category }]"
      >
        <div class="flex flex-wrap gap-2 print:hidden">
          <button uiButton variant="outline" icon="filter" [cdkMenuTriggerFor]="viewsMenu">
            Saved views
            @if (views().length) {
              <span class="ml-1 rounded bg-surface-3 px-1.5 text-xs">{{ views().length }}</span>
            }
          </button>
          <button
            uiButton
            variant="outline"
            icon="download"
            [cdkMenuTriggerFor]="exportMenu"
            [disabled]="!result()?.row_count"
            [loading]="exporting()"
          >
            Export
          </button>
          <button
            uiButton
            variant="outline"
            icon="printer"
            [disabled]="!result()?.row_count"
            (click)="print()"
          >
            Print
          </button>
        </div>
      </ui-page-header>

      <ng-template #viewsMenu>
        <ui-menu>
          @for (v of views(); track v.id) {
            <button
              uiMenuItem
              [icon]="v.shared ? 'users' : 'filter'"
              (cdkMenuItemTriggered)="apply(v)"
            >
              {{ v.name }}
              @if (!v.mine) {
                <span class="ml-1 text-xs text-fg-subtle">· {{ v.owner_name }}</span>
              }
            </button>
          } @empty {
            <p class="px-3 py-2 text-sm text-fg-muted">No saved views yet.</p>
          }
          <ui-menu-separator />
          <button uiMenuItem icon="plus" (cdkMenuItemTriggered)="saveView()">
            Save current filters…
          </button>
          @for (v of myViews(); track v.id) {
            <button uiMenuItem icon="trash" tone="danger" (cdkMenuItemTriggered)="deleteView(v)">
              Delete “{{ v.name }}”
            </button>
          }
        </ui-menu>
      </ng-template>
      <ng-template #exportMenu>
        <ui-menu>
          <button uiMenuItem icon="file-text" (cdkMenuItemTriggered)="exportAs('xlsx')">
            Excel (.xlsx)
          </button>
          <button uiMenuItem icon="file-text" (cdkMenuItemTriggered)="exportAs('csv')">CSV</button>
        </ui-menu>
      </ng-template>

      <!-- Filters -->
      <ui-card class="mb-5 print:hidden">
        <form class="flex flex-col gap-4" (ngSubmit)="run()" novalidate aria-label="Report filters">
          @if (d.needs_year || d.params.length) {
            <div class="grid gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
              @for (p of d.params; track p.key) {
                @switch (p.kind) {
                  @case ('date_range') {
                    @let k = paramKeys(p);
                    <div class="sm:col-span-2">
                      <div class="mb-1.5 flex items-center justify-between gap-2">
                        <span class="text-sm font-medium text-fg">
                          {{ p.label }}
                          @if (p.required) {
                            <span class="text-danger" aria-hidden="true">*</span>
                          }
                        </span>
                        <span class="flex flex-wrap gap-1">
                          @for (pr of presets; track pr.label) {
                            <button
                              type="button"
                              class="rounded px-1.5 py-0.5 text-xs text-fg-muted hover:bg-surface-2 hover:text-fg"
                              (click)="preset(p, pr)"
                            >
                              {{ pr.label }}
                            </button>
                          }
                        </span>
                      </div>
                      <div class="grid grid-cols-2 gap-2">
                        <ui-form-field [error]="errors()[k[0]]">
                          <ui-date-picker
                            [id]="'f-' + k[0]"
                            [attr.aria-label]="p.label + ' from'"
                            [ngModel]="values()[k[0]] ?? null"
                            [ngModelOptions]="{ standalone: true }"
                            (ngModelChange)="set(k[0], $event)"
                            [max]="values()[k[1]] || undefined"
                          />
                        </ui-form-field>
                        <ui-form-field [error]="errors()[k[1]]">
                          <ui-date-picker
                            [id]="'f-' + k[1]"
                            [attr.aria-label]="p.label + ' to'"
                            [ngModel]="values()[k[1]] ?? null"
                            [ngModelOptions]="{ standalone: true }"
                            (ngModelChange)="set(k[1], $event)"
                            [min]="values()[k[0]] || undefined"
                          />
                        </ui-form-field>
                      </div>
                    </div>
                  }
                  @case ('date') {
                    <ui-form-field
                      [label]="p.label"
                      [for]="'f-' + p.key"
                      [required]="p.required"
                      [error]="errors()[p.key]"
                      [hint]="p.help"
                    >
                      <ui-date-picker
                        [id]="'f-' + p.key"
                        [ngModel]="values()[p.key] ?? null"
                        [ngModelOptions]="{ standalone: true }"
                        (ngModelChange)="set(p.key, $event)"
                      />
                    </ui-form-field>
                  }
                  @case ('month') {
                    <ui-form-field
                      [label]="p.label"
                      [for]="'f-' + p.key"
                      [required]="p.required"
                      [error]="errors()[p.key]"
                      [hint]="p.help"
                    >
                      <input
                        uiInput
                        type="month"
                        [id]="'f-' + p.key"
                        [value]="values()[p.key] ?? ''"
                        (change)="set(p.key, $any($event.target).value)"
                      />
                    </ui-form-field>
                  }
                  @case ('number') {
                    <ui-form-field
                      [label]="p.label"
                      [for]="'f-' + p.key"
                      [required]="p.required"
                      [error]="errors()[p.key]"
                      [hint]="p.help"
                    >
                      <input
                        uiInput
                        type="number"
                        inputmode="numeric"
                        [id]="'f-' + p.key"
                        [attr.min]="p.min ?? null"
                        [attr.max]="p.max ?? null"
                        step="1"
                        [value]="values()[p.key] ?? ''"
                        (input)="set(p.key, $any($event.target).value)"
                      />
                    </ui-form-field>
                  }
                  @case ('bool') {
                    <div class="flex items-end pb-1.5">
                      <ui-switch
                        [checked]="values()[p.key] === 'true'"
                        (checkedChange)="set(p.key, $event ? 'true' : '')"
                        [description]="p.help"
                        >{{ p.label }}</ui-switch
                      >
                    </div>
                  }
                  @default {
                    @let opts = optionsFor(p, values());
                    <ui-form-field
                      [label]="p.label"
                      [for]="'f-' + p.key"
                      [required]="p.required"
                      [error]="errors()[p.key]"
                      [hint]="p.help"
                    >
                      <select
                        uiSelect
                        [id]="'f-' + p.key"
                        [disabled]="!opts.length && !p.options?.length"
                        (change)="set(p.key, $any($event.target).value)"
                      >
                        <option value="" [selected]="!values()[p.key]">
                          {{ p.required ? 'Choose…' : 'All' }}
                        </option>
                        @for (o of opts; track o.value) {
                          <option [value]="o.value" [selected]="o.value === values()[p.key]">
                            {{ o.label }}
                          </option>
                        }
                      </select>
                    </ui-form-field>
                  }
                }
              }
            </div>
          }
          <div class="flex flex-wrap items-center justify-between gap-3">
            <p class="text-sm text-fg-muted">
              @if (ctx.branch(); as b) {
                <span class="inline-flex items-center gap-1"
                  ><ui-icon name="school" [size]="14" />{{ b.name }}</span
                >
              }
              @if (d.needs_year) {
                <span class="ml-3 inline-flex items-center gap-1">
                  <ui-icon name="calendar" [size]="14" />{{
                    (result()?.year ?? d.year)?.name ?? 'No academic year'
                  }}
                </span>
              }
            </p>
            <div class="flex gap-2">
              <button uiButton variant="ghost" type="button" (click)="reset()">Reset</button>
              <button uiButton type="submit" icon="chart" [loading]="running()">Run report</button>
            </div>
          </div>
        </form>
      </ui-card>

      <!-- Print heading -->
      <div class="mb-3 hidden print:block">
        <p class="text-sm text-fg-muted">{{ ctx.tenant()?.name }} · {{ ctx.branch()?.name }}</p>
        <p class="text-sm text-fg-muted">{{ filterSummary() }}</p>
      </div>

      <!-- Results -->
      @if (runError()) {
        <ui-card>
          <ui-empty-state
            icon="circle-alert"
            title="Couldn't run the report"
            [description]="runError()!"
          >
            <button uiButton variant="outline" icon="rotate-ccw" (click)="run()">Try again</button>
          </ui-empty-state>
        </ui-card>
      } @else if (running() && !result()) {
        <ui-card><ui-skeleton class="h-64 w-full" /></ui-card>
      } @else if (result(); as r) {
        @if (r.truncated) {
          <div
            role="status"
            class="mb-4 flex items-center gap-2 rounded-lg border border-warning/40 bg-warning-soft px-4 py-3 text-sm text-fg print:hidden"
          >
            <ui-icon name="warning" [size]="16" class="text-warning" />
            Showing the first {{ r.row_count }} rows. Narrow the filters, or export to get up to
            20,000.
          </div>
        }

        @if (d.chart && r.rows.length > 1 && showChart()) {
          <ui-card class="mb-5 print:break-inside-avoid">
            <div class="mb-2 flex items-center justify-between">
              <h2 class="text-sm font-semibold text-fg">Chart</h2>
              <button
                uiButton
                size="sm"
                variant="ghost"
                class="print:hidden"
                (click)="showChart.set(false)"
              >
                Hide
              </button>
            </div>
            <ui-chart [option]="chart()" [height]="280" />
          </ui-card>
        }

        <ui-card flush>
          <div
            class="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 print:hidden"
          >
            <p class="text-sm text-fg-muted" aria-live="polite">
              <span class="font-medium text-fg">{{ shown().length }}</span>
              {{ shown().length === 1 ? 'row' : 'rows' }}
              @if (q()) {
                of {{ r.row_count }}
              }
              · generated {{ generated() }}
            </p>
            <div class="flex flex-wrap items-center gap-2">
              @if (d.chart && r.rows.length > 1 && !showChart()) {
                <button
                  uiButton
                  size="sm"
                  variant="ghost"
                  icon="chart"
                  (click)="showChart.set(true)"
                >
                  Show chart
                </button>
              }
              <div class="relative">
                <ui-icon
                  name="search"
                  [size]="14"
                  class="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-fg-subtle"
                />
                <input
                  uiInput
                  type="search"
                  class="h-8 w-48 pl-8 text-sm"
                  placeholder="Search rows…"
                  aria-label="Search rows"
                  [ngModel]="q()"
                  [ngModelOptions]="{ standalone: true }"
                  (ngModelChange)="q.set($event)"
                />
              </div>
              <button
                uiButton
                size="sm"
                variant="outline"
                icon="eye"
                [cdkMenuTriggerFor]="colsMenu"
              >
                Columns
              </button>
              <ng-template #colsMenu>
                <ui-menu>
                  @for (c of r.columns; track c.key) {
                    <button
                      uiMenuItem
                      [checked]="visible().has(c.key)"
                      (cdkMenuItemTriggered)="toggleColumn(c.key)"
                    >
                      {{ c.label }}
                    </button>
                  }
                </ui-menu>
              </ng-template>
            </div>
          </div>

          @if (!r.rows.length) {
            <ui-empty-state
              icon="inbox"
              title="Nothing to show"
              description="No records match these filters. Try a wider date range or fewer filters."
            />
          } @else {
            <div class="max-h-[70vh] overflow-auto print:max-h-none print:overflow-visible">
              <table class="w-full border-collapse text-left text-sm">
                <thead class="sticky top-0 z-[1] bg-surface-2/95 backdrop-blur">
                  <tr>
                    @for (c of cols(); track c.key) {
                      <th
                        scope="col"
                        class="border-b border-border px-4 py-2.5 text-xs font-medium whitespace-nowrap text-fg-muted"
                        [class.text-right]="alignOf(c.type) === 'right'"
                        [attr.aria-sort]="
                          sortKey() === c.key
                            ? sortDir() === 'asc'
                              ? 'ascending'
                              : 'descending'
                            : 'none'
                        "
                      >
                        <button
                          type="button"
                          class="inline-flex items-center gap-1 hover:text-fg"
                          (click)="sortBy(c.key)"
                        >
                          {{ c.label }}
                          <ui-icon
                            [name]="sortKey() === c.key ? 'chevron-down' : 'chevrons-up-down'"
                            [size]="13"
                            class="print:hidden"
                            [class.rotate-180]="sortKey() === c.key && sortDir() === 'asc'"
                            [class.opacity-40]="sortKey() !== c.key"
                          />
                        </button>
                      </th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (row of shown(); track $index) {
                    <tr class="hover:bg-surface-2">
                      @for (c of cols(); track c.key) {
                        <td
                          class="border-b border-border px-4 py-2 whitespace-nowrap text-fg"
                          [class.text-right]="alignOf(c.type) === 'right'"
                          [class.tabular-nums]="alignOf(c.type) === 'right'"
                        >
                          @let v = row[c.key];
                          @switch (c.type) {
                            @case ('badge') {
                              @if (v) {
                                <ui-badge [tone]="tone(v)">{{ humanize(str(v)) }}</ui-badge>
                              } @else {
                                <span class="text-fg-subtle">—</span>
                              }
                            }
                            @case ('bool') {
                              @if (v) {
                                <span class="inline-flex items-center gap-1 text-success"
                                  ><ui-icon name="check" [size]="14" />Yes</span
                                >
                              } @else {
                                <span class="text-fg-muted">No</span>
                              }
                            }
                            @case ('percent') {
                              <span [class.text-danger]="isLow(c, v)">{{ format(c, v) }}</span>
                            }
                            @default {
                              {{ format(c, v) }}
                            }
                          }
                        </td>
                      }
                    </tr>
                  }
                </tbody>
                @if (hasTotals()) {
                  <tfoot class="sticky bottom-0 bg-surface-2/95 backdrop-blur">
                    <tr>
                      @for (c of cols(); track c.key; let first = $first) {
                        <td
                          class="border-t-2 border-border px-4 py-2.5 font-semibold whitespace-nowrap text-fg"
                          [class.text-right]="alignOf(c.type) === 'right'"
                          [class.tabular-nums]="alignOf(c.type) === 'right'"
                        >
                          @if (c.total) {
                            {{ format(c, totalOf(c.key)) }}
                          } @else if (first) {
                            Total
                          }
                        </td>
                      }
                    </tr>
                  </tfoot>
                }
              </table>
            </div>
          }
        </ui-card>
      }
    }
  `,
})
export class ReportRunPage {
  readonly id = input.required<string>();

  protected readonly ctx = inject(TenantContext);
  private readonly api = inject(ReportsApi);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);

  protected readonly presets = PRESETS;
  protected readonly paramKeys = paramKeys;
  protected readonly optionsFor = optionsFor;
  protected readonly alignOf = alignOf;
  protected readonly humanize = humanize;

  protected readonly def = signal<ReportDefinition | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly values = signal<Values>({});
  protected readonly errors = signal<Errors>({});
  protected readonly result = signal<ReportResult | null>(null);
  protected readonly running = signal(false);
  protected readonly runError = signal<string | null>(null);
  protected readonly exporting = signal(false);
  protected readonly views = signal<ReportView[]>([]);
  protected readonly myViews = computed(() => this.views().filter((v) => v.mine));
  protected readonly q = signal('');
  protected readonly sortKey = signal<string | null>(null);
  protected readonly sortDir = signal<'asc' | 'desc'>('asc');
  protected readonly hidden = signal<Set<string> | null>(null);
  protected readonly showChart = signal(true);
  private seq = 0;

  private readonly context = computed(() => ({
    branch_id: this.ctx.branchId(),
    academic_year_id: this.ctx.academicYearId(),
  }));

  /** Columns shown: the user's choice, else the report's default (hidden ones off). */
  protected readonly visible = computed(() => {
    const r = this.result();
    if (!r) return new Set<string>();
    const h = this.hidden() ?? new Set(r.columns.filter((c) => c.hidden).map((c) => c.key));
    return new Set(r.columns.filter((c) => !h.has(c.key)).map((c) => c.key));
  });

  protected readonly cols = computed(() =>
    (this.result()?.columns ?? []).filter((c) => this.visible().has(c.key)),
  );

  protected readonly shown = computed(() => {
    const r = this.result();
    if (!r) return [];
    return sortRows(searchRows(r.rows, r.columns, this.q()), this.sortKey(), this.sortDir());
  });

  protected readonly hasTotals = computed(() => this.cols().some((c) => c.total));

  protected readonly generated = computed(() => {
    const r = this.result();
    return r
      ? new Intl.DateTimeFormat(this.ctx.locale(), {
          timeStyle: 'short',
          dateStyle: 'medium',
        }).format(new Date(r.generated_at))
      : '';
  });

  protected readonly filterSummary = computed(() => {
    const d = this.def();
    const r = this.result();
    if (!d || !r) return '';
    const parts: string[] = [];
    for (const p of d.params) {
      if (p.kind === 'date_range') {
        const [f, t] = paramKeys(p);
        if (r.values[f]) parts.push(`${p.label}: ${r.values[f]} – ${r.values[t]}`);
        continue;
      }
      const v = r.values[p.key];
      if (!v) continue;
      const label = p.options?.find((o) => o.value === v)?.label ?? v;
      parts.push(`${p.label}: ${label}`);
    }
    if (r.year) parts.push(`Year: ${r.year.name}`);
    return parts.join(' · ');
  });

  protected readonly chart = computed<EChartsCoreOption>(() => {
    const d = this.def();
    const r = this.result();
    if (!d?.chart || !r) return {};
    const c = d.chart;
    const byKey = new Map(r.columns.map((x) => [x.key, x]));
    const xCol = byKey.get(c.x);
    const rows = this.shown();
    return {
      tooltip: { trigger: 'axis' },
      legend: { top: 0, data: c.y.map((k) => byKey.get(k)?.label ?? k) },
      grid: { left: 8, right: 16, top: 36, bottom: 8, containLabel: true },
      xAxis: {
        type: 'category',
        data: rows.map((row) => (xCol ? this.format(xCol, row[c.x]) : String(row[c.x] ?? ''))),
        axisLabel: { hideOverlap: true },
      },
      yAxis: { type: 'value' },
      series: c.y.map((k) => {
        const col = byKey.get(k);
        return {
          name: col?.label ?? k,
          type: c.type,
          smooth: c.type === 'line',
          barMaxWidth: 28,
          data: rows.map((row) => {
            const v = row[k];
            return typeof v === 'number' ? (col?.type === 'money' ? v / 100 : v) : 0;
          }),
        };
      }),
    };
  });

  constructor() {
    // Load the definition when the report or the campus/year changes, then run it with the URL's filters.
    effect(() => {
      const id = this.id();
      const ctx = this.context();
      untracked(() => void this.load(id, ctx));
    });
  }

  private async load(
    id: string,
    ctx: { branch_id: string | null; academic_year_id: string | null },
  ): Promise<void> {
    const mine = ++this.seq;
    this.loadError.set(null);
    try {
      const d = await firstValueFrom(this.api.describe(id, ctx));
      if (mine !== this.seq) return;
      const fromUrl = clean(d, this.route.snapshot.queryParams as Values);
      this.def.set(d);
      const start = reconcile(d, { ...d.values, ...fromUrl });
      this.values.set(start);
      this.errors.set({});
      // A shared link can carry a filter that no longer applies (e.g. a class from another year).
      if (Object.entries(fromUrl).some(([k, v]) => v && start[k] !== v))
        this.toast.info('Some filters from the link no longer apply and were reset.');
      this.result.set(null);
      this.hidden.set(null);
      this.api
        .views(id)
        .subscribe({ next: (v) => this.views.set(v), error: () => this.views.set([]) });
      // Run straight away when the filters are complete (defaults or a shared link).
      // A link with invalid filters shows its errors; a fresh report with blanks just waits.
      const invalid = Object.keys(validate(d, start)).length > 0;
      if (!invalid || Object.keys(fromUrl).length) await this.run();
    } catch (e) {
      if (mine !== this.seq) return;
      const p = toProblem(e);
      this.loadError.set(
        p.status === 404
          ? 'This report doesn’t exist.'
          : p.status === 403
            ? 'You don’t have access to this report.'
            : (p.detail ?? 'Please try again.'),
      );
    }
  }

  protected set(key: string, value: string | null): void {
    const d = this.def();
    if (!d) return;
    this.values.update((v) => reconcile(d, { ...v, [key]: value ?? '' }));
    this.errors.update((e) => {
      const { [key]: _, ...rest } = e;
      return rest;
    });
  }

  protected preset(p: ReportParam, pr: Preset): void {
    const [f, t] = paramKeys(p);
    const [from, to] = pr.range();
    this.set(f, from);
    this.set(t, to);
  }

  protected reset(): void {
    const d = this.def();
    if (!d) return;
    this.values.set({ ...d.values });
    this.errors.set({});
    void this.router.navigate([], { queryParams: {}, replaceUrl: true });
  }

  async run(): Promise<void> {
    const d = this.def();
    if (!d) return;
    const v = clean(d, this.values());
    const errs = validate(d, v);
    this.errors.set(errs);
    if (Object.keys(errs).length) {
      document.getElementById('f-' + Object.keys(errs)[0])?.focus();
      return;
    }
    const mine = ++this.seq;
    this.running.set(true);
    this.runError.set(null);
    void this.router.navigate([], { queryParams: v, replaceUrl: true });
    try {
      const r = await firstValueFrom(this.api.run(d.id, this.context(), v));
      if (mine !== this.seq) return;
      this.result.set(r);
      this.values.update((cur) => ({ ...r.values, ...clean(d, cur) }));
    } catch (e) {
      if (mine !== this.seq) return;
      const p = toProblem(e);
      if (p.errors?.length) {
        // Field errors belong next to their filter; context errors (campus, year) are shown as the message.
        const byField: Errors = {};
        const keys = new Set(d.params.flatMap(paramKeys));
        const other: string[] = [];
        for (const f of p.errors)
          keys.has(f.field) ? (byField[f.field] = f.message) : other.push(f.message);
        this.errors.set(byField);
        if (other.length) this.runError.set(other.join(' '));
        else this.result.set(null);
      } else {
        this.runError.set(p.detail ?? 'Please try again.');
      }
    } finally {
      if (mine === this.seq) this.running.set(false);
    }
  }

  protected sortBy(key: string): void {
    if (this.sortKey() !== key) {
      this.sortKey.set(key);
      this.sortDir.set('asc');
    } else if (this.sortDir() === 'asc') this.sortDir.set('desc');
    else this.sortKey.set(null);
  }

  protected toggleColumn(key: string): void {
    const now = new Set(
      this.result()!
        .columns.map((c) => c.key)
        .filter((k) => !this.visible().has(k)),
    );
    if (now.has(key)) now.delete(key);
    else if (this.visible().size > 1) now.add(key);
    this.hidden.set(now);
  }

  /** Totals follow the rows on screen: the server's when unfiltered, else a sum of what's shown. */
  protected totalOf(key: string): number {
    const r = this.result();
    if (!r) return 0;
    if (!this.q() && r.totals && key in r.totals) return r.totals[key];
    return sumOf(this.shown(), key);
  }

  protected str(v: Cell): string {
    return v == null ? '' : String(v);
  }

  protected tone(v: Cell) {
    const s = this.str(v);
    if (s === 'low' || s === 'out' || s === 'fail') return s === 'low' ? 'warning' : 'danger';
    if (s === 'ok' || s === 'pass') return 'success';
    return statusTone(s);
  }

  /** Attendance and pass rates under 75% are highlighted. */
  protected isLow(c: ReportColumn, v: Cell): boolean {
    return typeof v === 'number' && v < 75 && /percent|pass_rate|attendance/.test(c.key);
  }

  protected format(c: ReportColumn, v: Cell): string {
    if (v == null || v === '') return '—';
    const locale = this.ctx.locale();
    switch (c.type) {
      case 'money':
        return typeof v === 'number'
          ? new Intl.NumberFormat(locale, {
              style: 'currency',
              currency: this.result()?.currency || this.ctx.currency(),
              minimumFractionDigits: v % 100 ? 2 : 0,
              maximumFractionDigits: 2,
            }).format(v / 100)
          : String(v);
      case 'number':
        return typeof v === 'number' ? new Intl.NumberFormat(locale).format(v) : String(v);
      case 'percent':
        return typeof v === 'number' ? `${v.toFixed(1)}%` : String(v);
      case 'date': {
        const s = String(v);
        const d = new Date(s.length === 10 ? s + 'T00:00:00' : s);
        return isNaN(d.getTime())
          ? s
          : new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(d);
      }
      case 'datetime': {
        const d = new Date(String(v));
        return isNaN(d.getTime())
          ? String(v)
          : new Intl.DateTimeFormat(locale, {
              dateStyle: 'medium',
              timeStyle: 'short',
              timeZone: this.result()?.timezone || undefined,
            }).format(d);
      }
      case 'badge':
        return humanize(String(v));
      case 'bool':
        return v ? 'Yes' : 'No';
      default:
        return String(v);
    }
  }

  protected async exportAs(format: 'csv' | 'xlsx'): Promise<void> {
    const d = this.def();
    if (!d || this.exporting()) return;
    if (this.auth.isDemo()) {
      this.toast.info('Exports need the live server', 'Demo mode has no API to build the file.');
      return;
    }
    this.exporting.set(true);
    try {
      const blob = await firstValueFrom(
        this.api.export(d.id, this.context(), clean(d, this.values()), format),
      );
      const stamp = new Date().toISOString().slice(0, 10);
      saveBlob(blob, `${d.id.replace('.', '-')}-${stamp}.${format}`);
    } catch (e) {
      let detail = 'Please try again.';
      const err = e as { error?: unknown };
      if (err?.error instanceof Blob) {
        try {
          const body = JSON.parse(await err.error.text()) as {
            detail?: string;
            errors?: { message: string }[];
          };
          detail = body.errors?.[0]?.message ?? body.detail ?? detail;
        } catch {
          /* not JSON */
        }
      } else detail = toProblem(e).detail ?? detail;
      this.toast.error("Couldn't export", detail);
    } finally {
      this.exporting.set(false);
    }
  }

  protected print(): void {
    window.print();
  }

  protected apply(v: ReportView): void {
    const d = this.def();
    if (!d) return;
    this.values.set(reconcile(d, { ...d.values, ...clean(d, v.params) }));
    void this.run();
  }

  protected async saveView(): Promise<void> {
    const d = this.def();
    if (!d) return;
    const ref = this.dialogs.open<ReportView, SaveViewData, SaveViewDialog>(SaveViewDialog, {
      reportId: d.id,
      params: clean(d, this.values()),
    });
    const v = await firstValueFrom(ref.closed);
    if (v) {
      this.views.update((l) => [...l, v].sort((a, b) => a.name.localeCompare(b.name)));
      this.toast.success('View saved', `“${v.name}” is in your saved views.`);
    }
  }

  protected async deleteView(v: ReportView): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: 'Delete this view?',
      message: `“${v.name}” will be removed${v.shared ? ' for everyone it was shared with' : ''}.`,
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    this.api.deleteView(v.id).subscribe({
      next: () => this.views.update((l) => l.filter((x) => x.id !== v.id)),
      error: (e) => this.toast.error("Couldn't delete", toProblem(e).detail ?? 'Please try again.'),
    });
  }
}
