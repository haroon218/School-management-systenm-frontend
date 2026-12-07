import { HttpClient, HttpContext } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Observable, catchError, debounceTime, forkJoin, map, of, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { UiIcon } from '../../shared/ui/icon/icon';
import type { IconName } from '../../shared/ui/icon/icons';
import { AuthService } from '../auth/auth.service';
import { TenantContext } from '../auth/tenant-context';
import { SILENT_ERRORS } from '../http/error.interceptor';
import { ADMIN_NAV, MODULE_PAGES, navVisible } from '../nav/nav.config';

export interface SearchHit {
  group: 'Pages' | 'Students' | 'Staff';
  label: string;
  detail: string;
  link: string;
  icon: IconName;
}

interface Person {
  id: string;
  full_name: string;
  admission_no?: string;
  employee_code?: string;
  enrollment?: { class_name: string; section_name?: string } | null;
  designation_name?: string;
}

/** Pages whose label (or module) contains every word typed, best (label starts with the query) first. */
export function matchPages(
  pages: readonly { label: string; module: string; link: string; icon: IconName }[],
  q: string,
  limit = 5,
): SearchHit[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return pages
    .map((p) => {
      const hay = `${p.module} ${p.label}`.toLowerCase();
      if (!words.every((w) => hay.includes(w))) return null;
      const score = p.label.toLowerCase().startsWith(words[0]) ? 0 : 1;
      return { score, p };
    })
    .filter((x): x is { score: number; p: (typeof pages)[number] } => !!x)
    .sort((a, b) => a.score - b.score || a.p.label.localeCompare(b.p.label))
    .slice(0, limit)
    .map(({ p }) => ({
      group: 'Pages' as const,
      label: p.label,
      detail: p.module === p.label ? 'Open page' : p.module,
      link: p.link,
      icon: p.icon,
    }));
}

/**
 * The top-bar search: pages you can open, plus students and staff by name, admission number or staff code.
 * Keyboard first: ⌘K / Ctrl+K or "/" anywhere focuses it, arrows move, Enter opens, Esc closes.
 */
@Component({
  selector: 'app-quick-search',
  imports: [UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'relative block',
    '(document:keydown)': 'shortcut($event)',
  },
  template: `
    <label class="relative block">
      <span class="sr-only">Search</span>
      <ui-icon
        name="search"
        [size]="16"
        class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-subtle"
      />
      <input
        #box
        type="search"
        role="combobox"
        autocomplete="off"
        aria-autocomplete="list"
        aria-controls="quick-search-results"
        [attr.aria-expanded]="open()"
        [attr.aria-activedescendant]="open() && hits().length ? 'qs-' + active() : null"
        [placeholder]="placeholder()"
        [value]="q()"
        (input)="type($any($event.target).value)"
        (focus)="focused.set(true)"
        (blur)="focused.set(false)"
        (keydown)="key($event)"
        class="h-9 w-full rounded-md border border-border bg-surface-2 pr-16 pl-9 text-sm placeholder:text-fg-subtle focus:border-primary-500 focus:bg-surface focus:ring-3 focus:ring-primary-500/20 focus:outline-none"
      />
      @if (!q()) {
        <kbd
          class="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded border border-border bg-surface px-1.5 text-[10px] text-fg-subtle"
          >{{ mac ? '⌘K' : 'Ctrl K' }}</kbd
        >
      }
    </label>

    @if (open()) {
      <div
        id="quick-search-results"
        role="listbox"
        aria-label="Search results"
        class="absolute top-full right-0 left-0 z-30 mt-1.5 max-h-[70vh] overflow-y-auto rounded-lg border border-border bg-surface py-1.5 shadow-lg"
        (mousedown)="$event.preventDefault()"
      >
        @for (h of hits(); track h.link; let i = $index) {
          @if (i === 0 || hits()[i - 1].group !== h.group) {
            <p
              class="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wider text-fg-subtle uppercase"
            >
              {{ h.group }}
            </p>
          }
          <button
            type="button"
            role="option"
            [id]="'qs-' + i"
            [attr.aria-selected]="i === active()"
            (mouseenter)="active.set(i)"
            (click)="go(h)"
            class="flex w-full items-center gap-3 px-3 py-2 text-left text-sm"
            [class.bg-surface-2]="i === active()"
          >
            <ui-icon [name]="h.icon" [size]="16" class="shrink-0 text-fg-subtle" />
            <span class="min-w-0 flex-1 truncate text-fg">{{ h.label }}</span>
            <span class="shrink-0 truncate text-xs text-fg-subtle">{{ h.detail }}</span>
          </button>
        } @empty {
          <p class="px-3 py-3 text-sm text-fg-muted">
            @if (loading()) {
              Searching…
            } @else {
              Nothing matches “{{ q() }}”.
            }
          </p>
        }
        @if (loading() && hits().length) {
          <p class="px-3 pt-1 pb-1.5 text-xs text-fg-subtle">Searching students and staff…</p>
        }
      </div>
    }
  `,
})
export class QuickSearch {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly ctx = inject(TenantContext);
  private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('box');

