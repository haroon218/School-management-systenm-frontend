import { inject } from '@angular/core';
import { patchState, signalStore, withHooks, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { FeesApi } from './fees.api';
import type { FeeHead, FeeHeadInput } from './fees.models';

interface State {
  heads: FeeHead[];
  loading: boolean;
  error: string | null;
}

/** /fees/setup/heads: the school's fee heads (tenant-wide). */
export const HeadsStore = signalStore(
  withState<State>({ heads: [], loading: false, error: null }),
  withMethods((store, api = inject(FeesApi)) => ({
    async load(): Promise<void> {
      patchState(store, { loading: true, error: null });
      try {
        patchState(store, { heads: await firstValueFrom(api.heads()), loading: false });
      } catch (e) {
        patchState(store, {
          loading: false,
          error: toProblem(e).detail ?? 'Could not load fee heads',
        });
      }
    },
  })),
  withMethods((store, api = inject(FeesApi)) => ({
    /** Throws the HTTP error for the caller. */
    async save(id: string | null, input: FeeHeadInput): Promise<FeeHead> {
      const h = await firstValueFrom(api.saveHead(id, input));
      await store.load();
      return h;
    },
    async remove(id: string): Promise<void> {
      await firstValueFrom(api.deleteHead(id));
      patchState(store, { heads: store.heads().filter((h) => h.id !== id) });
    },
    async addDefaults(): Promise<number> {
      const before = store.heads().length;
      const heads = await firstValueFrom(api.addDefaultHeads());
      patchState(store, { heads });
      return heads.length - before;
    },
  })),
  withHooks({ onInit: (store) => void store.load() }),
);
