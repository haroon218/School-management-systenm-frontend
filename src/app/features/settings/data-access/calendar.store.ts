import { computed, effect, inject, untracked } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withState,
} from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { addMonths, monthGrid, startOfMonth, todayIso } from '../../../shared/ui';
import { SetupApi } from './setup.api';
import type { CalendarEvent, EventInput } from './setup.models';

interface State {
  month: string;
  events: CalendarEvent[];
  weeklyOffs: number[];
  loading: boolean;
  error: string | null;
}

/** /settings/calendar: the visible month's events + the branch's weekly offs (follows the branch switcher). */
export const CalendarStore = signalStore(
  withState<State>({
    month: startOfMonth(todayIso()),
    events: [],
    weeklyOffs: [],
    loading: false,
    error: null,
  }),
  withComputed((s) => ({
    grid: computed(() => monthGrid(s.month())),
  })),
  withMethods((store, api = inject(SetupApi), ctx = inject(TenantContext)) => ({
    async load(): Promise<void> {
      const branch = ctx.branchId() ?? undefined;
      const grid = store.grid();
      patchState(store, { loading: true, error: null });
      try {
        const [events, offs] = await Promise.all([
          firstValueFrom(api.events(grid[0], grid[grid.length - 1], branch)),
          branch ? firstValueFrom(api.weeklyOffs(branch)) : Promise.resolve([]),
        ]);
        patchState(store, { events, weeklyOffs: offs, loading: false });
      } catch (e) {
        patchState(store, {
          loading: false,
          error: toProblem(e).detail ?? 'Could not load the calendar',
        });
      }
    },
  })),
  withMethods((store, api = inject(SetupApi), ctx = inject(TenantContext)) => ({
    shiftMonth(n: number): void {
      patchState(store, { month: startOfMonth(addMonths(store.month(), n)) });
    },

    goToday(): void {
      patchState(store, { month: startOfMonth(todayIso()) });
    },

    /** These throw the HTTP error for the caller. */
    async saveEvent(id: string | null, input: EventInput): Promise<void> {
      await firstValueFrom(api.saveEvent(id, input));
      await store.load();
    },

    async deleteEvent(id: string): Promise<void> {
      await firstValueFrom(api.deleteEvent(id));
      patchState(store, { events: store.events().filter((e) => e.id !== id) });
    },

    async setWeeklyOffs(weekdays: number[]): Promise<void> {
      const branch = ctx.branchId();
      if (!branch) return;
      const res = await firstValueFrom(api.setWeeklyOffs(branch, weekdays));
      patchState(store, { weeklyOffs: res.weekdays });
    },
  })),
  withHooks({
    onInit(store, ctx = inject(TenantContext)) {
      effect(() => {
        store.month();
        ctx.branchId();
        untracked(() => void store.load());
      });
    },
  }),
);
