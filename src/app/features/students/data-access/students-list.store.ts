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
import { StudentsApi } from './students.api';
import type { ClassOption, SectionOption, StudentFilters, StudentSummary } from './students.models';

export const PAGE_SIZE = 25;

interface State {
  filters: StudentFilters;
  items: StudentSummary[];
  classes: ClassOption[];
  sections: SectionOption[];
  cursor: string | undefined;
  cursorStack: (string | undefined)[];
  nextCursor: string | undefined;
  hasMore: boolean;
  loading: boolean;
  error: string | null;
}

const EMPTY: StudentFilters = { q: '', class_id: '', section_id: '', status: 'active' };

/** /students: the switcher branch's students in the switcher year, filtered and cursor-paged. */
export const StudentsListStore = signalStore(
  withState<State>({
    filters: EMPTY,
    items: [],
    classes: [],
    sections: [],
    cursor: undefined,
    cursorStack: [],
    nextCursor: undefined,
    hasMore: false,
    loading: false,
    error: null,
  }),
  withComputed((s) => ({
    sectionOptions: computed(() => s.sections().filter((x) => x.class_id === s.filters().class_id)),
    filtered: computed(() => {
      const f = s.filters();
      return !!(f.q || f.class_id || f.section_id || f.status !== 'active');
    }),
    page: computed(() => s.cursorStack().length + 1),
  })),
  withMethods((store, api = inject(StudentsApi), ctx = inject(TenantContext)) => ({
    async load(): Promise<void> {
      patchState(store, { loading: true, error: null });
      try {
        const f = store.filters();
        const res = await firstValueFrom(
          api.list(
            {
              q: f.q.trim(),
              class_id: f.class_id,
              section_id: f.section_id,
              status: f.status,
              branch_id: ctx.branchId() ?? undefined,
              academic_year_id: ctx.academicYearId() ?? undefined,
            },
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
        patchState(store, {
          loading: false,
          error: toProblem(e).detail ?? 'Could not load students',
        });
      }
    },
  })),
  withMethods((store, api = inject(StudentsApi), ctx = inject(TenantContext)) => ({
    async loadLookups(): Promise<void> {
      const branch = ctx.branchId() ?? undefined;
      const year = ctx.academicYearId() ?? undefined;
      try {
        const [classes, sections] = await Promise.all([
          firstValueFrom(api.classes(branch)),
          year ? firstValueFrom(api.sections(year, branch)) : Promise.resolve([]),
        ]);
        patchState(store, {
          classes: [...classes].sort((a, b) => a.sort - b.sort),
          sections: [...sections].sort((a, b) => a.name.localeCompare(b.name)),
        });
      } catch {
        // Filters just stay empty; the list still works.
      }
    },

    setFilters(f: Partial<StudentFilters>): void {
      const next = { ...store.filters(), ...f };
      if (f.class_id !== undefined && f.section_id === undefined) next.section_id = '';
      patchState(store, { filters: next, cursor: undefined, cursorStack: [] });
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
  })),
  withHooks({
    onInit(store, ctx = inject(TenantContext)) {
      effect(() => {
        ctx.branchId();
        ctx.academicYearId();
        untracked(() => {
          patchState(store, {
            filters: { ...store.filters(), class_id: '', section_id: '' },
            cursor: undefined,
            cursorStack: [],
          });
          void store.loadLookups();
          void store.load();
        });
      });
    },
  }),
);
