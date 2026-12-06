import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { LibraryApi } from '../data-access/library.api';
import {
  FINE_STATUS,
  RES_STATUS,
  owed,
  type Child,
  type MyLibrary,
} from '../data-access/library.models';

/** `/library/my` — a family's view of their child's library books, reservations and fines. */
@Component({
  selector: 'app-my-library-page',
  imports: [
    DatePipe,
    FormsModule,
    MoneyPipe,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Library"
      description="Books your child has borrowed, what they are waiting for, and any fines."
    >
      @if ((children()?.length ?? 0) > 1) {
        <label class="sr-only" for="ml-child">Child</label>
        <select
          uiSelect
          id="ml-child"
          class="w-48"
          [ngModel]="childId()"
          (ngModelChange)="childId.set($event)"
        >
          @for (c of children(); track c.student_id) {
            <option [value]="c.student_id">{{ c.full_name }}</option>
          }
        </select>
      }
    </ui-page-header>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the library" [description]="err">
          <button uiButton variant="outline" (click)="reload()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (children() !== null && !children()!.length) {
      <ui-card>
        <ui-empty-state
          icon="users"
          title="No children linked"
          description="Ask the school office to link your account to your child."
        />
      </ui-card>
    } @else if (data(); as l) {
      <div class="grid gap-4 lg:grid-cols-2">
        <ui-card flush>
          <h2 class="border-b border-border px-4 py-3 font-semibold text-fg">Borrowed now</h2>
          @if (!l.issues.length) {
            <p class="px-4 py-3 text-sm text-fg-muted">No library books at home.</p>
          } @else {
            <ul class="divide-y divide-border">
              @for (i of l.issues; track i.id) {
                <li class="px-4 py-3 text-sm" [attr.data-testid]="'my-loan-' + i.accession_no">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="font-medium text-fg">{{ i.title }}</span>
                    @if (i.overdue) {
                      <ui-badge tone="danger"
                        >{{ i.days_overdue }} day{{
                          i.days_overdue === 1 ? '' : 's'
                        }}
                        overdue</ui-badge
                      >
                    }
                  </div>
                  <div class="text-xs text-fg-muted">
                    Borrowed {{ i.issued_at | date: 'd MMM' }} · due back
                    {{ i.due_on | date: 'd MMM y' }}
                  </div>
                </li>
              }
            </ul>
          }
        </ui-card>

        <ui-card flush>
          <h2 class="border-b border-border px-4 py-3 font-semibold text-fg">Reserved</h2>
          @if (!l.reservations.length) {
            <p class="px-4 py-3 text-sm text-fg-muted">Nothing reserved.</p>
          } @else {
            <ul class="divide-y divide-border">
              @for (r of l.reservations; track r.id) {
                <li class="px-4 py-3 text-sm" [attr.data-testid]="'my-reservation'">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="font-medium text-fg">{{ r.title }}</span>
                    <ui-badge [tone]="res[r.status].tone">{{ res[r.status].label }}</ui-badge>
                  </div>
                  <div class="text-xs text-fg-muted">
                    @if (r.status === 'ready') {
                      Ready to collect{{
                        r.ready_until ? ' until ' + (r.ready_until | date: 'd MMM') : ''
                      }}
                    } @else {
                      Number {{ r.queue_position }} in the queue
                    }
                  </div>
                </li>
              }
            </ul>
          }
        </ui-card>
      </div>

      <ui-card flush class="mt-4 block">
        <h2 class="border-b border-border px-4 py-3 font-semibold text-fg">Returned</h2>
        @if (!l.history.length) {
          <p class="px-4 py-3 text-sm text-fg-muted">No books returned yet.</p>
        } @else {
          <ul class="divide-y divide-border">
            @for (i of l.history; track i.id) {
              <li
                class="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm"
                [attr.data-testid]="'my-returned-' + i.accession_no"
              >
                <span class="flex-1 font-medium text-fg">{{ i.title }}</span>
                <span class="text-fg-muted">Returned {{ i.returned_at | date: 'd MMM y' }}</span>
                @if (owed(i) > 0) {
                  <span class="tabular-nums">{{ owed(i) | money }}</span>
                  <ui-badge [tone]="fines[i.fine_status].tone">{{
                    fines[i.fine_status].label
                  }}</ui-badge>
                }
              </li>
            }
          </ul>
        }
      </ui-card>
    } @else {
      <div class="grid gap-4 lg:grid-cols-2">
        <ui-skeleton class="h-32" />
        <ui-skeleton class="h-32" />
      </div>
    }
  `,
})
export class MyLibraryPage {
  private readonly api = inject(LibraryApi);
  protected readonly children = signal<Child[] | null>(null);
  protected readonly childId = signal<string | null>(null);
  protected readonly data = signal<MyLibrary | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly res = RES_STATUS;
  protected readonly fines = FINE_STATUS;
  protected readonly owed = owed;

  constructor() {
    void this.reload();
    effect(() => {
      const id = this.childId();
      if (id) untracked(() => void this.load(id));
    });
  }

  async reload(): Promise<void> {
    this.error.set(null);
    const id = this.childId();
    if (id) return this.load(id);
    try {
      const kids = await firstValueFrom(this.api.myChildren());
      this.children.set(kids);
      if (kids.length) this.childId.set(kids[0].student_id);
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  private async load(id: string): Promise<void> {
    this.error.set(null);
    this.data.set(null);
    try {
      const l = await firstValueFrom(this.api.myLibrary(id));
      if (this.childId() === id) this.data.set(l);
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }
}
