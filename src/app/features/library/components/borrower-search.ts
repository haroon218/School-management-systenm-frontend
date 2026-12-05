import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiInput } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiSpinner } from '../../../shared/ui/spinner/spinner';
import { LibraryApi } from '../data-access/library.api';
import type { Borrower } from '../data-access/library.models';

/** Find a student or staff member by name, admission number or employee code. */
@Component({
  selector: 'app-borrower-search',
  imports: [FormsModule, UiBadge, UiIcon, UiInput, UiSpinner],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative">
      <ui-icon
        name="search"
        [size]="16"
        class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-muted"
      />
      <input
        uiInput
        class="pl-9!"
        type="search"
        aria-label="Find a borrower"
        placeholder="Student or staff name, admission no. or employee code"
        [ngModel]="q()"
        (ngModelChange)="search($event)"
      />
    </div>
    @if (loading()) {
      <div class="mt-2 flex items-center gap-2 text-sm text-fg-muted">
        <ui-spinner [size]="14" /> Searching…
      </div>
    } @else if (error(); as err) {
      <p class="mt-2 text-sm text-danger" role="alert">{{ err }}</p>
    } @else if (q().trim().length >= 2 && !results().length) {
      <p class="mt-2 text-sm text-fg-muted">No one matches “{{ q() }}”.</p>
    } @else if (results().length) {
      <ul
        class="mt-2 divide-y divide-border rounded-md border border-border"
        aria-label="Borrowers"
      >
        @for (b of results(); track b.type + b.id) {
          <li>
            <button
              type="button"
              class="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-surface-2"
              (click)="pick(b)"
            >
              <span>
                <span class="font-medium text-fg">{{ b.name }}</span>
                <span class="text-fg-muted">
                  · {{ b.code }}{{ b.detail ? ' · ' + b.detail : '' }}</span
                >
              </span>
              <ui-badge [tone]="b.type === 'student' ? 'info' : 'neutral'">{{
                b.type === 'student' ? 'Student' : 'Staff'
              }}</ui-badge>
            </button>
          </li>
        }
      </ul>
    }
  `,
})
export class BorrowerSearch {
  private readonly api = inject(LibraryApi);
  readonly picked = output<Borrower>();
  protected readonly q = signal('');
  protected readonly results = signal<Borrower[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  private timer?: ReturnType<typeof setTimeout>;
  private run = 0;

  protected search(v: string): void {
    this.q.set(v);
    clearTimeout(this.timer);
    this.error.set(null);
    if (v.trim().length < 2) {
      this.results.set([]);
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.timer = setTimeout(() => void this.fetch(v), 250);
  }

  private async fetch(v: string): Promise<void> {
    const run = ++this.run;
    try {
      const r = await firstValueFrom(this.api.borrowers(v.trim()));
      if (run === this.run) this.results.set(r);
    } catch (e) {
      if (run === this.run) this.error.set(toProblem(e).detail ?? 'Couldn’t search.');
    } finally {
      if (run === this.run) this.loading.set(false);
    }
  }

  protected pick(b: Borrower): void {
    this.picked.emit(b);
    this.q.set('');
    this.results.set([]);
  }
}
