import { effect, inject, untracked } from '@angular/core';
import { patchState, signalStore, withHooks, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { SetupApi } from './setup.api';
import type { NumberSequence, Setting } from './setup.models';

interface State {
  /** null = whole school; a branch id = that branch's overrides. */
  scope: string | null;
  settings: Setting[];
  sequences: NumberSequence[];
  loading: boolean;
  error: string | null;
}

/** /settings/preferences: the settings registry (school or branch scope) and number sequences. */
export const PreferencesStore = signalStore(
  withState<State>({ scope: null, settings: [], sequences: [], loading: false, error: null }),
  withMethods((store, api = inject(SetupApi)) => ({
    async load(): Promise<void> {
      patchState(store, { loading: true, error: null });
      try {
        const [settings, sequences] = await Promise.all([
          firstValueFrom(api.settings(store.scope() ?? undefined)),
          firstValueFrom(api.sequences()),
        ]);
        patchState(store, { settings, sequences, loading: false });
      } catch (e) {
        patchState(store, {
          loading: false,
          error: toProblem(e).detail ?? 'Could not load preferences',
        });
      }
    },
  })),
  withMethods((store, api = inject(SetupApi)) => ({
    setScope(scope: string | null): void {
      patchState(store, { scope });
    },

    /** Saves the changed keys in the current scope, then reloads. Throws the first HTTP error. */
    async save(changes: Record<string, unknown>): Promise<void> {
      const scope = store.scope();
      for (const [key, value] of Object.entries(changes)) {
        await firstValueFrom(api.putSetting(key, value, scope));
      }
      await store.load();
    },

    async reset(key: string): Promise<void> {
      await firstValueFrom(api.resetSetting(key, store.scope()));
      await store.load();
    },

    async updateSequence(
      id: string,
      u: Partial<Pick<NumberSequence, 'prefix' | 'padding' | 'next_value'>>,
    ): Promise<void> {
      const s = await firstValueFrom(api.updateSequence(id, u));
      patchState(store, { sequences: store.sequences().map((x) => (x.id === id ? s : x)) });
    },
  })),
  withHooks({
    onInit(store) {
      effect(() => {
        store.scope();
        untracked(() => void store.load());
      });
    },
  }),
);
