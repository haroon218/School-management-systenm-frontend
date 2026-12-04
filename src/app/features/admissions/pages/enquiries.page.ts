import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import {
  DrawerService,
  type TableColumn,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiEmptyState,
  UiFilterBar,
  UiIcon,
  UiPageHeader,
  UiSkeleton,
  formatDate,
  todayIso,
} from '../../../shared/ui';
import { AdmissionsNav } from '../components/admissions-nav';
import { EnquiryDetailDrawer, type EnquiryDetailResult } from '../components/enquiry-detail.drawer';
import { openApplication, openEnquiry } from '../components/open';
import { AdmissionsApi } from '../data-access/admissions.api';
import {
  ADM_ERRORS,
  type Enquiry,
  ENQUIRY_STATUS,
  type EnquiryStatus,
  type EnquirySummary,
  isDue,
  PIPELINE,
  SOURCE_LABEL,
} from '../data-access/admissions.models';

/** `/admissions/enquiries` — the enquiry pipeline as a board or a table, with follow-ups due. */
@Component({
  selector: 'app-enquiries-page',
  imports: [
    AdmissionsNav,
    DatePipe,
    UiBadge,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiFilterBar,
    UiIcon,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Admissions"
      description="Follow up enquiries and turn them into applications."
    >
      <button uiButton icon="plus" [loading]="opening()" (click)="create()">New enquiry</button>
    </ui-page-header>
    <app-admissions-nav />

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <ui-filter-bar
        class="min-w-0 flex-1"
        placeholder="Search child, parent or phone"
        [search]="q()"
        (searchChange)="setQ($event)"
      />
      <button
        uiButton
        size="sm"
        [variant]="dueOnly() ? 'primary' : 'outline'"
        icon="clock"
        [attr.aria-pressed]="dueOnly()"
        (click)="toggleDue()"
      >
        Due follow-ups{{ dueCount() ? ' (' + dueCount() + ')' : '' }}
      </button>
      <div class="inline-flex rounded-md border border-border p-0.5" role="group" aria-label="View">
        @for (v of views; track v.id) {
          <button
            type="button"
            class="rounded px-2.5 py-1 text-sm"
            [class]="
              view() === v.id ? 'bg-surface-3 font-medium text-fg' : 'text-fg-muted hover:text-fg'
            "
            [attr.aria-pressed]="view() === v.id"
            (click)="view.set(v.id)"
          >
            {{ v.label }}
          </button>
        }
      </div>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load enquiries" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!items()) {
      <ui-card><ui-skeleton class="h-72 w-full" /></ui-card>
    } @else if (!items()!.length) {
      <ui-card>
        <ui-empty-state
          icon="user-plus"
          [title]="q() || dueOnly() ? 'No enquiries match' : 'No enquiries yet'"
          [description]="
            q() || dueOnly()
              ? 'Try another search or show every enquiry.'
              : 'Log families who call or walk in, then follow them up until they apply.'
          "
        />
      </ui-card>
    } @else if (view() === 'board') {
      <div
        class="grid auto-cols-[minmax(15rem,1fr)] grid-flow-col gap-3 overflow-x-auto pb-2"
        aria-label="Enquiry pipeline"
      >
        @for (col of columns(); track col.status) {
          <section
            class="flex min-h-40 flex-col rounded-lg bg-surface-2 p-2"
            [attr.aria-labelledby]="'col-' + col.status"
          >
            <h2
              [id]="'col-' + col.status"
              class="mb-2 flex items-center justify-between px-1 text-sm font-semibold text-fg"
            >
              <span class="flex items-center gap-2">
                <ui-badge [tone]="statusMeta[col.status].tone" dot>{{
                  statusMeta[col.status].label
                }}</ui-badge>
              </span>
              <span class="text-xs font-normal text-fg-muted tabular-nums">{{
                col.items.length
              }}</span>
            </h2>
            <ul class="flex flex-col gap-2">
              @for (e of col.items; track e.id) {
                <li>
                  <button
                    type="button"
                    class="w-full rounded-md border border-border bg-surface p-3 text-left shadow-xs transition-colors hover:border-primary-400"
                    [attr.aria-label]="e.student_name + ', ' + statusMeta[e.status].label"
                    (click)="open(e)"
                  >
                    <span class="block font-medium text-fg">{{ e.student_name }}</span>
                    <span class="mt-0.5 block text-xs text-fg-muted">
                      {{ e.guardian_name }}{{ e.class_name ? ' · ' + e.class_name : '' }}
                    </span>
                    <span class="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-fg-subtle">
                      <span>{{ sourceLabel[e.source] }}</span>
                      @if (e.assigned_name) {
                        <span aria-hidden="true">·</span><span>{{ e.assigned_name }}</span>
                      }
                    </span>
                    @if (
                      e.next_follow_up &&
                      (e.status === 'new' || e.status === 'contacted' || e.status === 'visited')
                    ) {
                      <span
                        class="mt-2 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs"
                        [class]="due(e) ? 'bg-warning-soft text-fg' : 'bg-surface-2 text-fg-muted'"
                      >
                        <ui-icon name="clock" [size]="12" />
                        {{ due(e) ? 'Due ' : 'Next ' }}{{ fmt(e.next_follow_up) }}
                      </span>
                    }
                  </button>
                </li>
              } @empty {
                <li class="px-1 py-4 text-center text-xs text-fg-subtle">None</li>
              }
            </ul>
          </section>
        }
      </div>
    } @else {
      <ui-card flush>
        <ui-data-table
          [columns]="tableColumns"
          [rows]="items()!"
          clickable
          (rowClick)="open($event)"
        >
          <ng-template uiCell="student_name" let-row>
            <span class="block font-medium text-fg">{{ row.student_name }}</span>
            <span class="block text-xs text-fg-muted"
              >{{ row.guardian_name }} · {{ row.phone }}</span
            >
          </ng-template>
          <ng-template uiCell="status" let-row>
            <ui-badge [tone]="statusMeta[row.status].tone" dot>{{
              statusMeta[row.status].label
            }}</ui-badge>
          </ng-template>
          <ng-template uiCell="source" let-row>{{ sourceLabel[row.source] }}</ng-template>
          <ng-template uiCell="next_follow_up" let-row>
            @if (row.next_follow_up) {
              <span [class]="due(row) ? 'font-medium text-warning' : ''">{{
                fmt(row.next_follow_up)
              }}</span>
            } @else {
              —
            }
          </ng-template>
          <ng-template uiCell="created_at" let-row>{{
            row.created_at | date: 'MMM d'
          }}</ng-template>
        </ui-data-table>
      </ui-card>
    }
    @if (cursor()) {
      <div class="mt-3 text-center">
        <button uiButton variant="ghost" size="sm" [loading]="more()" (click)="loadMore()">
          Load more
        </button>
      </div>
    }
  `,
})
export class EnquiriesPage {
  private readonly api = inject(AdmissionsApi);
  private readonly ctx = inject(TenantContext);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly statusMeta: Record<string, (typeof ENQUIRY_STATUS)[EnquiryStatus]> =
    ENQUIRY_STATUS;
  protected readonly sourceLabel: Record<string, string> = SOURCE_LABEL;
  protected readonly fmt = formatDate;
  private readonly today = todayIso();
  protected readonly views = [
    { id: 'board', label: 'Board' },
    { id: 'table', label: 'Table' },
  ] as const;
  protected readonly view = signal<'board' | 'table'>('board');
  protected readonly q = signal('');
  protected readonly dueOnly = signal(false);
  protected readonly items = signal<EnquirySummary[] | null>(null);
  protected readonly cursor = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly more = signal(false);
  protected readonly opening = signal(false);
  protected readonly dueCount = signal(0);
  private seq = 0;

  protected readonly tableColumns: TableColumn<EnquirySummary>[] = [
    { key: 'student_name', header: 'Child' },
    { key: 'class_name', header: 'Class', class: 'hidden sm:table-cell' },
    { key: 'status', header: 'Stage' },
    { key: 'source', header: 'Source', class: 'hidden md:table-cell' },
    { key: 'assigned_name', header: 'Assigned', class: 'hidden lg:table-cell' },
    { key: 'next_follow_up', header: 'Next follow-up' },
    { key: 'created_at', header: 'Logged', class: 'hidden md:table-cell' },
  ];

  protected readonly columns = computed(() =>
    PIPELINE.map((status) => ({
      status,
      items: (this.items() ?? []).filter((e) => e.status === status),
    })),
  );

  constructor() {
    effect(() => {
      this.ctx.branchId();
      untracked(() => void this.load());
    });
  }

  protected due(e: EnquirySummary): boolean {
    return isDue(e, this.today);
  }

  protected setQ(q: string): void {
    this.q.set(q);
    void this.load();
  }

  protected toggleDue(): void {
    this.dueOnly.update((v) => !v);
    void this.load();
  }

  async load(): Promise<void> {
    const branch = this.ctx.branchId();
    if (!branch) return;
    const mine = ++this.seq;
    this.error.set(null);
    this.items.set(null);
    try {
      const [p, s] = await Promise.all([
        firstValueFrom(
          this.api.enquiries({ branch_id: branch, q: this.q(), due: this.dueOnly(), limit: 100 }),
        ),
        firstValueFrom(this.api.summary(branch)),
      ]);
      if (mine !== this.seq) return;
      this.items.set(p.items);
      this.cursor.set(p.next_cursor);
      this.dueCount.set(s.follow_ups_due);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async loadMore(): Promise<void> {
    const mine = this.seq;
    this.more.set(true);
    try {
      const p = await firstValueFrom(
        this.api.enquiries({
          branch_id: this.ctx.branchId()!,
          q: this.q(),
          due: this.dueOnly(),
          limit: 100,
          cursor: this.cursor()!,
        }),
      );
      if (mine !== this.seq) return;
      this.items.update((i) => [...(i ?? []), ...p.items]);
      this.cursor.set(p.next_cursor);
    } catch (e) {
      this.toast.error("Couldn't load more", toProblem(e).detail);
    } finally {
      this.more.set(false);
    }
  }

  private deps() {
    return { api: this.api, drawer: this.drawer };
  }

  protected async create(): Promise<void> {
    this.opening.set(true);
    try {
      const done = openEnquiry(this.deps(), this.ctx.branchId()!, null);
      this.opening.set(false);
      const e = await done;
      if (!e) return;
      this.toast.success('Enquiry logged');
      void this.load();
    } catch (e) {
      this.toast.error("Couldn't open the form", toProblem(e).detail);
    } finally {
      this.opening.set(false);
    }
  }

  protected async open(row: EnquirySummary): Promise<void> {
    let enquiry: Enquiry;
    try {
      enquiry = await firstValueFrom(this.api.enquiry(row.id));
    } catch (e) {
      this.toast.error("Couldn't open the enquiry", toProblem(e).detail);
      return;
    }
    const res = await firstValueFrom(
      this.drawer.open<EnquiryDetailResult, Enquiry, EnquiryDetailDrawer>(
        EnquiryDetailDrawer,
        enquiry,
        '34rem',
      ).closed,
    );
    void this.load();
    if (!res?.enquiry || !res.action) return;
    try {
      if (res.action === 'edit') {
        const saved = await openEnquiry(this.deps(), this.ctx.branchId()!, res.enquiry);
        if (saved) {
          this.toast.success('Enquiry saved');
          void this.load();
        }
        return;
      }
      const app = await openApplication(this.deps(), res.enquiry.branch_id, null, res.enquiry);
      if (app) {
        this.toast.success(`Application ${app.application_no} submitted`);
        void this.router.navigate(['/admissions/applications', app.id]);
      }
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't open the form", ADM_ERRORS[p.code] ?? p.detail);
    }
  }
}
