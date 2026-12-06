import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { UiIcon } from '../../shared/ui';
import { AuthService } from '../auth/auth.service';
import { TenantContext } from '../auth/tenant-context';
import { ADMIN_NAV, navVisible } from '../nav/nav.config';

@Component({
  selector: 'app-sidebar',
  imports: [RouterLink, RouterLinkActive, UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex h-full flex-col border-r border-border bg-surface' },
  template: `
    <div class="flex h-16 shrink-0 items-center gap-3 px-4" [class.justify-center]="collapsed()">
      <span
        class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-600 text-white shadow-sm"
      >
        <ui-icon name="graduation-cap" [size]="20" />
      </span>
      @if (!collapsed()) {
        <div class="min-w-0">
          @if (ctx.tenant(); as t) {
            <p class="truncate text-sm font-semibold text-fg">{{ t.name }}</p>
            <p class="truncate text-xs text-fg-subtle">{{ ctx.branch()?.name }}</p>
          } @else {
            <p class="truncate text-sm font-semibold text-fg">Campus OS</p>
            <p class="truncate text-xs text-fg-subtle">Platform console</p>
          }
        </div>
      }
    </div>

    <nav class="flex-1 overflow-y-auto px-3 pb-4" aria-label="Main">
      @for (section of sections(); track section.title) {
        @if (!collapsed()) {
          <p
            class="mt-5 mb-1.5 px-3 text-[11px] font-semibold tracking-wider text-fg-subtle uppercase"
          >
            {{ section.title }}
          </p>
        } @else {
          <div class="mx-3 my-3 h-px bg-border"></div>
        }
        <ul class="flex flex-col gap-0.5">
          @for (item of section.items; track item.link) {
            <li>
              <a
                [routerLink]="item.link"
                routerLinkActive="bg-primary-50 text-primary-700! dark:bg-primary-900/40 dark:text-primary-200! font-medium"
                [routerLinkActiveOptions]="{
                  exact: item.link === '/settings' || item.link === '/platform',
                }"
                [attr.title]="collapsed() ? item.label : null"
                (click)="navigate.emit()"
                class="group flex items-center gap-3 rounded-md px-3 py-2 text-sm text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
                [class.justify-center]="collapsed()"
              >
                <ui-icon [name]="item.icon" [size]="18" class="shrink-0" />
                @if (!collapsed()) {
                  <span class="truncate">{{ item.label }}</span>
                }
              </a>
            </li>
          }
        </ul>
      }
    </nav>
  `,
})
export class Sidebar {
  readonly collapsed = input(false, { transform: booleanAttribute });
  readonly navigate = output<void>();

  protected readonly ctx = inject(TenantContext);
  private readonly auth = inject(AuthService);

  /** Hide items the user can't access; drop empty sections. */
  protected readonly sections = computed(() => {
    const me = this.auth.me(); // recompute when permissions change
    const type = me?.user_type;
    const modules = me?.tenant?.modules;
    return ADMIN_NAV.map((s) => ({
      ...s,
      items: s.items.filter((i) => navVisible(i, type, (p) => this.auth.canAny(p), modules)),
    })).filter((s) => s.items.length > 0);
  });
}
