import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { toProblem } from '../../../core/http/api.models';
import {
  UiButton,
  UiCard,
  UiEmptyState,
  UiIcon,
  UiInput,
  UiPageHeader,
  UiSkeleton,
  type IconName,
} from '../../../shared/ui';
import { groupByCategory, type ReportEntry } from '../data-access/report.models';
import { ReportsApi } from '../data-access/reports.api';

const ICONS: Record<string, IconName> = {
  Students: 'users',
  Attendance: 'calendar-check',
  Fees: 'receipt',
  'Exams & results': 'graduation-cap',
  'Staff & payroll': 'wallet',
  Admissions: 'user-plus',
  Finance: 'landmark',
  'Library, transport & hostel': 'library',
  Inventory: 'archive',
};

/** `/reports` — every report the user may run, grouped and searchable (M23, API D092). */
@Component({
  selector: 'app-reports-page',
  imports: [
    FormsModule,
    RouterLink,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiInput,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Reports"
      description="Pick a report, set its filters, then view, chart, print or download it as Excel or CSV."
    >
      <div class="relative w-full sm:w-72">
        <ui-icon
          name="search"
          [size]="16"
          class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-subtle"
        />
        <input
          uiInput
          type="search"
          class="pl-9"
          placeholder="Find a report…"
          aria-label="Find a report"
          [ngModel]="q()"
          (ngModelChange)="q.set($event)"
        />
      </div>
    </ui-page-header>

    @if (error()) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load reports" [description]="error()!">
          <button uiButton variant="outline" icon="rotate-ccw" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!list()) {
      <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        @for (i of [1, 2, 3, 4, 5, 6]; track i) {
          <ui-skeleton class="h-24 rounded-lg" />
        }
      </div>
    } @else {
      @for (g of groups(); track g.title) {
        <section class="mb-7" [attr.aria-labelledby]="'cat-' + $index">
          <h2
            [id]="'cat-' + $index"
            class="mb-3 flex items-center gap-2 text-sm font-semibold tracking-wide text-fg-muted uppercase"
          >
            <ui-icon [name]="icon(g.title)" [size]="16" />
            {{ g.title }}
            <span class="font-normal normal-case">· {{ g.items.length }}</span>
          </h2>
          <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            @for (r of g.items; track r.id) {
              <a
                [routerLink]="r.link ? r.link : ['/reports', r.id]"
                class="group flex h-full flex-col rounded-lg border border-border bg-surface p-4 transition-colors hover:border-primary-300 hover:bg-primary-50/60 focus-visible:outline-2 focus-visible:outline-ring dark:hover:bg-primary-900/20"
              >
                <span class="flex items-start justify-between gap-2">
                  <span class="font-medium text-fg">{{ r.title }}</span>
                  <ui-icon
                    [name]="r.link ? 'arrow-right' : 'chart'"
                    [size]="16"
                    class="mt-0.5 shrink-0 text-fg-subtle group-hover:text-primary-600"
                  />
                </span>
                <span class="mt-1 text-sm text-fg-muted">{{ r.description }}</span>
              </a>
            }
          </div>
        </section>
      } @empty {
        <ui-card>
          @if (q()) {
            <ui-empty-state
              icon="search"
              title="No report matches"
              [description]="'Nothing found for “' + q() + '”.'"
            >
              <button uiButton variant="outline" (click)="q.set('')">Clear search</button>
            </ui-empty-state>
          } @else {
            <ui-empty-state
              icon="chart"
              title="No reports for your role"
              description="Ask the school owner if you need access to a report."
            />
          }
        </ui-card>
      }
    }
  `,
})
export class ReportsPage {
  private readonly api = inject(ReportsApi);
  protected readonly list = signal<ReportEntry[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly q = signal('');

  protected readonly groups = computed(() => {
    const words = this.q().toLowerCase().split(/\s+/).filter(Boolean);
    const all = this.list() ?? [];
    const hits = words.length
      ? all.filter((r) => {
          const t = `${r.title} ${r.description} ${r.category}`.toLowerCase();
          return words.every((w) => t.includes(w));
        })
      : all;
    return groupByCategory(hits);
  });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.error.set(null);
    this.list.set(null);
    this.api.catalog().subscribe({
      next: (l) => this.list.set(l),
      error: (e) => this.error.set(toProblem(e).detail ?? 'Please try again.'),
    });
  }

  protected icon(category: string): IconName {
    return ICONS[category] ?? 'chart';
  }
}
