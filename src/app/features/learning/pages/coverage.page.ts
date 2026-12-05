import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import {
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
} from '../../../shared/ui';
import { LearningNav } from '../components/learning-nav';
import { PlansApi } from '../data-access/plans.api';
import type { Coverage } from '../data-access/plans.models';

/** `/learning/syllabus` — syllabus coverage of every section subject this year. */
@Component({
  selector: 'app-coverage-page',
  imports: [
    DatePipe,
    FormsModule,
    LearningNav,
    RouterLink,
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
      title="Syllabus coverage"
      description="How far each section has got through its syllabus, from lessons marked done."
      [breadcrumbs]="[{ label: 'Learning', link: '/learning' }, { label: 'Syllabus' }]"
    />
    <app-learning-nav />

    <div class="mb-4 flex flex-wrap gap-3">
      <select
        uiSelect
        class="sm:w-48!"
        aria-label="Class"
        [ngModel]="classId()"
        (ngModelChange)="classId.set($event)"
      >
        <option value="">All classes</option>
        @for (c of classes(); track c.id) {
          <option [value]="c.id">{{ c.name }}</option>
        }
      </select>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load coverage" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (rows() === null) {
      <ui-card
        ><div class="flex flex-col gap-2">
          @for (i of [1, 2, 3]; track i) {
            <ui-skeleton class="h-12" />
          }</div
      ></ui-card>
    } @else if (!shown().length) {
      <ui-card>
        <ui-empty-state
          icon="book-open"
          title="No classes to show"
          description="Coverage appears for the subjects taught this year."
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-border text-left text-xs text-fg-muted">
                <th class="px-4 py-2.5 font-medium">Section</th>
                <th class="px-4 py-2.5 font-medium">Subject</th>
                <th class="px-4 py-2.5 font-medium">Topics covered</th>
                <th class="px-4 py-2.5 font-medium">Periods</th>
                <th class="px-4 py-2.5 font-medium">Lessons</th>
                <th class="px-4 py-2.5 font-medium">Last taught</th>
                <th class="px-4 py-2.5"><span class="sr-only">Open</span></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (r of shown(); track r.section_id + r.subject_id) {
                <tr
                  [attr.data-testid]="
                    'cov-' + r.class_name + ' ' + r.section_name + ' ' + r.subject_name
                  "
                >
                  <td class="px-4 py-3 font-medium text-fg">
                    {{ r.class_name }} {{ r.section_name }}
                  </td>
                  <td class="px-4 py-3 text-fg">{{ r.subject_name }}</td>
                  <td class="px-4 py-3">
                    @if (r.topics) {
                      <div class="flex items-center gap-2">
                        <div
                          class="h-2 w-24 overflow-hidden rounded-full bg-surface-2"
                          role="progressbar"
                          [attr.aria-valuenow]="r.percent"
                          aria-valuemin="0"
                          aria-valuemax="100"
                          [attr.aria-label]="r.subject_name + ' coverage'"
                        >
                          <div
                            class="h-full rounded-full bg-primary-600"
                            [style.width.%]="r.percent"
                          ></div>
                        </div>
                        <span class="text-fg"
                          >{{ r.covered }}/{{ r.topics }} · {{ r.percent }}%</span
                        >
                      </div>
                    } @else {
                      <span class="text-fg-muted">No syllabus</span>
                    }
                  </td>
                  <td class="px-4 py-3 text-fg">
                    {{ r.done_periods }}{{ r.planned_periods ? ' / ' + r.planned_periods : '' }}
                  </td>
                  <td class="px-4 py-3">
                    <div class="flex flex-wrap gap-1">
                      @if (r.overdue) {
                        <ui-badge tone="danger">{{ r.overdue }} overdue</ui-badge>
                      }
                      @if (r.upcoming) {
                        <ui-badge tone="info">{{ r.upcoming }} planned</ui-badge>
                      }
                      @if (!r.overdue && !r.upcoming) {
                        <span class="text-fg-muted">—</span>
                      }
                    </div>
                  </td>
                  <td class="px-4 py-3 text-fg-muted">
                    {{ r.last_done ? (r.last_done | date: 'd MMM') : '—' }}
                  </td>
                  <td class="px-4 py-3 text-right">
                    <a
                      uiButton
                      variant="outline"
                      size="sm"
                      [routerLink]="['/learning/syllabus', r.class_id, r.subject_id]"
                      [queryParams]="{ section: r.section_id }"
                      >Syllabus</a
                    >
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </ui-card>
    }
  `,
})
export class CoveragePage {
  private readonly api = inject(PlansApi);
  protected readonly rows = signal<Coverage[] | null>(null);
  protected readonly classId = signal('');
  protected readonly classes = computed(() => {
    const out = new Map<string, string>();
    for (const r of this.rows() ?? []) out.set(r.class_id, r.class_name);
    return [...out].map(([id, name]) => ({ id, name }));
  });
  protected readonly shown = computed(() =>
    (this.rows() ?? []).filter((r) => !this.classId() || r.class_id === this.classId()),
  );
  protected readonly error = signal<string | null>(null);

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.rows.set(null);
    try {
      this.rows.set(await firstValueFrom(this.api.coverage()));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }
}
