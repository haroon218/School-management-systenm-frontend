import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  booleanAttribute,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';
import { UiIcon } from '../../shared/ui/icon/icon';
import { AuthService } from '../auth/auth.service';
import { TenantContext } from '../auth/tenant-context';
import {
  ADMIN_NAV,
  MODULE_PAGES,
  REPORT_PERMISSIONS,
  type NavItem,
  type NavPage,
  navVisible,
} from '../nav/nav.config';
import { matches, pathOf } from '../nav/url';

@Component({
  selector: 'app-sidebar',
  imports: [RouterLink, UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'nav-ink relative flex h-full flex-col text-nav-muted' },
  template: `
    <div class="flex h-16 shrink-0 items-center gap-3 px-4" [class.justify-center]="collapsed()">
      <span
        class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/95 shadow-md ring-1 ring-white/20"
      >
        <img src="brand/edvora-emblem-sm.png" alt="EDVORA" style="width: 1.9rem" />
      </span>
      @if (!collapsed()) {
        <div class="min-w-0">
          @if (ctx.tenant(); as t) {
            <p class="truncate text-sm font-semibold text-nav-fg">{{ t.name }}</p>
            <p class="flex items-center gap-1.5 truncate text-xs text-nav-subtle">
              <span class="size-1.5 shrink-0 rounded-full bg-success"></span
              >{{ ctx.branch()?.name }}
            </p>
          } @else {
            <p class="truncate text-sm font-semibold text-nav-fg">EDVORA</p>
            <p class="truncate text-xs text-nav-subtle">Platform console</p>
          }
        </div>
      }
    </div>

    <div class="mx-4 h-px bg-nav-line"></div>
    <nav class="nav-scroll flex-1 overflow-y-auto px-3 pb-6" aria-label="Main">
      @for (section of sections(); track section.title) {
        @if (!collapsed()) {
          <p
            class="mt-5 mb-1.5 px-3 text-[10.5px] font-semibold tracking-[0.12em] text-nav-subtle uppercase"
          >
            {{ section.title }}
          </p>
        } @else {
          <div class="mx-3 my-3 h-px bg-nav-line"></div>
        }
        <ul class="flex flex-col gap-0.5">
          @for (item of section.items; track item.link) {
            @let on = item.link === activeLink();
            @let group = !collapsed() && hasChildren(item);
            @let open = group && expanded() === item.link;
            <li>
              @if (group) {
                <button
                  type="button"
                  [attr.aria-expanded]="open"
                  [attr.aria-controls]="'nav-' + item.link"
                  (click)="toggle(item.link)"
                  class="group flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-all duration-150"
                  [class]="on ? groupCls : idleCls"
                >
                  <ui-icon [name]="item.icon" [size]="18" class="shrink-0" />
                  <span class="min-w-0 flex-1 truncate">{{ item.label }}</span>
                  <ui-icon
                    name="chevron-down"
                    [size]="14"
                    class="shrink-0 opacity-60 transition-transform"
                    [class.-rotate-90]="!open"
                  />
                </button>
                @if (open) {
                  <ul
                    [id]="'nav-' + item.link"
                    class="nav-open mt-1 mb-1.5 ml-[1.35rem] flex flex-col gap-0.5 border-l border-nav-line pl-3"
                  >
                    @for (c of pages(item.link); track c.link) {
                      @let cur = on && c.link === activeChild();
                      <li>
                        <a
                          [routerLink]="c.link"
                          [attr.aria-current]="cur ? 'page' : null"
                          (click)="navigate.emit()"
                          class="relative block truncate rounded-lg px-2.5 py-1.5 text-[13px] transition-all duration-150"
                          [class]="cur ? 'nav-active font-medium' : idleCls"
                          >{{ c.label }}</a
                        >
                      </li>
                    }
                  </ul>
                }
              } @else {
                <a
                  [routerLink]="landing(item)"
                  [attr.aria-current]="on ? 'page' : null"
                  [attr.title]="collapsed() ? item.label : null"
                  (click)="navigate.emit()"
                  class="group flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-all duration-150"
                  [class]="on ? 'nav-active font-medium' : idleCls"
                  [class.justify-center]="collapsed()"
                >
                  <ui-icon [name]="item.icon" [size]="18" class="shrink-0" />
                  @if (!collapsed()) {
                    <span class="min-w-0 flex-1 truncate">{{ item.label }}</span>
                  }
                </a>
              }
            </li>
          }
        </ul>
      }
    </nav>
    @if (!collapsed() && ctx.tenant() && (canReports() || canSupport())) {
      <div class="flex gap-1.5 border-t border-nav-line p-3">
        @if (canReports()) {
          <a
            routerLink="/reports"
            (click)="navigate.emit()"
            class="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-nav-hover px-2 py-2 text-xs font-medium text-nav-fg transition-colors hover:bg-white/15"
          >
            <ui-icon name="chart" [size]="14" /> Reports
          </a>
        }
        @if (canSupport()) {
          <a
            routerLink="/support"
            (click)="navigate.emit()"
            class="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-nav-hover px-2 py-2 text-xs font-medium text-nav-fg transition-colors hover:bg-white/15"
          >
            <ui-icon name="sparkles" [size]="14" /> Help
          </a>
        }
      </div>
    }
  `,
  styles: `
    .nav-scroll {
      scrollbar-width: thin;
      scrollbar-color: oklch(1 0 0 / 0.15) transparent;
    }
    .nav-open {
      animation: open 180ms var(--ease-out-soft);
    }
    @keyframes open {
      from {
        opacity: 0;
        transform: translateY(-4px);
      }
    }
  `,
})
export class Sidebar {
  readonly collapsed = input(false, { transform: booleanAttribute });
  readonly navigate = output<void>();

