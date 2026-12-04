import { CdkMenuTrigger } from '@angular/cdk/menu';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { Router } from '@angular/router';
import { UiButton } from '../../shared/ui/button/button';
import { UiIcon } from '../../shared/ui/icon/icon';
import type { IconName } from '../../shared/ui/icon/icons';
import { UiMenu, UiMenuItem, UiMenuSeparator } from '../../shared/ui/menu/menu';
import { UiSpinner } from '../../shared/ui/spinner/spinner';
import { type AppNotification, NotificationsService } from '../notifications/notifications.service';

const EVENT_ICON: Record<string, IconName> = {
  'announcement.published': 'megaphone',
  'attendance.absent': 'calendar-check',
  'exams.results_published': 'trophy',
};

/** Topbar 🔔: unread badge and a panel with the latest notifications. */
@Component({
  selector: 'app-notification-bell',
  imports: [
    CdkMenuTrigger,
    DatePipe,
    UiButton,
    UiIcon,
    UiMenu,
    UiMenuItem,
    UiMenuSeparator,
    UiSpinner,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      uiButton
      variant="ghost"
      size="icon"
      icon="bell"
      class="relative"
      [attr.aria-label]="
        svc.unread() ? 'Notifications, ' + svc.unread() + ' unread' : 'Notifications'
      "
      [cdkMenuTriggerFor]="panel"
      (cdkMenuOpened)="svc.load()"
    >
      @if (svc.unread()) {
        <span
          class="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] leading-none font-semibold text-white tabular-nums ring-2 ring-surface"
          aria-hidden="true"
          >{{ svc.unread() > 9 ? '9+' : svc.unread() }}</span
        >
      }
    </button>
    <ng-template #panel>
      <ui-menu class="w-[min(22rem,calc(100vw-2rem))]">
        <div class="flex items-center justify-between px-2.5 pt-1.5 pb-1">
          <p class="text-sm font-semibold text-fg">Notifications</p>
          @if (svc.unread()) {
            <span class="text-xs text-fg-muted">{{ svc.unread() }} unread</span>
          }
        </div>
        @if (svc.error()) {
          <p class="px-2.5 py-4 text-sm text-fg-muted">Couldn't load notifications.</p>
        } @else if (!svc.items()) {
          <div class="flex justify-center py-6"><ui-spinner /></div>
        } @else if (!svc.items()!.length) {
          <p class="px-2.5 py-6 text-center text-sm text-fg-muted">You're all caught up.</p>
        } @else {
          <div class="max-h-[60vh] overflow-y-auto">
            @for (n of svc.items(); track n.id) {
              <button uiMenuItem class="items-start! py-2!" (cdkMenuItemTriggered)="open(n)">
                <ui-icon
                  [name]="icon(n)"
                  [size]="16"
                  class="mt-0.5 shrink-0"
                  [class]="n.read_at ? 'text-fg-subtle' : 'text-primary-600'"
                />
                <span class="min-w-0 flex-1">
                  <span
                    class="block truncate text-sm"
                    [class]="n.read_at ? 'text-fg-muted' : 'font-medium text-fg'"
                    >{{ n.title }}</span
                  >
                  <span class="line-clamp-2 text-xs text-fg-muted">{{ n.body }}</span>
                  <span class="text-[11px] text-fg-subtle">{{
                    n.created_at | date: 'MMM d, h:mm a'
                  }}</span>
                </span>
                @if (!n.read_at) {
                  <span class="mt-1.5 size-2 shrink-0 rounded-full bg-primary-600">
                    <span class="sr-only">Unread</span>
                  </span>
                }
              </button>
            }
          </div>
        }
        <ui-menu-separator />
        @if (svc.unread()) {
          <button uiMenuItem icon="check" (cdkMenuItemTriggered)="svc.readAll()">
            Mark all as read
          </button>
        }
        <button uiMenuItem icon="megaphone" (cdkMenuItemTriggered)="router.navigate(['/notices'])">
          All notices
        </button>
      </ui-menu>
    </ng-template>
  `,
})
export class NotificationBell {
  protected readonly svc = inject(NotificationsService);
  protected readonly router = inject(Router);

  constructor() {
    this.svc.start(inject(DestroyRef));
  }

  protected icon(n: AppNotification): IconName {
    return EVENT_ICON[n.event_key] ?? 'bell';
  }

  protected open(n: AppNotification): void {
    void this.svc.read(n);
    if (n.link) void this.router.navigateByUrl(n.link);
  }
}
