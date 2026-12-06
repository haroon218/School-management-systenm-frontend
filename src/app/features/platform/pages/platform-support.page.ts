import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import {
  CATEGORY_META,
  STATUS_META,
  overdue,
  ticketRef,
  waiting,
  when,
} from '../../../shared/support/support.models';
import {
  UiAvatar,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiIcon,
  UiInput,
  UiPageHeader,
  UiSkeleton,
  UiStatCard,
  UiTabs,
  type TabItem,
} from '../../../shared/ui';
import { SupportInboxStore, type InboxView } from '../data-access/platform.stores';

const VIEWS: InboxView[] = ['active', 'open', 'answered', 'mine', 'resolved'];

/** `/platform/support` — every school's support tickets (5.11, D087). */
@Component({
  selector: 'app-platform-support-page',
  imports: [
    RouterLink,
    UiAvatar,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiInput,
    UiPageHeader,
    UiSkeleton,
    UiStatCard,
    UiTabs,
  ],
  providers: [SupportInboxStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './platform-support.page.html',
})
export class PlatformSupportPage {
  protected readonly store = inject(SupportInboxStore);
  private readonly auth = inject(AuthService);
  protected readonly category = CATEGORY_META;
  protected readonly status = STATUS_META.platform;
  protected readonly ref = ticketRef;
  protected readonly when = when;
  protected readonly waiting = waiting;
  protected readonly overdue = overdue;

  protected readonly tabs = computed<TabItem[]>(() => {
    const items = this.store.inbox()?.items ?? [];
    const me = this.auth.me()?.id;
    const n = (f: (s: (typeof items)[number]) => boolean) => items.filter(f).length;
    return [
      { id: 'active', label: 'Active', count: n((t) => t.status !== 'resolved') },
      { id: 'open', label: 'Needs reply', count: n((t) => t.status === 'open') },
      { id: 'answered', label: 'Waiting on school', count: n((t) => t.status === 'answered') },
      {
        id: 'mine',
        label: 'Assigned to me',
        count: n((t) => t.status !== 'resolved' && t.assignee?.id === me),
      },
      { id: 'resolved', label: 'Resolved', count: n((t) => t.status === 'resolved') },
    ];
  });

  protected setView(id: string): void {
    this.store.setView(VIEWS.includes(id as InboxView) ? (id as InboxView) : 'active');
  }
}