  protected readonly ctx = inject(TenantContext);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  private readonly path = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => pathOf(this.router.url)),
    ),
    { initialValue: pathOf(this.router.url) },
  );

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Resting entry, open module header (its page carries the lit pill). */
  protected readonly idleCls =
    'text-nav-muted hover:bg-nav-hover hover:text-nav-fg hover:translate-x-0.5';
  protected readonly canReports = computed(
    () => !!this.auth.me() && this.auth.canAny(REPORT_PERMISSIONS),
  );
  protected readonly canSupport = computed(
    () => !!this.auth.me() && this.auth.canAny(['school.support.contact']),
  );
  protected readonly groupCls = 'bg-nav-hover font-medium text-nav-fg';

  /** The module whose pages are listed (one at a time). Follows navigation; the header toggles it. */
  protected readonly expanded = linkedSignal(() => this.activeLink());

  protected toggle(link: string): void {
    this.expanded.update((cur) => (cur === link ? '' : link));
  }

  /** Where a plain entry leads: a module's only page when it has one (e.g. a role that sees just one). */
  protected landing(item: NavItem): string {
    return this.pages(item.link)[0]?.link ?? item.link;
  }

  constructor() {
    // Keep the current page visible when a long module list pushes it below the fold.
    afterRenderEffect(() => {
      this.path();
      this.host.nativeElement
        .querySelector('[aria-current=page]')
        ?.scrollIntoView?.({ block: 'nearest' });
    });
  }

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

  /** A module's pages the user may open. */
  protected pages(link: string): readonly NavPage[] {
    this.auth.me(); // recompute when permissions change
    return (MODULE_PAGES[link] ?? []).filter(
      (c) => !c.permissions || this.auth.canAny(c.permissions),
    );
  }

  protected hasChildren(item: NavItem): boolean {
    return this.pages(item.link).length > 1;
  }

  /** The entry for the current page: the longest match, counting the module's own pages. */
  protected readonly activeLink = computed(() => {
    const path = this.path();
    let best = '';
    let score = 0;
    for (const s of this.sections()) {
      for (const i of s.items) {
        const exact = i.link === '/settings' || i.link === '/platform';
        const lens = [
          matches(path, i.link, exact) ? i.link.length : 0,
          ...this.pages(i.link).map((c) => (matches(path, c.link, c.exact) ? c.link.length : 0)),
        ];
        const n = Math.max(...lens);
        if (n > score) [best, score] = [i.link, n];
      }
    }
    return best;
  });

  /** The open page among the active module's pages (longest match). */
  protected readonly activeChild = computed(() => {
    const path = this.path();
    return this.pages(this.activeLink())
      .filter((c) => matches(path, c.link, c.exact))
      .reduce((a, c) => (c.link.length > a.length ? c.link : a), '');
  });
}
