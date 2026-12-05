import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DialogService } from '../../../shared/ui/dialog/dialog';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { BookDrawer, type BookFormData } from '../components/book.drawer';
import { CopiesDrawer, type CopiesFormData } from '../components/copies.drawer';
import { CopyDrawer, type CopyFormData } from '../components/copy.drawer';
import { LibraryNav } from '../components/library-nav';
import { ReserveDrawer, type ReserveFormData } from '../components/reserve.drawer';
import { LibraryApi } from '../data-access/library.api';
import {
  COPY_STATUS,
  LIB_ERRORS,
  type Book,
  type Copy,
  type CopyStatus,
  type Reservation,
} from '../data-access/library.models';
import { CATALOG_MANAGE, DESK } from '../data-access/library.perms';

/** `/library/books/:id` — a title, its copies and their status. */
@Component({
  selector: 'app-book-page',
  imports: [
    DatePipe,
    HasPermissionDirective,
    LibraryNav,
    MoneyPipe,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      [title]="book()?.title ?? 'Book'"
      [description]="book()?.authors?.join(', ') ?? ''"
      [breadcrumbs]="[
        { label: 'Library', link: '/library' },
        { label: 'Catalog', link: '/library/books' },
        { label: book()?.title ?? 'Book' },
      ]"
    >
      @if (book(); as b) {
        @if (!b.available && b.copies) {
          <button uiButton variant="outline" *hasPermission="deskPerm" (click)="reserve(b)">
            Reserve
          </button>
        }
        <ng-container *hasPermission="managePerm">
          <button uiButton variant="outline" (click)="edit(b)">
            <ui-icon name="pencil" [size]="16" /> Edit
          </button>
          <button uiButton (click)="addCopies(b)">
            <ui-icon name="plus" [size]="16" /> Add copies
          </button>
        </ng-container>
      }
    </ui-page-header>
    <app-library-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load this book" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!book()) {
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    } @else {
      @let b = book()!;
      <div class="grid gap-4 lg:grid-cols-3">
        <ui-card class="lg:col-span-1">
          <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt class="text-fg-muted">ISBN</dt>
            <dd class="text-fg tabular-nums">{{ b.isbn ?? '—' }}</dd>
            <dt class="text-fg-muted">Category</dt>
            <dd class="text-fg">{{ b.category ?? '—' }}</dd>
            <dt class="text-fg-muted">Publisher</dt>
            <dd class="text-fg">
              {{ b.publisher ?? '—' }}{{ b.publish_year ? ', ' + b.publish_year : '' }}
            </dd>
            <dt class="text-fg-muted">Edition</dt>
            <dd class="text-fg">{{ b.edition ?? '—' }}</dd>
            <dt class="text-fg-muted">Language</dt>
            <dd class="text-fg">{{ b.language ?? '—' }}</dd>
            <dt class="text-fg-muted">On shelf</dt>
            <dd class="text-fg">{{ b.available }} of {{ b.copies }}</dd>
          </dl>
          @if (b.description) {
            <p class="mt-4 text-sm whitespace-pre-line text-fg-muted">{{ b.description }}</p>
          }
          <div class="mt-4" *hasPermission="managePerm">
            <button uiButton variant="ghost" size="sm" class="text-danger!" (click)="remove(b)">
              <ui-icon name="trash" [size]="14" /> Remove from catalog
            </button>
          </div>
        </ui-card>
        <ui-card flush class="lg:col-span-2">
          @if (!b.copy_list.length) {
            <ui-empty-state
              icon="book-open"
              title="No copies yet"
              description="Add the copies on your shelves."
            />
          } @else {
            <div class="overflow-x-auto">
              <table class="w-full text-sm">
                <thead>
                  <tr class="border-b border-border text-left text-xs text-fg-muted">
                    <th class="px-4 py-2.5 font-medium">Accession no.</th>
                    <th class="px-4 py-2.5 font-medium">Branch</th>
                    <th class="px-4 py-2.5 font-medium">Rack</th>
                    <th class="px-4 py-2.5 font-medium">Price</th>
                    <th class="px-4 py-2.5 font-medium">Status</th>
                    <th class="px-4 py-2.5"><span class="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-border">
                  @for (c of b.copy_list; track c.id) {
                    <tr [attr.data-testid]="'copy-' + c.accession_no">
                      <td class="px-4 py-3 font-medium text-fg tabular-nums">
                        {{ c.accession_no }}
                        @if (c.barcode) {
                          <div class="text-xs font-normal text-fg-muted">{{ c.barcode }}</div>
                        }
                      </td>
                      <td class="px-4 py-3 text-fg-muted">{{ c.branch_name }}</td>
                      <td class="px-4 py-3 text-fg-muted">{{ c.rack ?? '—' }}</td>
                      <td class="px-4 py-3 text-fg-muted">
                        {{ c.price_minor === null ? '—' : (c.price_minor | money) }}
                      </td>
                      <td class="px-4 py-3">
                        <ui-badge [tone]="tone(c.status)">{{ label(c.status) }}</ui-badge>
                      </td>
                      <td class="px-4 py-3 text-right">
                        <button
                          uiButton
                          variant="ghost"
                          size="sm"
                          *hasPermission="managePerm"
                          [attr.aria-label]="'Edit copy ' + c.accession_no"
                          (click)="editCopy(c)"
                        >
                          <ui-icon name="pencil" [size]="14" />
                        </button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </ui-card>
      </div>
      <p class="mt-3 text-xs text-fg-muted">
        Added by {{ b.created_by_name }} on {{ b.created_at | date: 'd MMM y' }}
      </p>
    }
  `,
})
export class BookPage {
  readonly id = input.required<string>();
  private readonly api = inject(LibraryApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly managePerm = CATALOG_MANAGE;
  protected readonly deskPerm = DESK;
  protected readonly book = signal<Book | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.id();
      void this.load();
    });
  }

  protected tone(s: CopyStatus) {
    return COPY_STATUS[s].tone;
  }

  protected label(s: CopyStatus) {
    return COPY_STATUS[s].label;
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.book.set(null);
    try {
      this.book.set(await firstValueFrom(this.api.book(this.id())));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async edit(b: Book): Promise<void> {
    const categories = await firstValueFrom(this.api.categories()).catch(() => []);
    this.drawer
      .open<Book, BookFormData>(
        BookDrawer,
        { book: b, categories, save: (input) => firstValueFrom(this.api.updateBook(b.id, input)) },
        '34rem',
      )
      .closed.subscribe((r) => {
        if (!r) return;
        this.book.set(r);
        this.toast.success('Book saved');
      });
  }

  protected addCopies(b: Book): void {
    this.drawer
      .open<Book, CopiesFormData>(CopiesDrawer, {
        title: b.title,
        save: (input) => firstValueFrom(this.api.addCopies(b.id, input)),
      })
      .closed.subscribe((r) => {
        if (!r) return;
        this.toast.success(
          `${r.copies - b.copies} ${r.copies - b.copies === 1 ? 'copy' : 'copies'} added`,
        );
        this.book.set(r);
      });
  }

  protected editCopy(c: Copy): void {
    this.drawer
      .open<Copy, CopyFormData>(CopyDrawer, {
        copy: c,
        save: (input) => firstValueFrom(this.api.updateCopy(c.id, input)),
      })
      .closed.subscribe((r) => {
        if (!r) return;
        this.toast.success(`Copy ${r.accession_no} saved`);
        void this.load();
      });
  }

  protected reserve(b: Book): void {
    this.drawer
      .open<Reservation, ReserveFormData>(ReserveDrawer, {
        title: b.title,
        bookId: b.id,
        save: (input) => firstValueFrom(this.api.reserve(input)),
      })
      .closed.subscribe((r) => {
        if (r)
          this.toast.success(
            'Reserved',
            `${r.borrower_name} is number ${r.queue_position} in line.`,
          );
      });
  }

  protected async remove(b: Book): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `Remove “${b.title}”?`,
      message:
        'The title leaves the catalog and its copies are withdrawn. Past loans stay on record.',
      confirmText: 'Remove',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.deleteBook(b.id));
      this.toast.success('Book removed');
      void this.router.navigate(['/library/books']);
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t remove it', LIB_ERRORS[p.code] ?? p.detail);
    }
  }
}
