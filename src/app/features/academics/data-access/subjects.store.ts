import { computed, inject } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withState,
} from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { AcademicsApi } from './academics.api';
import type { Subject, SubjectInput, SubjectType } from './academics.models';

interface State {
  items: Subject[];
  q: string;
  type: SubjectType | '';
  loading: boolean;
  error: string | null;
}

/** /academics/subjects: the school-wide subject list. */
export const SubjectsStore = signalStore(
  withState<State>({ items: [], q: '', type: '', loading: false, error: null }),
  withComputed((s) => ({
    filtered: computed(() => {
      const q = s.q().trim().toLowerCase();
      return s
        .items()
        .filter((x) => !s.type() || x.type === s.type())
        .filter((x) => !q || x.name.toLowerCase().includes(q) || x.code.toLowerCase().includes(q));
    }),
  })),
  withMethods((store, api = inject(AcademicsApi)) => ({
    async load(): Promise<void> {
      patchState(store, { loading: true, error: null });
      try {
        const items = await firstValueFrom(api.subjects());
        patchState(store, { items, loading: false });
      } catch (e) {
        patchState(store, {
          loading: false,
          error: toProblem(e).detail ?? 'Could not load subjects',
        });
      }
    },
  })),
  withMethods((store, api = inject(AcademicsApi)) => ({
    setQuery(q: string): void {
      patchState(store, { q });
    },
    setType(type: SubjectType | ''): void {
      patchState(store, { type });
    },
    async save(id: string | null, input: Partial<SubjectInput>): Promise<void> {
      const saved = await firstValueFrom(api.saveSubject(id, input));
      const items = id
        ? store.items().map((s) => (s.id === id ? saved : s))
        : [...store.items(), saved];
      patchState(store, { items: items.sort((a, b) => a.name.localeCompare(b.name)) });
    },
    async remove(id: string): Promise<void> {
      await firstValueFrom(api.deleteSubject(id));
      patchState(store, { items: store.items().filter((s) => s.id !== id) });
    },
  })),
  withHooks({
    onInit(store) {
      void store.load();
    },
  }),
);
