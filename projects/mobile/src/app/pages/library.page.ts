import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import {
  IonBackButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { ChildSwitcher } from '../components/child-switcher';
import { EmptyState, ErrorState, LoadingState } from '../components/states';
import { Children } from '../core/children';
import { MoneyPipe } from '../core/money';
import { problemText } from '../core/problem';
import { FamilyApi } from '../data/family.api';
import type { BookIssue, MyLibrary } from '../data/family.models';
import { todayISO } from '../data/labels';

/** How a loan's due date reads to a parent, and its tone. */
export function loanState(i: BookIssue, today: string): { label: string; tone: string } {
  if (i.overdue || i.due_on < today) {
    const n = i.days_overdue || daysBetween(i.due_on, today);
    return { label: `${n} ${n === 1 ? 'day' : 'days'} late`, tone: 'tone-danger' };
  }
  const left = daysBetween(today, i.due_on);
  if (left === 0) return { label: 'Due today', tone: 'tone-warning' };
  if (left <= 2)
    return { label: `Due in ${left} ${left === 1 ? 'day' : 'days'}`, tone: 'tone-warning' };
  return { label: `Due in ${left} days`, tone: 'tone-primary' };
}

function daysBetween(from: string, to: string): number {
  const [a, b] = [from, to].map((s) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  });
  return Math.round((b - a) / 86_400_000);
}

const FINE: Record<BookIssue['fine_status'], string> = {
  none: '',
  invoiced: 'added to the fee invoice',
  due: 'to pay at the library',
  collected: 'paid',
  waived: 'waived',
};

/** A child's library: books on loan, reservations and what's been returned. */
@Component({
  selector: 'm-library-page',
  imports: [
    ChildSwitcher,
    DatePipe,
    EmptyState,
    ErrorState,
    IonBackButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonTitle,
    IonToolbar,
    LoadingState,
    MoneyPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button defaultHref="/tabs/home" text="" />
        </ion-buttons>
        <ion-title>Library</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <m-child-switcher />
      @if (error(); as err) {
        <m-error title="Couldn't load the library" [message]="err" (retry)="load()" />
      } @else if (data(); as l) {
        @if (!l.issues.length && !l.history.length && !l.reservations.length) {
          <m-empty
            icon="library-outline"
            title="No library books yet"
            message="Books your child borrows from the school library show up here."
          />
        } @else {
          <div class="stats m-rise">
            <div class="m-card">
              <strong>{{ l.issues.length }}</strong><span>On loan</span>
            </div>
            <div class="m-card" [class.hot]="late() > 0">
              <strong data-testid="lib-late">{{ late() }}</strong><span>Late</span>
            </div>
            <div class="m-card">
              <strong>{{ ready() }}</strong><span>To collect</span>
            </div>
          </div>

          @if (l.issues.length) {
            <div class="m-section"><h3>On loan</h3></div>
            <div class="m-stack">
              @for (i of l.issues; track i.id; let n = $index) {
                @let st = state(i);
                <div
                  class="m-card m-row m-rise"
                  [style.--i]="n + 1"
                  [attr.data-testid]="'loan-' + i.title"
                >
                  <span class="cover" [class]="st.tone"
                    ><ion-icon name="book-outline" aria-hidden="true"
                  /></span>
                  <span class="m-main">
                    <strong>{{ i.title }}</strong>
                    <span class="m-sub">Return by {{ i.due_on | date: 'EEE d MMM' }}</span>
                    <span class="m-meta">
                      Borrowed {{ i.issued_at | date: 'd MMM'
                      }}{{ i.renewals ? ' · renewed ' + i.renewals + '×' : '' }}
                    </span>
                  </span>
                  <span class="m-pill" [class]="st.tone">{{ st.label }}</span>
                </div>
              }
            </div>
          }

          @if (l.reservations.length) {
            <div class="m-section"><h3>Reserved</h3></div>
            <div class="m-stack">
              @for (r of l.reservations; track r.id) {
                <div class="m-card m-row" [attr.data-testid]="'hold-' + r.title">
                  <span
                    class="m-chip"
                    [class]="r.status === 'ready' ? 'tone-success' : 'tone-medium'"
                  >
                    <ion-icon name="bookmark-outline" aria-hidden="true" />
                  </span>
                  <span class="m-main">
                    <strong>{{ r.title }}</strong>
                    @if (r.status === 'ready') {
                      <span class="m-sub"
                        >Ready to collect until {{ r.ready_until | date: 'EEE d MMM' }}</span
                      >
                    } @else {
                      <span class="m-sub">Number {{ r.queue_position }} in the queue</span>
                    }
                  </span>
                  @if (r.status === 'ready') {
                    <span class="m-pill tone-success">Ready</span>
                  }
                </div>
              }
            </div>
          }

          @if (l.history.length) {
            <div class="m-section"><h3>Returned</h3></div>
            <div class="m-card m-lines">
              @for (h of l.history; track h.id) {
                <div class="m-line">
                  <span>
                    {{ h.title }}
                    <small>
                      Returned {{ h.returned_at | date: 'd MMM y' }}
                      @if (h.fine_minor + h.charge_minor > 0) {
                        · {{ h.fine_minor + h.charge_minor | money }} fine {{ fine[h.fine_status] }}
                      }
                    </small>
                  </span>
                  <ion-icon class="done" name="checkmark-circle" aria-hidden="true" />
                </div>
              }
            </div>
          }
          <div class="m-pad"></div>
        }
      } @else {
        <m-loading />
      }
    </ion-content>
  `,
  styles: `
    .stats {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
      margin: 4px 16px 0;
    }
    .stats .m-card {
      padding: 14px 8px;
      text-align: center;
      display: flex;
      flex-direction: column;
    }
    .stats strong {
      font-size: 24px;
      font-weight: 800;
    }
    .stats span {
      font-size: 12px;
      color: var(--fg-muted);
    }
    .stats .hot strong {
      color: var(--danger);
    }
    .cover {
      flex: none;
      display: grid;
      place-items: center;
      width: 40px;
      height: 52px;
      border-radius: 6px 12px 12px 6px;
      font-size: 20px;
      background: var(--chip-bg);
      color: var(--chip-fg);
      box-shadow: inset 4px 0 0 color-mix(in oklch, var(--chip-fg) 35%, transparent);
    }
    .done {
      color: var(--success);
      font-size: 20px;
    }
  `,
})
export class LibraryPage {
  private readonly children = inject(Children);
  private readonly api = inject(FamilyApi);
  protected readonly data = signal<MyLibrary | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly fine = FINE;
  private readonly today = todayISO();
  protected readonly late = computed(
    () => (this.data()?.issues ?? []).filter((i) => i.overdue || i.due_on < this.today).length,
  );
  protected readonly ready = computed(
    () => (this.data()?.reservations ?? []).filter((r) => r.status === 'ready').length,
  );

  constructor() {
    void this.children.load();
    effect(() => {
      if (this.children.current()) void this.load();
    });
  }

  protected state(i: BookIssue) {
    return loanState(i, this.today);
  }

  async load(): Promise<void> {
    const child = this.children.current();
    if (!child) return;
    this.error.set(null);
    this.data.set(null);
    try {
      const l = await firstValueFrom(this.api.library(child.student_id));
      if (this.children.current()?.student_id === child.student_id) this.data.set(l);
    } catch (e) {
      this.error.set(problemText(e));
    }
  }
}
