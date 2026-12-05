import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem, type ListMeta } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DialogService } from '../../../shared/ui/dialog/dialog';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { UiTabs, type TabItem } from '../../../shared/ui/tabs/tabs';
import { ToastService } from '../../../shared/ui/toast/toast';
import { LibraryNav } from '../components/library-nav';
import { ReturnDrawer, type ReturnFormData } from '../components/return.drawer';
import { LibraryApi } from '../data-access/library.api';
import {
  FINE_STATUS,
  LIB_ERRORS,
  owed,
  type FineStatus,
  type Issue,
  type LoanTab,
} from '../data-access/library.models';

const TABS: TabItem[] = [
  { id: 'open', label: 'On loan' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'fines_due', label: 'Fines due' },
  { id: 'returned', label: 'Returned' },
];

const EMPTY: Record<LoanTab, [string, string]> = {
  open: ['No books on loan', 'Books lent at the desk appear here until they come back.'],
  overdue: ['Nothing overdue', 'Every book on loan is within its due date.'],
  fines_due: [
    'No fines to collect',
    'Staff fines, and student fines that couldn’t go on a fee account, show here.',
  ],
  returned: ['No returns yet', 'Returned books appear here.'],
};

/** `/library/loans` — every loan by state: on loan, overdue, fines to collect and returned. */
@Component({
  selector: 'app-loans-page',
  imports: [
    DatePipe,
    LibraryNav,
    MoneyPipe,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSkeleton,
    UiTabs,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Loans"
      description="Who has which book, what is overdue and the fines to settle."
      [breadcrumbs]="[{ label: 'Library', link: '/library' }, { label: 'Loans' }]"
    />
    <app-library-nav />
    <ui-tabs class="mb-4" [tabs]="tabs" [active]="active()" (activeChange)="switch($event)" />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load loans" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (items() === null) {
      <ui-card>
        <div class="flex flex-col gap-2">
          @for (i of [1, 2, 3]; track i) {
            <ui-skeleton class="h-10" />
          }
        </div>
      </ui-card>
    } @else if (!items()!.length) {
      <ui-card>
        <ui-empty-state icon="book-open" [title]="empty()[0]" [description]="empty()[1]" />
      </ui-card>
    } @else {
      <ui-card flush>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-border text-left text-xs text-fg-muted">
                <th class="px-4 py-2.5 font-medium">Book</th>
                <th class="px-4 py-2.5 font-medium">Borrower</th>
                <th class="px-4 py-2.5 font-medium">Issued</th>
                <th class="px-4 py-2.5 font-medium">
                  {{ active() === 'returned' || active() === 'fines_due' ? 'Returned' : 'Due' }}
                </th>
                <th class="px-4 py-2.5 font-medium">Fine</th>
                <th class="px-4 py-2.5"><span class="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (i of items(); track i.id) {
                <tr [attr.data-testid]="'row-' + i.accession_no">
                  <td class="px-4 py-3">
                    <div class="font-medium text-fg">{{ i.title }}</div>
                    <div class="text-xs text-fg-muted">{{ i.accession_no }}</div>
                  </td>
                  <td class="px-4 py-3">
                    <div class="text-fg">{{ i.borrower_name }}</div>
                    <div class="text-xs text-fg-muted">
                      {{ i.borrower_type === 'student' ? 'Student' : 'Staff' }} ·
                      {{ i.borrower_code }}
                    </div>
                  </td>
                  <td class="px-4 py-3 text-fg-muted">{{ i.issued_at | date: 'd MMM' }}</td>
                  <td class="px-4 py-3">
                    @if (i.returned_at) {
                      <span class="text-fg-muted">{{ i.returned_at | date: 'd MMM' }}</span>
                    } @else {
                      <span [class]="i.overdue ? 'text-danger' : 'text-fg'">{{
                        i.due_on | date: 'd MMM'
                      }}</span>
                      @if (i.overdue) {
                        <div class="text-xs text-danger">{{ i.days_overdue }} days overdue</div>
                      }
                    }
                  </td>
                  <td class="px-4 py-3">
                    @if (owed(i)) {
                      <div class="text-fg">{{ owed(i) | money }}</div>
                      <ui-badge [tone]="fineTone(i.fine_status)">{{
                        fineLabel(i.fine_status)
                      }}</ui-badge>
                    } @else {
                      <span class="text-fg-muted">—</span>
                    }
                  </td>
                  <td class="px-4 py-3 text-right whitespace-nowrap">
                    @if (!i.returned_at) {
                      <button uiButton size="sm" variant="outline" (click)="returnLoan(i)">
                        Return
                      </button>
                    } @else if (i.fine_status === 'due') {
                      <button uiButton size="sm" (click)="settle(i, 'collect')">Collect</button>
                      <button uiButton size="sm" variant="ghost" (click)="settle(i, 'waive')">
                        Waive
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </ui-card>
      @if (meta()?.has_more) {
        <div class="mt-4 flex justify-center">
          <button uiButton variant="outline" [loading]="more()" (click)="loadMore()">
            Load more
          </button>
        </div>
      }
    }
  `,
})
export class LoansPage {
  readonly tab = input<string>();
  private readonly api = inject(LibraryApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly tabs = TABS;
  protected readonly owed = owed;
  protected readonly active = signal<LoanTab>('open');
  protected readonly items = signal<Issue[] | null>(null);
  protected readonly meta = signal<ListMeta | null>(null);
  protected readonly more = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly empty = () => EMPTY[this.active()];
  private run = 0;

  constructor() {
    effect(() => {
      const t = this.tab();
      this.active.set(TABS.some((x) => x.id === t) ? (t as LoanTab) : 'open');
      void this.load();
    });
  }

  protected fineTone(s: FineStatus) {
    return FINE_STATUS[s].tone;
  }

  protected fineLabel(s: FineStatus) {
    return FINE_STATUS[s].label;
  }

  protected switch(id: string): void {
    void this.router.navigate([], {
      queryParams: { tab: id === 'open' ? null : id },
      replaceUrl: true,
    });
  }

  async load(): Promise<void> {
    const run = ++this.run;
    this.error.set(null);
    this.items.set(null);
    try {
      const r = await firstValueFrom(this.api.issues(this.active()));
      if (run !== this.run) return;
      this.items.set(r.items);
      this.meta.set(r.meta);
    } catch (e) {
      if (run === this.run) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async loadMore(): Promise<void> {
    const cursor = this.meta()?.next_cursor;
    if (!cursor || this.more()) return;
    this.more.set(true);
    try {
      const r = await firstValueFrom(this.api.issues(this.active(), cursor));
      this.items.update((i) => [...(i ?? []), ...r.items]);
      this.meta.set(r.meta);
    } catch (e) {
      this.toast.error('Couldn’t load more', toProblem(e).detail);
    } finally {
      this.more.set(false);
    }
  }

  protected returnLoan(i: Issue): void {
    this.drawer
      .open<Issue, ReturnFormData & { price: number | null }>(ReturnDrawer, {
        issue: i,
        price: null,
        save: (input) => firstValueFrom(this.api.returnBook(input)),
      })
      .closed.subscribe((r) => {
        if (!r) return;
        this.toast.success(
          'Book returned',
          r.held_for ? `Keep it aside for ${r.held_for}.` : r.title,
        );
        void this.load();
      });
  }

  protected async settle(i: Issue, action: 'collect' | 'waive'): Promise<void> {
    if (action === 'waive') {
      const ok = await this.dialog.confirm({
        title: 'Waive this fine?',
        message: `${i.borrower_name} won’t be asked to pay for “${i.title}”.`,
        confirmText: 'Waive',
      });
      if (!ok) return;
    }
    try {
      await firstValueFrom(this.api.settleFine(i.id, action));
      this.toast.success(action === 'collect' ? 'Fine collected' : 'Fine waived');
      void this.load();
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t settle it', LIB_ERRORS[p.code] ?? p.detail);
    }
  }
}
