import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  DrawerService,
  type TabItem,
  type TableColumn,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiEmptyState,
  UiFilterBar,
  UiPageHeader,
  UiSkeleton,
  UiStatCard,
  UiTabs,
} from '../../../shared/ui';
import { AdmissionsNav, MANAGE } from '../components/admissions-nav';
import { openApplication } from '../components/open';
import { AdmissionsApi } from '../data-access/admissions.api';
import {
  ADM_ERRORS,
  APPLICATION_STATUS,
  type ApplicationStatus,
  type ApplicationSummary,
  applicantName,
  type Summary,
} from '../data-access/admissions.models';

/** `/admissions/applications` — every application of the branch's year with its stage. */
@Component({
  selector: 'app-applications-page',
  imports: [
    AdmissionsNav,
    DatePipe,
    HasPermissionDirective,
    MoneyPipe,
    UiBadge,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiFilterBar,
    UiPageHeader,
    UiSkeleton,
    UiStatCard,
    UiTabs,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Admissions"
      description="Applications for the year: tests, decisions and enrolment."
    >
      <button *hasPermission="manage" uiButton icon="plus" [loading]="opening()" (click)="create()">
        New application
      </button>
    </ui-page-header>
    <app-admissions-nav />

    <div class="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
      <ui-stat-card
        label="Applications"
        icon="file-text"
        [value]="total()"
        [loading]="!summary()"
      />
      <ui-stat-card
        label="Awaiting decision"
        icon="clock"
        tone="warning"
        [value]="awaiting()"
        [loading]="!summary()"
      />
      <ui-stat-card
        label="Offers out"
        icon="mail-check"
        tone="info"
        [value]="summary()?.applications?.accepted ?? '—'"
        [loading]="!summary()"
      />
      <ui-stat-card
        label="Enrolled"
        icon="user-check"
        tone="success"
        [value]="summary()?.applications?.enrolled ?? '—'"
        [loading]="!summary()"
      />
    </div>

    <ui-tabs [tabs]="tabs" [active]="status()" (activeChange)="setStatus($event)" class="mb-4" />
    <ui-filter-bar
      class="mb-4"
      placeholder="Search name, number or parent"
      [search]="q()"
      (searchChange)="setQ($event)"
    />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load applications" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!items()) {
      <ui-card><ui-skeleton class="h-64 w-full" /></ui-card>
    } @else if (!items()!.length) {
      <ui-card>
        <ui-empty-state
          icon="file-text"
          [title]="q() || status() ? 'No applications match' : 'No applications yet'"
          [description]="
            q() || status()
              ? 'Try another tab or search.'
              : 'Enter an application at the office, start one from an enquiry or open the online form.'
          "
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <ui-data-table [columns]="columns" [rows]="items()!" clickable (rowClick)="openRow($event)">
          <ng-template uiCell="first_name" let-row>
            <span class="block font-medium text-fg">{{ name(row) }}</span>
            <span class="block text-xs text-fg-muted"
              >{{ row.application_no }} · {{ row.guardian_name }}</span
            >
          </ng-template>
          <ng-template uiCell="status" let-row>
            <ui-badge [tone]="statusMeta[row.status].tone" dot>{{
              statusMeta[row.status].label
            }}</ui-badge>
          </ng-template>
          <ng-template uiCell="test_score" let-row>
            @if (row.test_score != null) {
              <span class="tabular-nums">{{ row.test_score }} / {{ row.test_max }}</span>
            } @else if (row.test_at) {
              <span class="text-fg-muted">{{ row.test_at | date: 'MMM d, h:mm a' }}</span>
            } @else {
              —
            }
          </ng-template>
          <ng-template uiCell="fee_minor" let-row>
            @if (!row.fee_minor) {
              <span class="text-fg-muted">No fee</span>
            } @else if (row.fee_paid_at) {
              <ui-badge tone="success">Paid</ui-badge>
            } @else {
              <span class="tabular-nums">{{ row.fee_minor | money }} due</span>
            }
          </ng-template>
          <ng-template uiCell="source" let-row>{{
            row.source === 'online' ? 'Online' : 'Office'
          }}</ng-template>
          <ng-template uiCell="created_at" let-row>{{
            row.created_at | date: 'MMM d'
          }}</ng-template>
        </ui-data-table>
        @if (cursor()) {
          <div class="border-t border-border px-4 py-3 text-center">
            <button uiButton variant="ghost" size="sm" [loading]="more()" (click)="loadMore()">
              Load more
            </button>
          </div>
        }
      </ui-card>
    }
  `,
})
export class ApplicationsPage {
  private readonly api = inject(AdmissionsApi);
  private readonly ctx = inject(TenantContext);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly manage = MANAGE;
  protected readonly statusMeta: Record<string, (typeof APPLICATION_STATUS)[ApplicationStatus]> =
    APPLICATION_STATUS;
  protected readonly name = applicantName;
  protected readonly tabs: TabItem[] = [
    { id: '', label: 'All' },
    { id: 'submitted', label: 'Submitted' },
    { id: 'test_scheduled', label: 'Test scheduled' },
    { id: 'accepted', label: 'Accepted' },
    { id: 'waitlisted', label: 'Waitlisted' },
    { id: 'enrolled', label: 'Enrolled' },
    { id: 'rejected', label: 'Rejected' },
    { id: 'withdrawn', label: 'Withdrawn' },
  ];
  protected readonly columns: TableColumn<ApplicationSummary>[] = [
    { key: 'first_name', header: 'Applicant' },
    { key: 'class_name', header: 'Class', class: 'hidden sm:table-cell' },
    { key: 'status', header: 'Status' },
    { key: 'test_score', header: 'Test', class: 'hidden md:table-cell' },
    { key: 'fee_minor', header: 'Fee', class: 'hidden lg:table-cell' },
    { key: 'source', header: 'Via', class: 'hidden lg:table-cell' },
    { key: 'created_at', header: 'Applied', class: 'hidden md:table-cell' },
  ];
  protected readonly status = signal<ApplicationStatus | ''>('');
  protected readonly q = signal('');
  protected readonly items = signal<ApplicationSummary[] | null>(null);
  protected readonly summary = signal<Summary | null>(null);
  protected readonly cursor = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly more = signal(false);
  protected readonly opening = signal(false);
  private seq = 0;

  constructor() {
    effect(() => {
      this.ctx.branchId();
      untracked(() => void this.load());
    });
  }

  protected total(): number | string {
    const s = this.summary();
    return s ? Object.values(s.applications).reduce((a, b) => a + b, 0) : '—';
  }

  protected awaiting(): number | string {
    const s = this.summary()?.applications;
    return s ? s.submitted + s.test_scheduled + s.waitlisted : '—';
  }

  protected setStatus(s: string): void {
    this.status.set(s as ApplicationStatus | '');
    void this.load();
  }

  protected setQ(q: string): void {
    this.q.set(q);
    void this.load();
  }

  private filter(cursor?: string) {
    return {
      branch_id: this.ctx.branchId()!,
      academic_year_id: this.summary()?.academic_year_id ?? undefined,
      status: this.status(),
      q: this.q(),
      cursor,
    };
  }

  async load(): Promise<void> {
    const branch = this.ctx.branchId();
    if (!branch) return;
    const mine = ++this.seq;
    this.error.set(null);
    this.items.set(null);
    try {
      const s = await firstValueFrom(this.api.summary(branch));
      if (mine !== this.seq) return;
      this.summary.set(s);
      const p = await firstValueFrom(this.api.applications(this.filter()));
      if (mine !== this.seq) return;
      this.items.set(p.items);
      this.cursor.set(p.next_cursor);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async loadMore(): Promise<void> {
    const mine = this.seq;
    this.more.set(true);
    try {
      const p = await firstValueFrom(this.api.applications(this.filter(this.cursor()!)));
      if (mine !== this.seq) return;
      this.items.update((i) => [...(i ?? []), ...p.items]);
      this.cursor.set(p.next_cursor);
    } catch (e) {
      this.toast.error("Couldn't load more", toProblem(e).detail);
    } finally {
      this.more.set(false);
    }
  }

  protected openRow(a: ApplicationSummary): void {
    void this.router.navigate(['/admissions/applications', a.id]);
  }

  protected async create(): Promise<void> {
    this.opening.set(true);
    try {
      const done = openApplication(
        { api: this.api, drawer: this.drawer },
        this.ctx.branchId()!,
        null,
      );
      this.opening.set(false);
      const a = await done;
      if (!a) return;
      this.toast.success(`Application ${a.application_no} submitted`);
      void this.router.navigate(['/admissions/applications', a.id]);
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't open the form", ADM_ERRORS[p.code] ?? p.detail);
    } finally {
      this.opening.set(false);
    }
  }
}
