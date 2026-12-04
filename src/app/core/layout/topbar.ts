import { CdkMenuTrigger } from '@angular/cdk/menu';
import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import {
  UiAvatar,
  UiButton,
  UiIcon,
  UiMenu,
  UiMenuItem,
  UiMenuSeparator,
  UiSelect,
} from '../../shared/ui';
import { AuthService } from '../auth/auth.service';
import { TenantContext } from '../auth/tenant-context';
import { ThemeService } from '../theme/theme.service';

@Component({
  selector: 'app-topbar',
  imports: [
    CdkMenuTrigger,
    UiAvatar,
    UiButton,
    UiIcon,
    UiMenu,
    UiMenuItem,
    UiMenuSeparator,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'sticky top-0 z-20 flex h-16 shrink-0 items-center gap-3 border-b border-border bg-surface/85 px-4 backdrop-blur-md sm:px-6',
  },
  template: `
    <button
      uiButton
      variant="ghost"
      size="icon"
      icon="menu"
      class="lg:hidden"
      aria-label="Open menu"
      (click)="menu.emit()"
    ></button>
    <button
      uiButton
      variant="ghost"
      size="icon"
      [icon]="'panel-left-close'"
      class="max-lg:hidden!"
      aria-label="Toggle sidebar"
      (click)="collapse.emit()"
    ></button>

    <label class="relative hidden max-w-sm flex-1 md:block">
      <span class="sr-only">Search</span>
      <ui-icon
        name="search"
        [size]="16"
        class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-subtle"
      />
      <input
        type="search"
        placeholder="Search students, staff, invoices…"
        class="h-9 w-full rounded-md border border-border bg-surface-2 pr-14 pl-9 text-sm placeholder:text-fg-subtle focus:border-primary-500 focus:bg-surface focus:ring-3 focus:ring-primary-500/20 focus:outline-none"
      />
      <kbd
        class="absolute top-1/2 right-2 -translate-y-1/2 rounded border border-border bg-surface px-1.5 text-[10px] text-fg-subtle"
        >⌘K</kbd
      >
    </label>

    <div class="ml-auto flex items-center gap-2">
      @if (ctx.branches().length > 1) {
        <select
          uiSelect
          class="hidden w-40! sm:block"
          aria-label="Branch"
          (change)="ctx.selectBranch($any($event.target).value)"
        >
          @for (b of ctx.branches(); track b.id) {
            <option [value]="b.id" [selected]="b.id === ctx.branchId()">{{ b.name }}</option>
          }
        </select>
      }
      <select
        uiSelect
        class="hidden w-28! sm:block"
        aria-label="Academic year"
        (change)="ctx.selectAcademicYear($any($event.target).value)"
      >
        @for (y of ctx.yearsForBranch(); track y.id) {
          <option [value]="y.id" [selected]="y.id === ctx.academicYearId()">{{ y.name }}</option>
        }
      </select>

      <button
        uiButton
        variant="ghost"
        size="icon"
        [icon]="theme.isDark() ? 'sun' : 'moon'"
        aria-label="Toggle theme"
        (click)="theme.toggle()"
      ></button>
      <button
        uiButton
        variant="ghost"
        size="icon"
        icon="bell"
        aria-label="Notifications"
        class="relative"
      >
        <span
          class="absolute top-2 right-2 size-2 rounded-full bg-danger ring-2 ring-surface"
        ></span>
      </button>

      @if (auth.me(); as me) {
        <button
          type="button"
          class="flex items-center gap-2 rounded-full p-0.5 hover:bg-surface-2 sm:pr-2"
          [cdkMenuTriggerFor]="userMenu"
          aria-label="Account menu"
        >
          <ui-avatar [name]="me.full_name" [src]="me.avatar_url" [size]="32" />
          <span class="hidden text-left sm:block">
            <span class="block text-xs font-medium text-fg">{{ me.full_name }}</span>
            <span class="block text-[11px] text-fg-subtle capitalize">{{ me.user_type }}</span>
          </span>
          <ui-icon name="chevron-down" [size]="14" class="hidden text-fg-subtle sm:block" />
        </button>
        <ng-template #userMenu>
          <ui-menu>
            <div class="px-2.5 py-2">
              <p class="text-sm font-medium text-fg">{{ me.full_name }}</p>
              <p class="text-xs text-fg-subtle">{{ me.email }}</p>
            </div>
            <ui-menu-separator />
            <button uiMenuItem icon="settings">Account settings</button>
            <ui-menu-separator />
            <button uiMenuItem icon="logout" tone="danger" (cdkMenuItemTriggered)="auth.logout()">
              Sign out
            </button>
          </ui-menu>
        </ng-template>
      }
    </div>
  `,
})
export class Topbar {
  readonly menu = output<void>();
  readonly collapse = output<void>();
  protected readonly auth = inject(AuthService);
  protected readonly ctx = inject(TenantContext);
  protected readonly theme = inject(ThemeService);
}
