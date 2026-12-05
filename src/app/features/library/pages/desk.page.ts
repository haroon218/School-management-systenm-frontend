import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { UiStatCard } from '../../../shared/ui/stat-card/stat-card';
import { ToastService } from '../../../shared/ui/toast/toast';
import { BorrowerSearch } from '../components/borrower-search';
import { LibraryNav } from '../components/library-nav';
import { ReturnDrawer, type ReturnFormData } from '../components/return.drawer';
import { LibraryApi } from '../data-access/library.api';
import {
  BLOCKED,
  FINE_STATUS,
  LIB_ERRORS,
  RES_STATUS,
  owed,
  type Borrower,
  type BorrowerCard,
  type FineStatus,
  type Issue,
  type LibrarySummary,
  type Popular,
  type Reservation,
} from '../data-access/library.models';

/** `/library/desk` — issue, return and renew by scanning; a borrower's account at a glance. */
@Component({
  selector: 'app-desk-page',
  imports: [
    BorrowerSearch,
    DatePipe,
    FormsModule,
    LibraryNav,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiFormField,
    UiIcon,
    UiInput,
    UiPageHeader,
    UiSkeleton,
    UiStatCard,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Circulation desk"
      description="Scan a copy to take it back, or find a borrower to lend them a book."
      [breadcrumbs]="[{ label: 'Library', link: '/library' }, { label: 'Desk' }]"
    />
    <app-library-nav />

    <div class="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
      <ui-stat-card
        label="On shelf"
        icon="library"
        [loading]="!summary()"
        [value]="summary()?.available ?? '—'"
        [hint]="
          summary() ? summary()!.copies + ' copies of ' + summary()!.titles + ' titles' : undefined
        "
      />
      <ui-stat-card
        label="On loan"
        icon="book-open"
        tone="info"
        [loading]="!summary()"
        [value]="summary()?.issued ?? '—'"
        [hint]="summary()?.on_hold ? summary()!.on_hold + ' held for reservations' : undefined"
      />
      <ui-stat-card
        label="Overdue"
        icon="clock"
        tone="danger"
        [loading]="!summary()"
        [value]="summary()?.overdue ?? '—'"
      />
      <ui-stat-card
        label="Fines due at desk"
        icon="receipt"
        tone="warning"
        [loading]="!summary()"
        [value]="summary() ? (summary()!.fines_due_minor | money) : '—'"
      />
    </div>
    @if (summaryError(); as err) {
      <p class="mb-4 text-sm text-danger" role="alert">
        Couldn't load the totals: {{ err }}
        <button uiButton variant="link" size="sm" (click)="loadSummary()">Try again</button>
      </p>
    }

    <div class="grid gap-4 lg:grid-cols-5">
      <div class="flex flex-col gap-4 lg:col-span-2">
        <ui-card>
          <h2 class="mb-3 text-sm font-semibold text-fg">Return a book</h2>
          <form class="flex gap-2" novalidate (submit)="$event.preventDefault(); quickReturn()">
            <input
              uiInput
              aria-label="Accession number or barcode to return"
              placeholder="Scan or type accession no."
              name="ret"
              [(ngModel)]="returnCode"
            />
            <button uiButton type="submit" [loading]="returning()">Return</button>
          </form>
          @if (lastReturn(); as r) {
            <div class="mt-3 rounded-md bg-surface-2 px-3 py-2 text-sm" data-testid="last-return">
              <div class="font-medium text-fg">{{ r.title }} · {{ r.accession_no }}</div>
              <div class="text-fg-muted">
                Back from {{ r.borrower_name }}.
                @if (owed(r)) {
                  {{ owed(r) | money }} — {{ fine(r.fine_status)
                  }}{{ r.fine_invoice_no ? ' (' + r.fine_invoice_no + ')' : '' }}.
                }
                @if (r.held_for) {
                  <span class="text-fg">Keep it aside for {{ r.held_for }} (reserved).</span>
                }
              </div>
            </div>
          }
        </ui-card>

        <ui-card>
          <h2 class="mb-3 text-sm font-semibold text-fg">Most borrowed · last 90 days</h2>
          @if (popular() === null) {
            <ui-skeleton class="h-24" />
          } @else if (!popular()!.length) {
            <p class="text-sm text-fg-muted">Nothing borrowed yet.</p>
          } @else {
            <ol class="flex flex-col gap-2 text-sm">
              @for (p of popular()!.slice(0, 5); track p.book_id; let n = $index) {
                <li class="flex items-baseline justify-between gap-3">
                  <a [routerLink]="['/library/books', p.book_id]" class="text-fg hover:underline"
                    >{{ n + 1 }}. {{ p.title }}</a
                  >
                  <span class="text-xs whitespace-nowrap text-fg-muted">{{ p.issues }} loans</span>
                </li>
              }
            </ol>
          }
        </ui-card>
      </div>

      <ui-card class="lg:col-span-3">
        <h2 class="mb-3 text-sm font-semibold text-fg">Borrower</h2>
        @if (!who()) {
          <app-borrower-search (picked)="open($event)" />
          <p class="mt-3 text-xs text-fg-muted">
            Find the student or staff member to see their books, renew them or lend another.
          </p>
        } @else if (cardError(); as err) {
          <ui-empty-state
            icon="circle-alert"
            title="Couldn't load the borrower"
            [description]="err"
          >
            <button uiButton variant="outline" (click)="reload()">Try again</button>
            <button uiButton variant="ghost" (click)="close()">Back</button>
          </ui-empty-state>
        } @else if (!card()) {
          <ui-skeleton class="h-40" />
        } @else {
          @let c = card()!;
          <div class="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <div class="text-base font-semibold text-fg" data-testid="borrower-name">
                {{ c.name }}
              </div>
              <div class="text-sm text-fg-muted">
                {{ c.type === 'student' ? 'Student' : 'Staff' }} · {{ c.code
                }}{{ c.detail ? ' · ' + c.detail : '' }}
              </div>
            </div>
            <div class="flex items-center gap-2">
              <ui-badge [tone]="c.can_borrow ? 'success' : 'warning'"
                >{{ c.open }} of {{ c.max_books }} books</ui-badge
              >
              <button uiButton variant="ghost" size="sm" (click)="close()">Change</button>
            </div>
          </div>
          @if (c.blocked) {
            <div
              role="status"
              class="mb-4 flex gap-2 rounded-md bg-warning-soft px-3 py-2 text-sm text-warning"
            >
              <ui-icon name="warning" [size]="16" class="mt-0.5 shrink-0" />{{ blocked(c) }}
            </div>
          }
          @if (c.fines_due_minor) {
            <div class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
              <ui-icon name="receipt" [size]="16" class="mt-0.5 shrink-0" />
              {{ c.fines_due_minor | money }} in fines to collect —
              <a routerLink="/library/loans" [queryParams]="{ tab: 'fines_due' }" class="underline"
                >settle on Loans</a
              >
            </div>
          }

          <form class="mb-5" novalidate (submit)="$event.preventDefault(); lend()">
            <ui-form-field
              label="Lend a book"
              for="desk-issue"
              [hint]="
                'Due in ' + (c.type === 'student' ? 'the student' : 'the staff') + ' loan period'
              "
            >
              <div class="flex gap-2">
                <input
                  uiInput
                  id="desk-issue"
                  name="issue"
                  placeholder="Scan or type accession no."
                  [disabled]="!c.can_borrow"
                  [(ngModel)]="issueCode"
                />
                <button uiButton type="submit" [disabled]="!c.can_borrow" [loading]="issuing()">
                  Issue
                </button>
              </div>
            </ui-form-field>
          </form>

          <h3 class="mb-2 text-xs font-medium tracking-wide text-fg-muted uppercase">On loan</h3>
          @if (!c.issues.length) {
            <p class="mb-4 text-sm text-fg-muted">No books out.</p>
          } @else {
            <ul class="mb-4 divide-y divide-border rounded-md border border-border">
              @for (i of c.issues; track i.id) {
                <li
                  class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
                  [attr.data-testid]="'loan-' + i.accession_no"
                >
                  <div>
                    <div class="font-medium text-fg">{{ i.title }}</div>
                    <div class="text-xs text-fg-muted">
                      {{ i.accession_no }} · due {{ i.due_on | date: 'd MMM' }}
                      @if (i.renewals) {
                        · renewed {{ i.renewals }}×
                      }
                    </div>
                  </div>
                  <div class="flex items-center gap-2">
                    @if (i.overdue) {
                      <ui-badge tone="danger">{{ i.days_overdue }}d overdue</ui-badge>
                    }
                    <button
                      uiButton
                      variant="outline"
                      size="sm"
                      [disabled]="i.overdue"
                      (click)="renew(i)"
                    >
                      Renew
                    </button>
                    <button uiButton size="sm" (click)="returnLoan(i)">Return</button>
                  </div>
                </li>
              }
            </ul>
          }

          @if (c.reservations.length) {
            <h3 class="mb-2 text-xs font-medium tracking-wide text-fg-muted uppercase">
              Reservations
            </h3>
            <ul class="mb-4 divide-y divide-border rounded-md border border-border">
              @for (r of c.reservations; track r.id) {
                <li class="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                  <span class="text-fg">{{ r.title }}</span>
                  <ui-badge [tone]="resTone(r)">{{ resLabel(r) }}</ui-badge>
                </li>
              }
            </ul>
          }

          @if (c.history.length) {
            <h3 class="mb-2 text-xs font-medium tracking-wide text-fg-muted uppercase">
              Recently returned
            </h3>
            <ul class="flex flex-col gap-1 text-sm">
              @for (i of c.history.slice(0, 5); track i.id) {
                <li class="flex justify-between gap-2">
                  <span class="text-fg">{{ i.title }}</span>
                  <span class="text-xs text-fg-muted">{{ i.returned_at | date: 'd MMM' }}</span>
                </li>
              }
            </ul>
          }
        }
      </ui-card>
    </div>
  `,
})
export class DeskPage {
  private readonly api = inject(LibraryApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  protected readonly tenant = inject(TenantContext);
  protected readonly owed = owed;
  protected readonly summary = signal<LibrarySummary | null>(null);
  protected readonly summaryError = signal<string | null>(null);
  protected readonly popular = signal<Popular[] | null>(null);
  protected readonly who = signal<Borrower | null>(null);
  protected readonly card = signal<BorrowerCard | null>(null);
  protected readonly cardError = signal<string | null>(null);
  protected readonly lastReturn = signal<Issue | null>(null);
  protected readonly returning = signal(false);
  protected readonly issuing = signal(false);
  protected returnCode = '';
  protected issueCode = '';

  constructor() {
    void this.loadSummary();
    void firstValueFrom(this.api.popular()).then(
      (p) => this.popular.set(p),
      () => this.popular.set([]),
    );
  }

  async loadSummary(): Promise<void> {
    this.summaryError.set(null);
    try {
      this.summary.set(await firstValueFrom(this.api.summary()));
    } catch (e) {
      this.summaryError.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected fine(s: FineStatus): string {
    return FINE_STATUS[s].label.toLowerCase();
  }

  protected blocked(c: BorrowerCard): string {
    return c.blocked ? BLOCKED[c.blocked] : '';
  }

  protected resTone(r: Reservation) {
    return RES_STATUS[r.status].tone;
  }

  protected resLabel(r: Reservation): string {
    return r.status === 'waiting' ? `Waiting · #${r.queue_position}` : RES_STATUS[r.status].label;
  }

  protected open(b: Borrower): void {
    this.who.set(b);
    void this.reload();
  }

  protected close(): void {
    this.who.set(null);
    this.card.set(null);
    this.cardError.set(null);
  }

  async reload(): Promise<void> {
    const w = this.who();
    if (!w) return;
    this.cardError.set(null);
    try {
      this.card.set(await firstValueFrom(this.api.card(w.type, w.id)));
    } catch (e) {
      this.cardError.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  private refresh(): void {
    void this.loadSummary();
    void this.reload();
  }

  private problem(title: string, e: unknown): void {
    const p = toProblem(e);
    this.toast.error(title, LIB_ERRORS[p.code] ?? p.errors?.[0]?.message ?? p.detail);
  }

  protected async quickReturn(): Promise<void> {
    const code = this.returnCode.trim();
    if (!code || this.returning()) return;
    this.returning.set(true);
    try {
      const r = await firstValueFrom(this.api.returnBook({ code }));
      this.lastReturn.set(r);
      this.returnCode = '';
      this.toast.success('Book returned', r.title);
      this.refresh();
    } catch (e) {
      this.problem('Couldn’t return it', e);
    } finally {
      this.returning.set(false);
    }
  }

  protected async lend(): Promise<void> {
    const w = this.who();
    const code = this.issueCode.trim();
    if (!w || !code || this.issuing()) return;
    this.issuing.set(true);
    try {
      const i = await firstValueFrom(
        this.api.issue({
          code,
          ...(w.type === 'student' ? { student_id: w.id } : { employee_id: w.id }),
        }),
      );
      this.issueCode = '';
      this.toast.success(
        'Book issued',
        `${i.title} · due ${new Date(i.due_on).toLocaleDateString(this.tenant.locale(), { day: 'numeric', month: 'short' })}`,
      );
      this.refresh();
    } catch (e) {
      this.problem('Couldn’t issue it', e);
    } finally {
      this.issuing.set(false);
    }
  }

  protected async renew(i: Issue): Promise<void> {
    try {
      await firstValueFrom(this.api.renew(i.id));
      this.toast.success('Renewed', i.title);
      void this.reload();
    } catch (e) {
      this.problem('Couldn’t renew it', e);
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
        this.lastReturn.set(r);
        this.toast.success('Book returned', r.title);
        this.refresh();
      });
  }
}
