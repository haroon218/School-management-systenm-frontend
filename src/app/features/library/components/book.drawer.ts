import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { toMinor } from '../../../shared/utils/money';
import { LIB_ERRORS, parseAuthors, type Book, type BookInput } from '../data-access/library.models';
import { problemMessage } from '../../../core/http/problem';

export interface BookFormData {
  book?: Book;
  categories: string[];
  save: (input: BookInput) => Promise<Book>;
}

/** Add a title to the catalog (with its first copies) or edit one. */
@Component({
  selector: 'app-book-drawer',
  imports: [FormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput, UiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell [title]="data.book ? 'Edit book' : 'Add a book'">
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field label="Title" for="bk-title" required>
          <input uiInput id="bk-title" name="title" maxlength="300" [(ngModel)]="title" />
        </ui-form-field>
        <ui-form-field label="Authors" for="bk-authors" hint="One per line, or separated by ;">
          <textarea
            uiInput
            id="bk-authors"
            name="authors"
            rows="2"
            [(ngModel)]="authors"
          ></textarea>
        </ui-form-field>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="ISBN" for="bk-isbn">
            <input uiInput id="bk-isbn" name="isbn" maxlength="20" [(ngModel)]="isbn" />
          </ui-form-field>
          <ui-form-field label="Category" for="bk-cat">
            <input
              uiInput
              id="bk-cat"
              name="category"
              maxlength="100"
              list="bk-cats"
              [(ngModel)]="category"
            />
            <datalist id="bk-cats">
              @for (c of data.categories; track c) {
                <option [value]="c"></option>
              }
            </datalist>
          </ui-form-field>
          <ui-form-field label="Publisher" for="bk-pub">
            <input uiInput id="bk-pub" name="publisher" maxlength="200" [(ngModel)]="publisher" />
          </ui-form-field>
          <ui-form-field label="Year" for="bk-year">
            <input uiInput id="bk-year" name="year" type="number" [(ngModel)]="year" />
          </ui-form-field>
          <ui-form-field label="Language" for="bk-lang">
            <input uiInput id="bk-lang" name="language" maxlength="50" [(ngModel)]="language" />
          </ui-form-field>
          <ui-form-field label="Edition" for="bk-ed">
            <input uiInput id="bk-ed" name="edition" maxlength="50" [(ngModel)]="edition" />
          </ui-form-field>
        </div>
        <ui-form-field label="Description" for="bk-desc">
          <textarea
            uiInput
            id="bk-desc"
            name="desc"
            rows="3"
            maxlength="4000"
            [(ngModel)]="description"
          ></textarea>
        </ui-form-field>
        @if (!data.book) {
          <fieldset class="rounded-md border border-border p-3">
            <legend class="px-1 text-sm font-medium text-fg">First copies</legend>
            <div class="grid grid-cols-2 gap-3">
              <ui-form-field label="Branch" for="bk-branch">
                <select uiSelect id="bk-branch" name="branch" [(ngModel)]="branchId">
                  @for (b of tenant.branches(); track b.id) {
                    <option [value]="b.id">{{ b.name }}</option>
                  }
                </select>
              </ui-form-field>
              <ui-form-field label="Copies" for="bk-count" hint="0 to add later">
                <input
                  uiInput
                  id="bk-count"
                  name="count"
                  type="number"
                  min="0"
                  max="100"
                  [(ngModel)]="count"
                />
              </ui-form-field>
              <ui-form-field label="Rack" for="bk-rack">
                <input uiInput id="bk-rack" name="rack" maxlength="50" [(ngModel)]="rack" />
              </ui-form-field>
              <ui-form-field label="Price per copy" for="bk-price">
                <input uiInput id="bk-price" name="price" inputmode="decimal" [(ngModel)]="price" />
              </ui-form-field>
            </div>
          </fieldset>
        }
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">
          {{ data.book ? 'Save' : 'Add book' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class BookDrawer {
  protected readonly data = inject<BookFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Book>>(DialogRef);
  protected readonly tenant = inject(TenantContext);
  private readonly b = this.data.book;
  protected title = this.b?.title ?? '';
  protected authors = (this.b?.authors ?? []).join('\n');
  protected isbn = this.b?.isbn ?? '';
  protected category = this.b?.category ?? '';
  protected publisher = this.b?.publisher ?? '';
  protected year: number | string | null = this.b?.publish_year ?? null;
  protected language = this.b?.language ?? '';
  protected edition = this.b?.edition ?? '';
  protected description = this.b?.description ?? '';
  protected branchId = this.tenant.branchId() ?? this.tenant.branches()[0]?.id ?? '';
  protected count: number | string = 1;
  protected rack = '';
  protected price = '';
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    this.error.set(null);
    if (!this.title.trim()) return this.error.set('Enter the title.');
    const year = this.year === null || this.year === '' ? null : Number(this.year);
    if (year !== null && (!Number.isInteger(year) || year < 1400 || year > 2200))
      return this.error.set('Enter a publishing year like 2021.');
    const opt = (s: string) => s.trim() || null;
    const input: BookInput = {
      title: this.title.trim(),
      authors: parseAuthors(this.authors),
      isbn: opt(this.isbn),
      category: opt(this.category),
      publisher: opt(this.publisher),
      publish_year: year,
      language: opt(this.language),
      edition: opt(this.edition),
      description: opt(this.description),
    };
    if (!this.b) {
      const count = Number(this.count || 0);
      if (!Number.isInteger(count) || count < 0 || count > 100)
        return this.error.set('Copies must be a whole number from 0 to 100.');
      const price = this.price.trim() ? toMinor(this.price) : null;
      if (this.price.trim() && price === null)
        return this.error.set('Enter the price as an amount, like 450.');
      if (count > 0)
        input.copies = {
          branch_id: this.branchId,
          count,
          rack: opt(this.rack),
          price_minor: price,
        };
    }
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(await this.data.save(input));
    } catch (e) {
      const p = toProblem(e);
      this.error.set(problemMessage(p, { codes: LIB_ERRORS, fallback: 'Couldn’t save.' }));
    } finally {
      this.saving.set(false);
    }
  }
}
