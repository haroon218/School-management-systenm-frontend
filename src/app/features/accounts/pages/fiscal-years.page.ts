import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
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
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { AccountsNav, SETUP } from '../components/accounts-nav';
import { FiscalYearDrawer, type FiscalYearDrawerData } from '../components/fiscal-year.drawer';
import { LockDrawer, type LockDrawerData } from '../components/lock.drawer';
import { AccountsApi } from '../data-access/accounts.api';
import {
  ACCOUNT_ERRORS,
  fiscalYearFor,
  monthLabel,
  type FiscalYear,
  type FiscalYearInput,
} from '../data-access/accounts.models';

/** `/accounts/fiscal-years` — accounting years, month locks and year-end closing. */
@Component({
  selector: 'app-fiscal-years-page',
  imports: [
    AccountsNav,
    DatePipe,
    HasPermissionDirective,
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
      title="Fiscal years"
      description="Lock months once they're reconciled; close a year after it ends to carry its surplus into retained earnings."
      [breadcrumbs]="[{ label: 'Accounts', link: '/accounts' }, { label: 'Fiscal years' }]"
    >
      <button *hasPermission="setup" uiButton icon="plus" (click)="create()">
        New fiscal year
      </button>
    </ui-page-header>
    <app-accounts-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load fiscal years" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!years()) {
      <div class="flex flex-col gap-3">
        <ui-skeleton class="h-20" /><ui-skeleton class="h-20" />
      </div>
    } @else if (!years()!.length) {
      <ui-card>
        <ui-empty-state
          icon="calendar"
          title="No fiscal years"
          description="Add a fiscal year before posting vouchers."
        />
      </ui-card>
    } @else {
      <div class="flex flex-col gap-3">
        @for (y of years(); track y.id) {
          <ui-card [attr.data-testid]="'fy-' + y.name">
            <div class="flex flex-wrap items-center gap-3">
              <div class="min-w-0 flex-1">
                <h2 class="flex flex-wrap items-center gap-2 font-semibold text-fg">
                  {{ y.name }}
                  @if (y.is_current) {
                    <ui-badge tone="primary">Current</ui-badge>
                  }
                  <ui-badge [tone]="y.status === 'closed' ? 'neutral' : 'success'">{{
                    y.status === 'closed' ? 'Closed' : 'Open'
                  }}</ui-badge>
                </h2>
                <p class="text-sm text-fg-muted">
                  {{ y.start_date | date: 'd MMM y' }} – {{ y.end_date | date: 'd MMM y' }}
                  @if (y.status === 'closed') {
                    · closed {{ y.closed_at | date: 'd MMM y' }}
                  } @else if (y.locked_through) {
                    · locked through {{ month(y.locked_through) }}
                  } @else {
                    · no months locked
                  }
                </p>
              </div>
              @if (y.status === 'open') {
                <div *hasPermission="setup" class="flex gap-2">
                  <button
                    uiButton
                    variant="outline"
                    size="sm"
                    [icon]="y.locked_through ? 'lock' : 'lock-open'"
                    (click)="lock(y)"
                  >
                    Lock months
                  </button>
                  @if (y.end_date < today) {
                    <button
                      uiButton
                      variant="outline"
                      size="sm"
                      icon="archive"
                      [loading]="closing() === y.id"
                      (click)="close(y)"
                    >
                      Close year
                    </button>
                  }
                </div>
              }
            </div>
          </ui-card>
        }
      </div>
    }
  `,
})
export class FiscalYearsPage {
  private readonly api = inject(AccountsApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly setup = SETUP;
  protected readonly today = todayIso();
  protected readonly month = monthLabel;
  protected readonly years = signal<FiscalYear[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly closing = signal<string | null>(null);

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    try {
      this.years.set(await firstValueFrom(this.api.fiscalYears()));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  private suggestion(): FiscalYearInput {
    const latest = this.years()?.[0];
    if (!latest) {
      const y = fiscalYearFor(this.today, 7);
      return { name: y.name, start_date: y.start, end_date: y.end };
    }
    const [ey, em] = latest.end_date.split('-').map(Number);
    const start = em === 12 ? `${ey + 1}-01-01` : `${ey}-${String(em + 1).padStart(2, '0')}-01`;
    const y = fiscalYearFor(start, Number(start.slice(5, 7)));
    return { name: y.name, start_date: y.start, end_date: y.end };
  }

  protected create(): void {
    this.drawer
      .open<boolean, FiscalYearDrawerData, FiscalYearDrawer>(FiscalYearDrawer, {
        suggested: this.suggestion(),
        create: (input) => firstValueFrom(this.api.createFiscalYear(input)),
      })
      .closed.subscribe((ok) => {
        if (!ok) return;
        this.toast.success('Fiscal year added');
        void this.load();
      });
  }

  protected lock(y: FiscalYear): void {
    this.drawer
      .open<boolean, LockDrawerData, LockDrawer>(LockDrawer, {
        year: y,
        lock: (through) => firstValueFrom(this.api.lockYear(y.id, through)),
      })
      .closed.subscribe((ok) => {
        if (!ok) return;
        this.toast.success('Locks saved');
        void this.load();
      });
  }

  protected async close(y: FiscalYear): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Close ${y.name}?`,
      message:
        'Income and expense balances move into retained earnings with a closing entry per branch, and nothing more can be posted in this year. This can’t be undone.',
      confirmText: 'Close year',
      tone: 'danger',
    });
    if (!ok) return;
    this.closing.set(y.id);
    try {
      await firstValueFrom(this.api.closeYear(y.id));
      this.toast.success(`${y.name} closed`);
      void this.load();
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t close the year', ACCOUNT_ERRORS[p.code] ?? p.detail);
    } finally {
      this.closing.set(null);
    }
  }
}
