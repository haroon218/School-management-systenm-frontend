import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  CATEGORY_META,
  STATUS_META,
  ticketRef,
  when,
  type TicketThread,
} from '../../../shared/support/support.models';
import {
  DialogService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiIcon,
  UiPageHeader,
  UiSkeleton,
  UiTabs,
  type TabItem,
} from '../../../shared/ui';
import { NewTicketDialog } from '../components/new-ticket.dialog';
import { SupportTicketsStore } from '../data-access/support.stores';

/** `/support` — the school's tickets with Campus OS (5.11, D087). */
@Component({
  selector: 'app-support-page',
  imports: [
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiPageHeader,
    UiSkeleton,
    UiTabs,
  ],
  providers: [SupportTicketsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './support.page.html',
})
export class SupportPage {
  protected readonly store = inject(SupportTicketsStore);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly category = CATEGORY_META;
  protected readonly status = STATUS_META.school;
  protected readonly ref = ticketRef;
  protected readonly when = when;

  protected readonly tab = signal<'active' | 'resolved'>('active');
  protected readonly shown = computed(() =>
    this.tab() === 'active' ? this.store.active() : this.store.resolved(),
  );
  protected readonly tabs = computed<TabItem[]>(() => [
    { id: 'active', label: 'Active', count: this.store.active().length },
    { id: 'resolved', label: 'Resolved', count: this.store.resolved().length },
  ]);

  protected setTab(id: string): void {
    this.tab.set(id === 'resolved' ? 'resolved' : 'active');
  }

  protected async newTicket(): Promise<void> {
    const ref = this.dialogs.open<TicketThread, undefined, NewTicketDialog>(
      NewTicketDialog,
      undefined,
    );
    const t = await firstValueFrom(ref.closed);
    if (!t) return;
    this.toast.success(`Ticket ${ticketRef(t)} sent. We'll reply here.`);
    void this.router.navigate(['/support', t.id]);
  }
}
