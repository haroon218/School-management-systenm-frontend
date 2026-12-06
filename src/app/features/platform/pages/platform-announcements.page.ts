import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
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
  UiStatCard,
  UiTabs,
  type TabItem,
} from '../../../shared/ui';
import { AnnouncementDialog, type AnnouncementDialogData } from '../components/announcement.dialog';
import {
  AUDIENCE_META,
  STATE_META,
  TONE_META,
  windowText,
  type Announcement,
  type AnnouncementTone,
} from '../data-access/announcements.models';
import { PlatformApi, errorText } from '../data-access/platform.api';
import { AnnouncementsStore } from '../data-access/platform.stores';

const ACCENT: Record<AnnouncementTone, { bar: string; chip: string }> = {
  info: { bar: 'bg-info', chip: 'bg-info-soft text-info' },
  warning: { bar: 'bg-warning', chip: 'bg-warning-soft text-warning' },
  critical: { bar: 'bg-danger', chip: 'bg-danger-soft text-danger' },
};

/** `/platform/announcements` — notices from Campus OS to the staff of every school (5.9, D085). */
@Component({
  selector: 'app-platform-announcements-page',
  imports: [
    DatePipe,
    DecimalPipe,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiPageHeader,
    UiSkeleton,
    UiStatCard,
    UiTabs,
  ],
  providers: [AnnouncementsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './platform-announcements.page.html',
})
export class PlatformAnnouncementsPage {
  protected readonly store = inject(AnnouncementsStore);
  private readonly api = inject(PlatformApi);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly tone = TONE_META;
  protected readonly state = STATE_META;
  protected readonly audience = AUDIENCE_META;
  protected readonly accent = ACCENT;
  protected readonly windowText = windowText;

  protected readonly tab = signal<'current' | 'past'>('current');
  protected readonly current = computed(() =>
    this.store
      .items()
      .filter((a) => a.state === 'live' || a.state === 'scheduled')
      // Live first (critical on top), then scheduled by start.
      .sort((a, b) =>
        a.state !== b.state
          ? a.state === 'live'
            ? -1
            : 1
          : a.state === 'live'
            ? Number(b.tone === 'critical') - Number(a.tone === 'critical') ||
              b.starts_at.localeCompare(a.starts_at)
            : a.starts_at.localeCompare(b.starts_at),
      ),
  );
  protected readonly past = computed(() =>
    this.store.items().filter((a) => a.state === 'ended' || a.state === 'archived'),
  );
  protected readonly shown = computed(() =>
    this.tab() === 'current' ? this.current() : this.past(),
  );
  protected readonly tabs = computed<TabItem[]>(() => [
    { id: 'current', label: 'Live & upcoming', count: this.current().length },
    { id: 'past', label: 'Past', count: this.past().length },
  ]);
  protected readonly stats = computed(() => {
    const items = this.store.items();
    return {
      live: items.filter((a) => a.state === 'live').length,
      scheduled: items.filter((a) => a.state === 'scheduled').length,
      dismissed: items.reduce((n, a) => n + a.dismissals, 0),
    };
  });

  protected setTab(id: string): void {
    this.tab.set(id === 'past' ? 'past' : 'current');
  }

  protected async compose(announcement?: Announcement): Promise<void> {
    const ref = this.dialogs.open<Announcement, AnnouncementDialogData, AnnouncementDialog>(
      AnnouncementDialog,
      { announcement },
    );
    const saved = await firstValueFrom(ref.closed);
    if (!saved) return;
    this.store.upsert(saved);
    this.tab.set(saved.state === 'live' || saved.state === 'scheduled' ? 'current' : 'past');
    this.toast.success(
      announcement
        ? 'Announcement updated.'
        : saved.state === 'scheduled'
          ? 'Announcement scheduled.'
          : 'Announcement posted to every school.',
    );
  }

  protected async archive(a: Announcement): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: 'Archive this announcement?',
      message: `“${a.title}” comes down at every school straight away. This can't be undone.`,
      confirmText: 'Archive',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      this.store.upsert(await this.api.archiveAnnouncement(a.id));
      this.toast.success('Announcement archived.');
    } catch (e) {
      this.toast.error(errorText(e, 'Could not archive the announcement'));
    }
  }
}
