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
import { StaffApi } from './staff.api';
import type {
  Department,
  Designation,
  Employee,
  EmployeeInput,
  EmployeeSummary,
  StaffFilters,
} from './staff.models';

export const PAGE_SIZE = 25;

interface State {
  filters: StaffFilters;
  items: EmployeeSummary[];
  departments: Department[];
  designations: Designation[];
  cursor: string | undefined;
  cursorStack: (string | undefined)[];
  nextCursor: string | undefined;
  hasMore: boolean;
  loading: boolean;
  error: string | null;
}

const EMPTY: StaffFilters = {
  q: '',
  department_id: '',
  designation_id: '',
  status: 'active',
  is_teaching: '',
};

/** /staff: the switcher branch's employees, filtered and cursor-paged. */
export const StaffListStore = signalStore(
  withState<State>({
    filters: EMPTY,
    items: [],
    departments: [],
    designations: [],
    cursor: undefined,
    cursorStack: [],
    nextCursor: undefined,
    hasMore: false,
    loading: false,
    error: null,
  }),
  withComputed((s) => ({
    filtered: computed(() => {
      const f = s.filters();
      return !!(
        f.q ||
        f.department_id ||
        f.designation_id ||
        f.is_teaching ||
        f.status !== 'active'
      );
    }),
    page: computed(() => s.cursorStack().length + 1),
  })),
  withMethods((store, api = inject(StaffApi), ctx = inject(TenantContext)) => ({
    async load(): Promise<void> {
      patchState(store, { loading: true, error: null });
      try {
        const f = store.filters();
        const res = await firstValueFrom(
          api.list(
            { ...f, q: f.q.trim(), branch_id: ctx.branchId() ?? undefined },
            { limit: PAGE_SIZE, cursor: store.cursor() },
          ),
        );
        patchState(store, {
          items: res.data,
          hasMore: res.meta.has_more,
          nextCursor: res.meta.next_cursor,
          loading: false,
        });
      } catch (e) {
        patchState(store, { loading: false, error: toProblem(e).detail ?? 'Could not load staff' });
      }
    },
  })),
  withMethods((store, api = inject(StaffApi), ctx = inject(TenantContext)) => ({
    async loadLookups(): Promise<void> {
      try {
        const [departments, designations] = await Promise.all([
          firstValueFrom(api.departments()),
          firstValueFrom(api.designations()),
        ]);
        const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name);
        patchState(store, {
          departments: [...departments].sort(byName),
          designations: [...designations].sort(byName),
        });
      } catch {
        // Filters stay empty; the list still works.
      }
    },

    setFilters(f: Partial<StaffFilters>): void {
      patchState(store, {
        filters: { ...store.filters(), ...f },
        cursor: undefined,
        cursorStack: [],
      });
      void store.load();
    },

    reset(): void {
      patchState(store, { filters: EMPTY, cursor: undefined, cursorStack: [] });
      void store.load();
    },

    next(): void {
      if (!store.hasMore()) return;
      patchState(store, {
        cursorStack: [...store.cursorStack(), store.cursor()],
        cursor: store.nextCursor(),
      });
      void store.load();
    },

    prev(): void {
      const stack = store.cursorStack();
      if (!stack.length) return;
      patchState(store, { cursor: stack.at(-1), cursorStack: stack.slice(0, -1) });
      void store.load();
    },

    /** Adds an employee at the switcher branch. Throws the HTTP error for the drawer. */
    async create(input: EmployeeInput): Promise<Employee> {
      const e = await firstValueFrom(
        api.create({ ...input, branch_id: ctx.branchId() ?? undefined }),
      );
      void store.load();
      return e;
    },
  })),
  withHooks({
    onInit(store, ctx = inject(TenantContext)) {
      void store.loadLookups();
      effect(() => {
        ctx.branchId();
        untracked(() => {
          patchState(store, { cursor: undefined, cursorStack: [] });
          void store.load();
        });
      });
    },
  }),
);
