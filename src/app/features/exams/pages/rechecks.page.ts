import { DatePipe } from '@angular/common';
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
  DrawerService,
  type TabItem,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiFormField,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
  UiTabs,
} from '../../../shared/ui';
import { RecheckDrawer, type RecheckDrawerData } from '../components/recheck.drawer';
import { ExamsApi } from '../data-access/exams.api';
import {
  changeText,
  RECHECK_STATUS,
  type Recheck,
  type RecheckFilter,
  type RecheckList,
  resolveBody,
} from '../data-access/recheck.models';

const DONE: Record<string, string> = {
  changed: 'Marks changed; the result was worked out again',
  unchanged: 'Recheck closed: marks unchanged',
  rejected: 'Recheck rejected',
};

/** `/exams/rechecks` — paper recheck requests from families (E9), for subject teachers and approvers. */
@Component({
  selector: 'app-rechecks-page',
  imports: [
    DatePipe,
    FormsModule,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiFormField,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
    UiTabs,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Recheck requests"
      description="Families ask for a paper to be checked again after results are published. Decide each one; a changed mark updates the result."
      [breadcrumbs]="[{ label: 'Exams', link: '/exams' }, { label: 'Recheck requests' }]"
    />

    <div class="mb-4 flex flex-wrap items-end justify-between gap-3">
      <ui-tabs [tabs]="tabs()" [active]="status()" (activeChange)="pick($event)" />
      @if (exams().length > 1 || exam()) {
        <ui-form-field label="Exam" for="rc-exam" class="w-64">
          <select uiSelect id="rc-exam" [ngModel]="exam() ?? ''" (ngModelChange)="setExam($event)">
            <option value="">All exams</option>
            @for (x of exams(); track x.id) {
              <option [value]="x.id">{{ x.name }}</option>
            }
          </select>
        </ui-form-field>
      }
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the rechecks" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!list()) {
      <ui-card><ui-skeleton class="h-64 w-full" /></ui-card>
    } @else if (!list()!.items.length) {
      <ui-card>
        <ui-empty-state
          icon="circle-check"
          [title]="status() === 'open' ? 'Nothing waiting' : 'No recheck requests'"
          description="Open a recheck window on an exam's results page; families then ask from the parent app."
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <table class="w-full text-sm">
          <caption class="sr-only">
            Recheck requests
          </caption>
          <thead>
            <tr class="border-b border-border text-left text-xs text-fg-muted">
              <th scope="col" class="px-4 py-2 font-medium sm:pl-5">Student</th>
              <th scope="col" class="px-2 py-2 font-medium">Paper</th>
              <th scope="col" class="hidden px-2 py-2 font-medium lg:table-cell">Reason</th>
              <th scope="col" class="px-2 py-2 text-right font-medium">Marks</th>
              <th scope="col" class="px-2 py-2 font-medium">Status</th>
              <th scope="col" class="px-4 py-2 sm:pr-5"><span class="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            @for (r of list()!.items; track r.id) {
              <tr class="border-b border-border align-top last:border-0">
                <td class="px-4 py-2.5 sm:pl-5">
                  <p class="font-medium text-fg">{{ r.full_name }}</p>
                  <p class="text-xs text-fg-muted">
                    {{ r.class_name }} {{ r.section_name }}
                    @if (r.roll_no) {
                      · Roll {{ r.roll_no }}
                    }
                    · {{ r.created_at | date: 'MMM d' }}
                  </p>
                </td>
                <td class="px-2 py-2.5">
                  <p class="text-fg">{{ r.subject_name }}</p>
                  <p class="text-xs text-fg-muted">{{ r.exam_name }}</p>
                </td>
                <td class="hidden max-w-xs px-2 py-2.5 text-fg-muted lg:table-cell">
                  <p class="line-clamp-2">{{ r.reason }}</p>
                </td>
                <td class="px-2 py-2.5 text-right whitespace-nowrap tabular-nums">
                  {{ change(r) }}
                </td>
                <td class="px-2 py-2.5">
                  <ui-badge [tone]="statusOf[r.status].tone">{{
                    statusOf[r.status].label
                  }}</ui-badge>
                </td>
                <td class="px-4 py-2.5 text-right sm:pr-5">
                  <button
                    uiButton
                    size="sm"
                    [variant]="r.can_decide ? 'primary' : 'ghost'"
                    [attr.aria-label]="
                      (r.can_decide ? 'Decide' : 'View') +
                      ' recheck: ' +
                      r.full_name +
                      ', ' +
                      r.subject_name
                    "
                    (click)="open(r)"
                  >
                    {{ r.can_decide ? 'Decide' : 'View' }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </ui-card>
    }
  `,
})
export class RechecksPage {
  private readonly api = inject(ExamsApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  /** `?exam=` narrows to one exam (linked from its results page). */
  readonly examParam = input<string | undefined>(undefined, { alias: 'exam' });

  protected readonly statusOf = RECHECK_STATUS;
  protected readonly change = changeText;
  protected readonly status = signal<RecheckFilter>('open');
  protected readonly exam = signal<string | undefined>(undefined);
  protected readonly list = signal<RecheckList | null>(null);
  protected readonly error = signal<string | null>(null);
  /** Exams seen in the unfiltered list, for the exam filter. */
  private readonly seen = signal<{ id: string; name: string }[]>([]);
  protected readonly exams = computed(() => this.seen());

  protected readonly tabs = computed<TabItem[]>(() => {
    const c = this.list()?.counts ?? {};
    const open = (c.pending ?? 0) + (c.in_review ?? 0);
    const closed = (c.changed ?? 0) + (c.unchanged ?? 0) + (c.rejected ?? 0) + (c.cancelled ?? 0);
    return [
      { id: 'open', label: 'To decide', count: open },
      { id: 'closed', label: 'Decided', count: closed },
      { id: '', label: 'All', count: open + closed },
    ];
  });

  constructor() {
    effect(() => {
      const x = this.examParam();
      untracked(() => {
        this.exam.set(x || undefined);
        void this.load();
      });
    });
  }

  protected pick(id: string): void {
    this.status.set(id as RecheckFilter);
    void this.load();
  }

  protected setExam(id: string): void {
    void this.router.navigate([], { queryParams: { exam: id || null }, replaceUrl: true });
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.list.set(null);
    try {
      const out = await firstValueFrom(
        this.api.rechecks({ exam_id: this.exam(), status: this.status() }),
      );
      this.list.set(out);
      const byId = new Map(this.seen().map((x) => [x.id, x]));
      for (const r of out.items) byId.set(r.exam_id, { id: r.exam_id, name: r.exam_name });
      this.seen.set([...byId.values()]);
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Please try again.');
    }
  }

  protected open(r: Recheck): void {
    this.drawer
      .open<boolean, RecheckDrawerData, RecheckDrawer>(
        RecheckDrawer,
        {
          recheck: r,
          review: () => firstValueFrom(this.api.reviewRecheck(r.id)),
          resolve: async (input) => {
            const out = await firstValueFrom(
              this.api.resolveRecheck(r.id, resolveBody(input, r.assessment_mode)),
            );
            this.toast.success(DONE[out.status] ?? 'Saved');
            return out;
          },
        },
        '32rem',
      )
      .closed.subscribe((changed) => {
        if (changed) void this.load();
      });
  }
}
