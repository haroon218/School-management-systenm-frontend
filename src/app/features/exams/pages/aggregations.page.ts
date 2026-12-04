import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  DialogService,
  DrawerService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiPageHeader,
  UiSkeleton,
} from '../../../shared/ui';
import { AggregationDrawer, type AggregationDrawerData } from '../components/aggregation.drawer';
import { ExamsNav, MANAGE_RESULTS } from '../components/exams-nav';
import { ExamsApi } from '../data-access/exams.api';
import type { Lookups } from '../data-access/exams.models';
import {
  AGG_STATUS,
  type Aggregation,
  type AggregationList,
  RESULT_ERRORS,
} from '../data-access/results.models';

/** `/exams/combined` — combined (weighted) results such as a term or annual result. */
@Component({
  selector: 'app-aggregations-page',
  imports: [
    DatePipe,
    ExamsNav,
    HasPermissionDirective,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Combined results"
      description="Weight several exams into one result — a term or the annual result."
      [breadcrumbs]="[{ label: 'Exams', link: '/exams' }, { label: 'Combined results' }]"
    >
      <button
        *hasPermission="manage"
        uiButton
        icon="plus"
        [loading]="opening() === 'new'"
        [disabled]="!list()"
        (click)="edit(null)"
      >
        New combined result
      </button>
    </ui-page-header>
    <app-exams-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load combined results"
          [description]="err"
        >
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!list()) {
      <ui-card><ui-skeleton class="h-48 w-full" /></ui-card>
    } @else if (!list()!.items.length) {
      <ui-card>
        <ui-empty-state
          icon="trophy"
          title="No combined results"
          description="Combine exams by weight — say, mid-term 30% and final 70% — into one result with ranks and report cards."
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <ul class="divide-y divide-border">
          @for (a of list()!.items; track a.id) {
            <li class="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
              <div class="min-w-0 flex-1">
                <a
                  [routerLink]="['/exams/combined', a.id]"
                  class="font-medium text-fg hover:underline"
                  >{{ a.name }}</a
                >
                <p class="text-xs text-fg-muted">
                  {{ describe(a) }} · {{ a.grading_scale_name }}
                  @if (a.computed_at) {
                    · computed {{ a.computed_at | date: 'MMM d' }}
                  }
                </p>
              </div>
              <ui-badge [tone]="status[a.status].tone" dot>{{ status[a.status].label }}</ui-badge>
              @if (a.status === 'draft' || a.status === 'computed') {
                <span class="flex gap-1" *hasPermission="manage">
                  <button
                    uiButton
                    variant="ghost"
                    size="icon"
                    icon="pencil"
                    [attr.aria-label]="'Edit ' + a.name"
                    [loading]="opening() === a.id"
                    (click)="edit(a)"
                  ></button>
                  <button
                    uiButton
                    variant="ghost"
                    size="icon"
                    icon="trash"
                    [attr.aria-label]="'Delete ' + a.name"
                    (click)="remove(a)"
                  ></button>
                </span>
              }
            </li>
          }
        </ul>
      </ui-card>
    }
  `,
})
export class AggregationsPage {
  private readonly ctx = inject(TenantContext);
  private readonly api = inject(ExamsApi);
  private readonly dialogs = inject(DialogService);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  protected readonly manage = MANAGE_RESULTS;
  protected readonly status = AGG_STATUS;
  protected readonly list = signal<AggregationList | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly opening = signal<string | null>(null);
  private lookups: Lookups | null = null;
  private seq = 0;

  constructor() {
    effect(() => {
      this.ctx.branchId();
      this.ctx.academicYearId();
      untracked(() => {
        this.lookups = null;
        void this.load();
      });
    });
  }

  protected describe(a: Aggregation): string {
    const exams = this.list()?.exams ?? [];
    return a.components
      .map((c) => `${exams.find((e) => e.id === c.exam_id)?.name ?? 'Deleted exam'} ${c.weight}%`)
      .join(' + ');
  }

  async load(): Promise<void> {
    const branch = this.ctx.branchId();
    const year = this.ctx.academicYearId();
    if (!branch || !year) return;
    const mine = ++this.seq;
    this.error.set(null);
    this.list.set(null);
    try {
      const l = await firstValueFrom(this.api.aggregations(branch, year));
      if (mine === this.seq) this.list.set(l);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async edit(a: Aggregation | null): Promise<void> {
    const branch = this.ctx.branchId()!;
    const year = this.ctx.academicYearId()!;
    this.opening.set(a?.id ?? 'new');
    try {
      this.lookups ??= await firstValueFrom(this.api.lookups(branch, year));
      this.drawer
        .open<boolean, AggregationDrawerData, AggregationDrawer>(
          AggregationDrawer,
          {
            aggregation: a,
            exams: this.list()!.exams,
            classes: this.lookups.classes.map((c) => ({ id: c.id, name: c.name })),
            scales: this.lookups.grading_scales,
            save: async (input) => {
              await firstValueFrom(
                this.api.saveAggregation(a?.id ?? null, {
                  ...input,
                  branch_id: branch,
                  academic_year_id: year,
                }),
              );
              await this.load();
            },
          },
          '34rem',
        )
        .closed.subscribe(
          (ok) => ok && this.toast.success(a ? 'Combined result saved' : 'Combined result created'),
        );
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't open the form", RESULT_ERRORS[p.code] ?? p.detail);
    } finally {
      this.opening.set(null);
    }
  }

  protected async remove(a: Aggregation): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Delete ${a.name}?`,
      message: 'Its computed results and remarks go too. The exams themselves are kept.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.deleteAggregation(a.id));
      this.toast.success('Combined result deleted');
      await this.load();
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't delete", RESULT_ERRORS[p.code] ?? p.detail);
    }
  }
}
