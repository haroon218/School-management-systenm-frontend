import { CdkMenuTrigger } from '@angular/cdk/menu';
import { ChangeDetectionStrategy, Component, computed, inject, output } from '@angular/core';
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
import { NotificationBell } from './notification-bell';

@Component({
  selector: 'app-topbar',
  imports: [
    CdkMenuTrigger,
    NotificationBell,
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
      'sticky top-0 z-20 flex h-16 shrink-0 items-center gap-3 border-b border-border/60 bg-surface/70 px-4 backdrop-blur-xl backdrop-saturate-150 sm:px-6',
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

    @if (inSchool()) {
      <label class="relative hidden max-w-sm flex-1 md:block">
        <span class="sr-only">Search</span>
        <ui-icon
          name="search"
          [size]="16"
          class="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-fg-subtle"
        />
        <input
          type="search"
          placeholder="Search students, staff, invoices…"
          class="h-10 w-full rounded-full border border-border bg-surface/80 pr-14 pl-10 shadow-xs text-sm placeholder:text-fg-subtle focus:border-primary-500 focus:bg-surface focus:ring-3 focus:ring-primary-500/20 focus:outline-none"
        />
        <kbd
          class="absolute top-1/2 right-3 -translate-y-1/2 rounded-md border border-border bg-surface px-1.5 text-[10px] text-fg-subtle"
          >⌘K</kbd
        >
      </label>
    }

    <div class="ml-auto flex items-center gap-2">
      @if (inSchool()) {
        <!-- Phones: the switchers below are hidden, so branch and year are picked from this menu. -->
        <button
          type="button"
          class="flex min-w-0 items-center gap-1 rounded-md border border-border px-2 py-1.5 text-xs font-medium text-fg hover:bg-surface-2 sm:hidden"
          [cdkMenuTriggerFor]="contextMenu"
          [attr.aria-label]="'Branch and year: ' + contextLabel()"
        >
          @if (ctx.branches().length > 1) {
            <span class="max-w-24 truncate">{{ ctx.branch()?.name }}</span>
            <span class="text-fg-subtle" aria-hidden="true">·</span>
          }
          <span class="shrink-0">{{ ctx.academicYear()?.name ?? 'Year' }}</span>
          <ui-icon name="chevron-down" [size]="14" class="shrink-0 text-fg-subtle" />
        </button>
        <ng-template #contextMenu>
          <ui-menu class="max-h-[70vh] overflow-y-auto">
            @if (ctx.branches().length > 1) {
              <p
                class="px-2.5 pt-1.5 pb-1 text-[11px] font-medium tracking-wide text-fg-subtle uppercase"
              >
                Branch
              </p>
              @for (b of ctx.branches(); track b.id) {
                <button
                  uiMenuItem
                  [checked]="b.id === ctx.branchId()"
                  (cdkMenuItemTriggered)="ctx.selectBranch(b.id)"
                >
                  {{ b.name }}
                </button>
              }
              <ui-menu-separator />
            }
            <p
              class="px-2.5 pt-1.5 pb-1 text-[11px] font-medium tracking-wide text-fg-subtle uppercase"
            >
              Academic year
            </p>
            @for (y of ctx.yearsForBranch(); track y.id) {
              <button
                uiMenuItem
                [checked]="y.id === ctx.academicYearId()"
                (cdkMenuItemTriggered)="ctx.selectAcademicYear(y.id)"
              >
                {{ y.name }}
              </button>
            }
          </ui-menu>
        </ng-template>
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
      }

      <button
        uiButton
        variant="ghost"
        size="icon"
        [icon]="theme.isDark() ? 'sun' : 'moon'"
        aria-label="Toggle theme"
        (click)="theme.toggle()"
      ></button>
      @if (inSchool()) {
        <app-notification-bell />
      }

      @if (auth.me(); as me) {
        <button
          type="button"
          class="flex items-center gap-2 rounded-full border border-border bg-surface/80 p-0.5 shadow-xs transition-colors hover:bg-surface-2 sm:pr-3"
          [cdkMenuTriggerFor]="userMenu"
          aria-label="Account menu"
        >
          <ui-avatar [name]="me.full_name" [src]="me.avatar_url" [size]="32" />
          <span class="hidden text-left sm:block">
            <span class="block text-xs font-medium text-fg">{{ me.full_name }}</span>
            <span class="block text-[11px] text-fg-subtle capitalize">{{
              me.user_type.replace('_', ' ')
            }}</span>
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
  /** School sessions get search, branch/year switchers and notifications; the platform console doesn't. */
  protected readonly inSchool = computed(() => !!this.ctx.tenant());
  protected readonly theme = inject(ThemeService);

  /** "Main Campus · 2026–27" when there are several branches, else just the year. */
  protected readonly contextLabel = computed(() => {
    const year = this.ctx.academicYear()?.name ?? 'Year';
    return this.ctx.branches().length > 1 ? `${this.ctx.branch()?.name ?? ''} · ${year}` : year;
  });
}