  protected readonly mac = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? '');
  protected readonly q = signal('');
  protected readonly focused = signal(false);
  protected readonly active = signal(0);
  protected readonly loading = signal(false);

  private readonly canStudents = computed(
    () => !!this.auth.me() && this.auth.canAny(['students.student.view']),
  );
  private readonly canStaff = computed(
    () => !!this.auth.me() && this.auth.canAny(['hr.employee.view']),
  );

  protected readonly placeholder = computed(() => {
    const what = [this.canStudents() && 'students', this.canStaff() && 'staff'].filter(Boolean);
    return what.length ? `Search pages, ${what.join(' and ')}…` : 'Search pages…';
  });

  /** Every page this user may open, flattened from the navigation. */
  private readonly pages = computed(() => {
    const me = this.auth.me();
    const out: { label: string; module: string; link: string; icon: IconName }[] = [];
    for (const s of ADMIN_NAV) {
      for (const i of s.items) {
        if (!navVisible(i, me?.user_type, (p) => this.auth.canAny(p), me?.tenant?.modules))
          continue;
        const pages = (MODULE_PAGES[i.link] ?? []).filter(
          (c) => !c.permissions || this.auth.canAny(c.permissions),
        );
        if (!pages.length)
          out.push({ label: i.label, module: i.label, link: i.link, icon: i.icon });
        for (const c of pages)
          out.push({
            label: c.exact ? i.label : c.label,
            module: i.label,
            link: c.link,
            icon: i.icon,
          });
      }
    }
    return out;
  });

  private readonly people = toSignal(
    toObservable(this.q).pipe(
      debounceTime(200),
      switchMap((raw) => {
        const q = raw.trim();
        if (q.length < 2 || this.auth.isDemo()) return of([] as SearchHit[]);
        this.loading.set(true);
        return forkJoin([
          this.canStudents() ? this.find('/students', q) : of([]),
          this.canStaff() ? this.find('/employees', q) : of([]),
        ]).pipe(
          map(([st, sf]) => [
            ...st.map((p): SearchHit => ({
              group: 'Students',
              label: p.full_name,
              detail: [
                p.admission_no,
                p.enrollment &&
                  [p.enrollment.class_name, p.enrollment.section_name].filter(Boolean).join(' '),
              ]
                .filter(Boolean)
                .join(' · '),
              link: `/students/${p.id}`,
              icon: 'graduation-cap',
            })),
            ...sf.map((p): SearchHit => ({
              group: 'Staff',
              label: p.full_name,
              detail: [p.employee_code, p.designation_name].filter(Boolean).join(' · '),
              link: `/staff/${p.id}`,
              icon: 'users',
            })),
          ]),
        );
      }),
    ),
    { initialValue: [] as SearchHit[] },
  );

  protected readonly hits = computed(() => {
    // Ignore people results that belong to an earlier query while the next one loads.
    const people = this.q().trim().length >= 2 ? this.people() : [];
    return [...matchPages(this.pages(), this.q()), ...people];
  });

  protected readonly open = computed(() => this.focused() && this.q().trim().length > 0);

  constructor() {
    toObservable(this.people).subscribe(() => this.loading.set(false));
  }

  protected type(v: string): void {
    this.q.set(v);
    this.active.set(0);
  }

  protected key(e: KeyboardEvent): void {
    const n = this.hits().length;
    if (e.key === 'ArrowDown' && n) {
      e.preventDefault();
      this.active.update((i) => (i + 1) % n);
    } else if (e.key === 'ArrowUp' && n) {
      e.preventDefault();
      this.active.update((i) => (i - 1 + n) % n);
    } else if (e.key === 'Enter' && n) {
      e.preventDefault();
      this.go(this.hits()[Math.min(this.active(), n - 1)]);
    } else if (e.key === 'Escape') {
      if (this.q()) this.type('');
      else this.box().nativeElement.blur();
    }
  }

  protected go(h: SearchHit): void {
    this.type('');
    this.box().nativeElement.blur();
    void this.router.navigateByUrl(h.link);
  }

  protected shortcut(e: KeyboardEvent): void {
    const t = e.target as HTMLElement | null;
    const typing =
      !!t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));
    const combo = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k';
    if (combo || (e.key === '/' && !typing)) {
      e.preventDefault();
      this.box().nativeElement.focus();
      this.box().nativeElement.select();
    }
  }

  private find(path: string, q: string): Observable<Person[]> {
    return this.http
      .get<{ data: Person[] }>(`${environment.apiUrl}${path}`, {
        params: {
          q,
          limit: 5,
          ...(this.ctx.branchId() ? { branch_id: this.ctx.branchId()! } : {}),
        },
        context: new HttpContext().set(SILENT_ERRORS, true),
      })
      .pipe(
        map((r) => r.data ?? []),
        catchError(() => of([])),
      );
  }
}
