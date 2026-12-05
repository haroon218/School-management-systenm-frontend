import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DialogService } from '../../../shared/ui/dialog/dialog';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { LibraryNav } from '../components/library-nav';
import { LibraryApi } from '../data-access/library.api';
import { LIB_ERRORS, RES_STATUS, type Reservation } from '../data-access/library.models';

/** `/library/reservations` — who is waiting for which title; copies held for pick-up first. */
@Component({
  selector: 'app-reservations-page',
  imports: [
    DatePipe,
    LibraryNav,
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
      title="Reservations"
      description="Copies held for pick-up, and who is next in line for each title."
      [breadcrumbs]="[{ label: 'Library', link: '/library' }, { label: 'Reservations' }]"
    />
    <app-library-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load reservations" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (items() === null) {
      <ui-card><ui-skeleton class="h-32" /></ui-card>
    } @else if (!items()!.length) {
      <ui-card>
        <ui-empty-state
          icon="clock"
          title="No reservations"
          description="When every copy of a title is out, reserve it from the book's page."
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-border text-left text-xs text-fg-muted">
                <th class="px-4 py-2.5 font-medium">Book</th>
                <th class="px-4 py-2.5 font-medium">Borrower</th>
                <th class="px-4 py-2.5 font-medium">Status</th>
                <th class="px-4 py-2.5 font-medium">Reserved</th>
                <th class="px-4 py-2.5"><span class="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (r of items(); track r.id) {
                <tr [attr.data-testid]="'res-' + r.borrower_name">
                  <td class="px-4 py-3">
                    <a
                      [routerLink]="['/library/books', r.book_id]"
                      class="font-medium text-fg hover:underline"
                      >{{ r.title }}</a
                    >
                  </td>
                  <td class="px-4 py-3">
                    <div class="text-fg">{{ r.borrower_name }}</div>
                    <div class="text-xs text-fg-muted">{{ r.borrower_code }}</div>
                  </td>
                  <td class="px-4 py-3">
                    <ui-badge [tone]="tone(r)">{{ label(r) }}</ui-badge>
                    @if (r.status === 'ready') {
                      <div class="mt-1 text-xs text-fg-muted">
                        {{ r.copy_accession_no }} · until {{ r.ready_until | date: 'd MMM' }}
                      </div>
                    }
                  </td>
                  <td class="px-4 py-3 text-fg-muted">{{ r.created_at | date: 'd MMM' }}</td>
                  <td class="px-4 py-3 text-right">
                    <button uiButton variant="ghost" size="sm" (click)="cancel(r)">Cancel</button>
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
export class ReservationsPage {
  private readonly api = inject(LibraryApi);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly items = signal<Reservation[] | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    void this.load();
  }

  protected tone(r: Reservation) {
    return RES_STATUS[r.status].tone;
  }

  protected label(r: Reservation): string {
    return r.status === 'waiting' ? `Waiting · #${r.queue_position}` : RES_STATUS[r.status].label;
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.items.set(null);
    try {
      this.items.set(await firstValueFrom(this.api.reservations()));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async cancel(r: Reservation): Promise<void> {
    const ok = await this.dialog.confirm({
      title: 'Cancel this reservation?',
      message:
        r.status === 'ready'
          ? `The copy held for ${r.borrower_name} goes to the next in line, or back on the shelf.`
          : `${r.borrower_name} leaves the queue for “${r.title}”.`,
      confirmText: 'Cancel reservation',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.cancelReservation(r.id));
      this.toast.success('Reservation cancelled');
      void this.load();
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t cancel it', LIB_ERRORS[p.code] ?? p.detail);
    }
  }
}
