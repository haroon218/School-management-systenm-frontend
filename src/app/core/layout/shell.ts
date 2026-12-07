import {
  ChangeDetectionStrategy,
  Component,
  ViewContainerRef,
  afterNextRender,
  signal,
  viewChild,
} from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { storage } from '../../shared/utils/storage';
import { AccountBanner } from './account-banner';
import { Sidebar } from './sidebar';
import { Topbar } from './topbar';

/** Authenticated app layout: collapsible sidebar (desktop), drawer (mobile), sticky topbar. */
@Component({
  selector: 'app-shell',
  imports: [AccountBanner, RouterOutlet, Sidebar, Topbar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'app-backdrop flex h-dvh overflow-hidden print:block print:h-auto print:overflow-visible',
  },
  template: `
    <!-- Desktop sidebar -->
    <aside
      class="hidden shrink-0 transition-[width] duration-200 ease-out-soft lg:block print:hidden!"
      [class.w-64]="!collapsed()"
      [class.w-[4.5rem]]="collapsed()"
    >
      <app-sidebar [collapsed]="collapsed()" />
    </aside>

    <!-- Mobile drawer -->
    @if (drawerOpen()) {
      <div
        class="fixed inset-0 z-40 bg-overlay lg:hidden"
        (click)="drawerOpen.set(false)"
        aria-hidden="true"
      ></div>
      <aside
        class="fixed inset-y-0 left-0 z-50 w-72 overflow-hidden rounded-r-2xl shadow-lg lg:hidden"
        style="animation: drawer-in 200ms ease-out"
      >
        <app-sidebar (navigate)="drawerOpen.set(false)" />
      </aside>
    }

    <div class="flex min-w-0 flex-1 flex-col">
      <app-topbar
        class="print:hidden"
        (menu)="drawerOpen.set(true)"
        (collapse)="toggleCollapse()"
      />
      <app-account-banner class="print:hidden" />
      <!-- Announcements from EDVORA (5.9), loaded after start-up (see constructor). -->
      <ng-container #notices />
      <main id="main" class="flex-1 overflow-y-auto print:overflow-visible">
        <div
          class="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 print:max-w-none print:p-0"
        >
          <router-outlet />
        </div>
      </main>
    </div>
  `,
  styles: `
    @keyframes drawer-in {
      from {
        transform: translateX(-100%);
      }
    }
  `,
})
export class Shell {
  protected readonly collapsed = signal(storage.get('sidebar') === 'collapsed');
  protected readonly drawerOpen = signal(false);
  private readonly noticeSlot = viewChild.required('notices', { read: ViewContainerRef });

  constructor() {
    // A lazy chunk, so announcements stay out of the initial bundle.
    afterNextRender(() => {
      void import('./platform-notices').then((m) => {
        const ref = this.noticeSlot().createComponent(m.PlatformNotices);
        ref.location.nativeElement.classList.add('print:hidden');
      });
    });
  }

  protected toggleCollapse(): void {
    this.collapsed.update((c) => !c);
    storage.set('sidebar', this.collapsed() ? 'collapsed' : 'expanded');
  }
}
