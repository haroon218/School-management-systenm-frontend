import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem, type ListMeta } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { BookDrawer, type BookFormData } from '../components/book.drawer';
import { LibraryNav } from '../components/library-nav';
import { LibraryApi } from '../data-access/library.api';
import type { Book, BookSummary } from '../data-access/library.models';
import { CATALOG_MANAGE } from '../data-access/library.perms';

/** `/library/books` — the catalog: search by title, author, ISBN or accession number. */
@Component({
  selector: 'app-catalog-page',
  imports: [
    FormsModule,
    HasPermissionDirective,
    LibraryNav,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Catalog"
      description="Every title in the library, with copies on the shelf in your branches."
      [breadcrumbs]="[{ label: 'Library', link: '/library' }, { label: 'Catalog' }]"
    >
      <button uiButton *hasPermission="managePerm" (click)="add()">
        <ui-icon name="plus" [size]="16" /> Add book
      </button>
    </ui-page-header>
    <app-library-nav />

    <div class="mb-4 flex flex-wrap gap-3">
      <div class="relative min-w-64 flex-1">
        <ui-icon
          name="search"
          [size]="16"
          class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-muted"
        />
        <input
          uiInput
          class="pl-9!"
          type="search"
          aria-label="Search the catalog"
          placeholder="Title, author, ISBN or accession no."
          [ngModel]="q()"
          (ngModelChange)="search($event)"
        />
      </div>
      <select
        uiSelect
        class="sm:w-48!"
        aria-label="Category"
        [ngModel]="category()"
        (ngModelChange)="category.set($event); load()"
      >
        <option value="">All categories</option>
        @for (c of categories(); track c) {
          <option [value]="c">{{ c }}</option>
        }
      </select>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the catalog" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (books() === null) {
      <ui-card>
        <div class="flex flex-col gap-2">
          @for (i of [1, 2, 3, 4]; track i) {
            <ui-skeleton class="h-10" />
          }
        </div>
      </ui-card>
    } @else if (!books()!.length) {
      <ui-card>
        <ui-empty-state
          icon="library"
          [title]="q() || category() ? 'No books match' : 'The catalog is empty'"
          [description]="
            q() || category()
              ? 'Try another search.'
              : 'Add the books on your shelves to start lending.'
          "
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-border text-left text-xs text-fg-muted">
                <th class="px-4 py-2.5 font-medium">Title</th>
                <th class="px-4 py-2.5 font-medium">Category</th>
                <th class="px-4 py-2.5 font-medium">ISBN</th>
                <th class="px-4 py-2.5 font-medium">Copies</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (b of books(); track b.id) {
                <tr [attr.data-testid]="'book-' + b.title">
                  <td class="px-4 py-3">
                    <a
                      [routerLink]="['/library/books', b.id]"
                      class="font-medium text-fg hover:underline"
                      >{{ b.title }}</a
                    >
                    @if (b.authors.length) {
                      <div class="text-xs text-fg-muted">{{ b.authors.join(', ') }}</div>
                    }
                  </td>
                  <td class="px-4 py-3 text-fg-muted">{{ b.category ?? '—' }}</td>
                  <td class="px-4 py-3 text-fg-muted tabular-nums">{{ b.isbn ?? '—' }}</td>
                  <td class="px-4 py-3">
                    @if (!b.copies) {
                      <span class="text-fg-muted">None</span>
                    } @else {
                      <ui-badge [tone]="b.available ? 'success' : 'warning'"
                        >{{ b.available }} of {{ b.copies }} on shelf</ui-badge
                      >
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </ui-card>
      @if (meta()?.has_more) {
        <div class="mt-4 flex justify-center">
          <button uiButton variant="outline" [loading]="more()" (click)="loadMore()">
            Load more
          </button>
        </div>
      }
    }
  `,
})
export class CatalogPage {
  private readonly api = inject(LibraryApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly managePerm = CATALOG_MANAGE;
  protected readonly q = signal('');
  protected readonly category = signal('');
  protected readonly categories = signal<string[]>([]);
  protected readonly books = signal<BookSummary[] | null>(null);
  protected readonly meta = signal<ListMeta | null>(null);
  protected readonly more = signal(false);
  protected readonly error = signal<string | null>(null);
  private timer?: ReturnType<typeof setTimeout>;
  private run = 0;

  constructor() {
    void this.load();
    void firstValueFrom(this.api.categories()).then(
      (c) => this.categories.set(c),
      () => undefined,
    );
  }

  protected search(v: string): void {
    this.q.set(v);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.load(), 300);
  }

  async load(): Promise<void> {
    const run = ++this.run;
    this.error.set(null);
    this.books.set(null);
    try {
      const r = await firstValueFrom(this.api.books(this.q().trim(), this.category()));
      if (run !== this.run) return;
      this.books.set(r.items);
      this.meta.set(r.meta);
    } catch (e) {
      if (run === this.run) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async loadMore(): Promise<void> {
    const cursor = this.meta()?.next_cursor;
    if (!cursor || this.more()) return;
    this.more.set(true);
    try {
      const r = await firstValueFrom(this.api.books(this.q().trim(), this.category(), cursor));
      this.books.update((b) => [...(b ?? []), ...r.items]);
      this.meta.set(r.meta);
    } catch (e) {
      this.toast.error('Couldn’t load more', toProblem(e).detail);
    } finally {
      this.more.set(false);
    }
  }

  protected add(): void {
    this.drawer
      .open<Book, BookFormData>(
        BookDrawer,
        {
          categories: this.categories(),
          save: (input) => firstValueFrom(this.api.createBook(input)),
        },
        '34rem',
      )
      .closed.subscribe((b) => {
        if (!b) return;
        this.toast.success(
          'Book added',
          `${b.title} · ${b.copies} ${b.copies === 1 ? 'copy' : 'copies'}`,
        );
        void this.router.navigate(['/library/books', b.id]);
      });
  }
}
