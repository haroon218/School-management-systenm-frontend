import { Router } from '@angular/router';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import {
  DialogService,
  DrawerService,
  ToastService,
  UiButton,
  UiCard,
  UiCardHeader,
  UiEmptyState,
  UiIcon,
  UiPageHeader,
  UiSkeleton,
  formatDate,
  formatMonth,
  toDate,
  todayIso,
} from '../../../shared/ui';
import { EventDrawer, type EventDrawerData } from '../components/event.drawer';
import { CalendarStore } from '../data-access/calendar.store';
import {
  EVENT_TYPES,
  WEEKDAYS,
  type CalendarEvent,
  type EventType,
} from '../data-access/setup.models';

/** Chip colours per entry type (tokens only). */
const TYPE_CLASS: Record<EventType, string> = {
  holiday: 'bg-danger-soft text-danger',
  vacation: 'bg-warning-soft text-warning',
  exam: 'bg-primary-50 text-primary-700 dark:bg-primary-900/40 dark:text-primary-200',
  ptm: 'bg-info-soft text-info',
  event: 'bg-success-soft text-success',
  other: 'bg-surface-3 text-fg-muted',
};
const MONDAY_FIRST = [1, 2, 3, 4, 5, 6, 0];

/** /settings/calendar — month view of holidays and events, weekly offs per branch. */
@Component({
  selector: 'app-calendar-page',
  imports: [UiButton, UiCard, UiCardHeader, UiEmptyState, UiIcon, UiPageHeader, UiSkeleton],
  providers: [CalendarStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Calendar & holidays"
      [description]="
        'Closed days for ' +
        (ctx.branch()?.name ?? 'this branch') +
        ' are skipped by attendance and fee due dates.'
      "
      [breadcrumbs]="[{ label: 'Settings', link: '/settings' }, { label: 'Calendar' }]"
    >
      <button uiButton icon="plus" (click)="open(null, today)">Add entry</button>
    </ui-page-header>

    @if (store.error()) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load the calendar"
          [description]="store.error()!"
        >
          <button uiButton variant="outline" (click)="store.load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <div class="grid items-start gap-4 xl:grid-cols-[1fr_19rem]">
        <ui-card flush>
          <div class="flex items-center gap-2 border-b border-border px-4 py-3">
            <h2 class="flex-1 text-base font-semibold text-fg" aria-live="polite">
              {{ monthTitle() }}
            </h2>
            <button uiButton variant="outline" size="sm" (click)="store.goToday()">Today</button>
            <button
              uiButton
              variant="ghost"
              size="icon"
              icon="chevron-left"
              aria-label="Previous month"
              (click)="store.shiftMonth(-1)"
            ></button>
            <button
              uiButton
              variant="ghost"
              size="icon"
              icon="chevron-right"
              aria-label="Next month"
              (click)="store.shiftMonth(1)"
            ></button>
          </div>
          <div
            class="grid grid-cols-7 border-b border-border bg-surface-2 text-center text-xs font-medium text-fg-muted"
          >
            @for (d of weekdayHeaders; track d) {
              <div class="py-2">{{ d }}</div>
            }
          </div>
          <div class="grid grid-cols-7" [class.opacity-60]="store.loading()">
            @for (day of store.grid(); track day) {
              @let evs = eventsOn(day);
              @let off = isOff(day);
              <div
                class="group relative min-h-16 border-r border-b border-border p-1 text-left last:border-r-0 sm:min-h-24 sm:p-1.5 [&:nth-child(7n)]:border-r-0"
                [class.bg-surface-2]="off || !inMonth(day)"
              >
                <button
                  type="button"
                  class="flex size-6 items-center justify-center rounded-full text-xs tabular-nums hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-ring"
                  [class]="dayClass(day)"
                  [attr.aria-label]="'Add an entry on ' + fmt(day)"
                  (click)="open(null, day)"
                >
                  {{ +day.slice(8) }}
                </button>
                <div class="mt-0.5 flex flex-col gap-0.5">
                  @for (e of evs.slice(0, 2); track e.id) {
                    <button
                      type="button"
                      class="truncate rounded px-1 py-0.5 text-left text-[11px] leading-tight font-medium {{
                        typeClass[e.type]
                      }}"
                      [title]="e.title"
                      (click)="open(e)"
                    >
                      {{ e.title }}
                    </button>
                  }
                  @if (evs.length > 2) {
                    <span class="px-1 text-[11px] text-fg-muted">+{{ evs.length - 2 }} more</span>
                  }
                  @if (off && !evs.length && inMonth(day)) {
                    <span class="hidden px-1 text-[11px] text-fg-subtle sm:block">Weekly off</span>
                  }
                </div>
              </div>
            }
          </div>
        </ui-card>

        <div class="flex flex-col gap-4">
          <ui-card>
            <ui-card-header title="Weekly offs" [subtitle]="ctx.branch()?.name ?? ''" />
            <div class="grid grid-cols-7 gap-1" role="group" aria-label="Weekly days off">
              @for (d of mondayFirst; track d) {
                <button
                  type="button"
                  class="rounded-md border py-2 text-xs font-medium transition"
                  [class]="
                    offDraft().includes(d)
                      ? 'border-primary-600 bg-primary-600 text-white'
                      : 'border-border bg-surface text-fg-muted hover:bg-surface-2'
                  "
                  [attr.aria-pressed]="offDraft().includes(d)"
                  (click)="toggleOff(d)"
                >
                  {{ weekdays[d] }}
                </button>
              }
            </div>
            <p class="mt-2 text-xs text-fg-muted">Highlighted days are off every week.</p>
            @if (offsDirty()) {
              <div class="mt-3 flex justify-end gap-2">
                <button uiButton variant="ghost" size="sm" (click)="offDraftState.set(null)">
                  Reset
                </button>
                <button uiButton size="sm" [loading]="savingOffs()" (click)="saveOffs()">
                  Save
                </button>
              </div>
            }
          </ui-card>

          <ui-card>
            <ui-card-header title="This month" />
            @if (store.loading() && !store.events().length) {
              <ui-skeleton class="h-24" />
            } @else {
              <ul class="flex flex-col gap-3">
                @for (e of monthEvents(); track e.id) {
                  <li>
                    <button
                      type="button"
                      class="flex w-full items-start gap-3 text-left"
                      (click)="open(e)"
                    >
                      <span
                        class="mt-1 size-2.5 shrink-0 rounded-full {{ dotClass(e.type) }}"
                      ></span>
                      <span class="min-w-0">
                        <span class="block truncate text-sm font-medium text-fg">{{
                          e.title
                        }}</span>
                        <span class="block text-xs text-fg-muted">
                          {{ fmt(e.start_date)
                          }}{{ e.end_date !== e.start_date ? ' – ' + fmt(e.end_date) : '' }} ·
                          {{ e.source === 'event' ? 'School event' : typeLabel(e.type)
                          }}{{ e.is_working_day ? '' : ' · closed' }}
                        </span>
                      </span>
                    </button>
                  </li>
                } @empty {
                  <li class="flex items-center gap-2 text-sm text-fg-muted">
                    <ui-icon name="calendar" [size]="15" /> Nothing planned this month.
                  </li>
                }
              </ul>
            }
          </ui-card>
        </div>
      </div>
    }
  `,
})
export class CalendarPage {
  protected readonly store = inject(CalendarStore);
  protected readonly ctx = inject(TenantContext);
  private readonly drawers = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly today = todayIso();
  protected readonly weekdays = WEEKDAYS;
  protected readonly mondayFirst = MONDAY_FIRST;
  protected readonly weekdayHeaders = MONDAY_FIRST.map((d) => WEEKDAYS[d]);
  protected readonly typeClass = TYPE_CLASS;
  protected readonly fmt = formatDate;
  protected readonly monthTitle = computed(() => formatMonth(this.store.month()));

  /** Unsaved weekly-off selection; null = showing the saved one. */
  protected readonly offDraftState = signal<number[] | null>(null);
  protected readonly offDraft = computed(() => this.offDraftState() ?? this.store.weeklyOffs());
  protected readonly offsDirty = computed(
    () =>
      this.offDraftState() !== null &&
      [...this.offDraftState()!].sort().join() !== [...this.store.weeklyOffs()].sort().join(),
  );
  protected readonly savingOffs = signal(false);

  protected readonly monthEvents = computed(() => {
    const m = this.store.month().slice(0, 7);
    return this.store
      .events()
      .filter((e) => e.start_date.slice(0, 7) <= m && e.end_date.slice(0, 7) >= m);
  });

  protected inMonth(day: string): boolean {
    return day.slice(0, 7) === this.store.month().slice(0, 7);
  }

  protected isOff(day: string): boolean {
    return this.store.weeklyOffs().includes(toDate(day).getUTCDay());
  }

  protected eventsOn(day: string): CalendarEvent[] {
    return this.store.events().filter((e) => e.start_date <= day && day <= e.end_date);
  }

  protected dayClass(day: string): string {
    if (day === this.today) return 'bg-primary-600 font-semibold text-white hover:bg-primary-700';
    return this.inMonth(day) ? 'text-fg' : 'text-fg-subtle';
  }

  protected dotClass(t: EventType): string {
    return TYPE_CLASS[t].split(' ')[0];
  }

  protected typeLabel(t: EventType): string {
    return EVENT_TYPES.find((x) => x.value === t)?.label ?? t;
  }

  protected toggleOff(d: number): void {
    const cur = this.offDraft();
    this.offDraftState.set(cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]);
  }

  protected async saveOffs(): Promise<void> {
    this.savingOffs.set(true);
    try {
      await this.store.setWeeklyOffs(this.offDraft());
      this.offDraftState.set(null);
      this.toast.success('Weekly offs saved');
    } catch (e) {
      this.toast.error('Couldn’t save', toProblem(e).detail);
    } finally {
      this.savingOffs.set(false);
    }
  }

  protected open(event: CalendarEvent | null, date?: string): void {
    // School events are planned under Events; the calendar only shows them.
    if (event?.source === 'event') {
      if (event.link) void this.router.navigateByUrl(event.link);
      return;
    }
    const data: EventDrawerData = {
      event,
      date,
      branches: this.ctx.branches(),
      branchId: this.ctx.branchId(),
      save: (id, input) => this.store.saveEvent(id, input),
      remove: async (id) => {
        const ok = await this.dialogs.confirm({
          title: `Delete “${event?.title}”?`,
          message: 'It disappears from every calendar.',
          confirmText: 'Delete',
          tone: 'danger',
        });
        if (!ok) return false;
        try {
          await this.store.deleteEvent(id);
          this.toast.success('Entry deleted');
          return true;
        } catch (e) {
          this.toast.error('Couldn’t delete', toProblem(e).detail);
          return false;
        }
      },
    };
    this.drawers
      .open<boolean, EventDrawerData, EventDrawer>(EventDrawer, data)
      .closed.subscribe(
        (ok) => ok && event === null && this.toast.success('Added to the calendar'),
      );
  }
}
