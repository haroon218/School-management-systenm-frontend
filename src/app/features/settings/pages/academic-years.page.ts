import { CdkMenuTrigger } from '@angular/cdk/menu';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { AuthService } from '../../../core/auth/auth.service';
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
  UiIcon,
  UiMenu,
  UiMenuItem,
  UiMenuSeparator,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
  formatDate,
  statusTone,
  todayIso,
} from '../../../shared/ui';
import { TermsDrawer, type TermsDrawerData } from '../components/terms.drawer';
import { YearDrawer, nextYearSuggestion, type YearDrawerData } from '../components/year.drawer';
import { yearProgress, type AcademicYear } from '../data-access/settings.models';
import { YearsStore } from '../data-access/years.store';

const STATUS_LABEL = { planned: 'Planned', active: 'Active', closed: 'Closed' } as const;

/** /settings/academic-years — years per branch with nested terms; create, edit, activate, close. */
@Component({
  selector: 'app-academic-years-page',
  imports: [
    CdkMenuTrigger,
    HasPermissionDirective,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiMenu,
    UiMenuItem,
    UiMenuSeparator,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  providers: [YearsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Academic years & terms"
      description="Each branch runs one active year. Closed years become read-only."
      [breadcrumbs]="[{ label: 'Settings', link: '/settings' }, { label: 'Academic years' }]"
    >
      @if (ctx.branches().length > 1) {
        <select
          uiSelect
          class="w-44!"
          aria-label="Branch"
          (change)="store.selectBranch($any($event.target).value)"
        >
          @for (b of ctx.branches(); track b.id) {
            <option [value]="b.id" [selected]="b.id === store.branchId()">{{ b.name }}</option>
          }
        </select>
      }
      <button
        uiButton
        icon="plus"
        *hasPermission="'school.academic_year.manage'"
        (click)="edit(null)"
      >
        New year
      </button>
    </ui-page-header>

    @if (store.error()) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load academic years"
          [description]="store.error()!"
        >
          <button uiButton variant="outline" (click)="store.load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (store.loading() && !store.items().length) {
      <div class="flex flex-col gap-4">
        <ui-skeleton class="h-40" />
        <ui-skeleton class="h-28" />
      </div>
    } @else if (!store.items().length) {
      <ui-card>
        <ui-empty-state
          icon="calendar-check"
          title="No academic years"
          description="Create the year your school is running now."
        >
          <button
            uiButton
            icon="plus"
            *hasPermission="'school.academic_year.manage'"
            (click)="edit(null)"
          >
            New year
          </button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <div class="flex flex-col gap-4">
        @for (y of store.items(); track y.id) {
          <ui-card [class.opacity-75]="y.status === 'closed'">
            <div class="flex flex-wrap items-start gap-3">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2">
                  <h2 class="text-lg font-semibold text-fg">{{ y.name }}</h2>
                  <ui-badge [tone]="tone(y.status)" dot>{{ statusLabel[y.status] }}</ui-badge>
                </div>
                <p class="mt-0.5 text-sm text-fg-muted">
                  {{ fmt(y.start_date) }} – {{ fmt(y.end_date) }}
                </p>
              </div>
              @if (canManage() && y.status !== 'closed') {
                @if (y.status === 'planned') {
                  <button uiButton variant="outline" size="sm" icon="check" (click)="activate(y)">
                    Activate
                  </button>
                }
                <button
                  uiButton
                  variant="ghost"
                  size="icon"
                  icon="ellipsis"
                  [attr.aria-label]="'Actions for ' + y.name"
                  [cdkMenuTriggerFor]="menu"
                ></button>
                <ng-template #menu>
                  <ui-menu>
                    <button uiMenuItem icon="pencil" (cdkMenuItemTriggered)="edit(y)">
                      Edit name & dates
                    </button>
                    <button uiMenuItem icon="calendar" (cdkMenuItemTriggered)="editTerms(y)">
                      Edit terms
                    </button>
                    @if (y.status === 'active') {
                      <ui-menu-separator />
                      <button uiMenuItem icon="x" tone="danger" (cdkMenuItemTriggered)="close(y)">
                        Close year
                      </button>
                    }
                  </ui-menu>
                </ng-template>
              }
            </div>

            @if (y.status === 'active') {
              @let pct = progress(y);
              <div class="mt-4">
                <div class="mb-1 flex justify-between text-xs text-fg-muted">
                  <span>Year progress</span><span class="tabular-nums">{{ pct }}%</span>
                </div>
                <div
                  class="h-1.5 overflow-hidden rounded-full bg-surface-3"
                  role="progressbar"
                  [attr.aria-valuenow]="pct"
                  aria-valuemin="0"
                  aria-valuemax="100"
                  aria-label="Year progress"
                >
                  <div class="h-full rounded-full bg-primary-600" [style.width.%]="pct"></div>
                </div>
              </div>
            }

            <div class="mt-4 border-t border-border pt-4">
              @if (y.terms.length) {
                <ol class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  @for (t of y.terms; track t.id ?? t.name) {
                    <li
                      class="rounded-lg border border-border px-3 py-2"
                      [class.border-primary-300]="
                        isCurrent(t.start_date, t.end_date) && y.status === 'active'
                      "
                      [class.bg-primary-50]="
                        isCurrent(t.start_date, t.end_date) && y.status === 'active'
                      "
                    >
                      <p class="flex items-center gap-2 text-sm font-medium text-fg">
                        {{ t.name }}
                        @if (isCurrent(t.start_date, t.end_date) && y.status === 'active') {
                          <ui-badge tone="primary">Now</ui-badge>
                        }
                      </p>
                      <p class="text-xs text-fg-muted">
                        {{ fmt(t.start_date) }} – {{ fmt(t.end_date) }}
                      </p>
                    </li>
                  }
                </ol>
              } @else {
                <p class="flex items-center gap-2 text-sm text-fg-muted">
                  <ui-icon name="info" [size]="15" />
                  No terms yet.
                  @if (canManage() && y.status !== 'closed') {
                    <button
                      type="button"
                      class="font-medium text-primary-600 hover:underline"
                      (click)="editTerms(y)"
                    >
                      Add terms
                    </button>
                  }
                </p>
              }
            </div>
          </ui-card>
        }
      </div>
    }
  `,
})
export class AcademicYearsPage {
  protected readonly store = inject(YearsStore);
  protected readonly ctx = inject(TenantContext);
  private readonly drawers = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);

  protected readonly statusLabel = STATUS_LABEL;
  protected readonly tone = statusTone;
  protected readonly fmt = formatDate;
  private readonly today = todayIso();
  protected readonly canManage = computed(() => this.auth.can('school.academic_year.manage'));

  protected progress(y: AcademicYear): number {
    return yearProgress(y, this.today);
  }

  protected isCurrent(start: string, end: string): boolean {
    return start <= this.today && this.today <= end;
  }

  protected edit(y: AcademicYear | null): void {
    const data: YearDrawerData = {
      year: y,
      suggestion: y ? undefined : nextYearSuggestion(this.store.items()[0], this.today),
      save: (id, input) => (id ? this.store.update(id, input) : this.store.create(input)),
    };
    this.drawers
      .open<boolean, YearDrawerData, YearDrawer>(YearDrawer, data)
      .closed.subscribe((ok) => ok && this.toast.success(y ? 'Year saved' : 'Year created'));
  }

  protected editTerms(y: AcademicYear): void {
    const data: TermsDrawerData = { year: y, save: (id, terms) => this.store.setTerms(id, terms) };
    this.drawers
      .open<boolean, TermsDrawerData, TermsDrawer>(TermsDrawer, data, '34rem')
      .closed.subscribe((ok) => ok && this.toast.success('Terms saved', y.name));
  }

  protected async activate(y: AcademicYear): Promise<void> {
    const current = this.store.items().find((x) => x.status === 'active');
    const ok = await this.dialogs.confirm(
      current
        ? {
            title: `Start ${y.name}?`,
            message: `${current.name} is the active year. It will be closed and become read-only, and ${y.name} becomes the active year for this branch.`,
            confirmText: `Close ${current.name} & activate`,
            tone: 'danger',
          }
        : {
            title: `Activate ${y.name}?`,
            message: 'It becomes the year new admissions, attendance and fees use.',
            confirmText: 'Activate',
          },
    );
    if (!ok) return;
    await this.run(() => this.store.activate(y.id, !!current), `${y.name} is now active`);
  }

  protected async close(y: AcademicYear): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Close ${y.name}?`,
      message:
        'Before closing, make sure marks are entered, results are published and invoices are issued. ' +
        'A closed year is read-only and can’t be reopened.',
      confirmText: 'Close year',
      tone: 'danger',
    });
    if (!ok) return;
    await this.run(() => this.store.close(y.id), `${y.name} closed`);
  }

  private async run(fn: () => Promise<unknown>, done: string): Promise<void> {
    try {
      await fn();
      this.toast.success(done);
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t do that', p.detail ?? p.title);
    }
  }
}
