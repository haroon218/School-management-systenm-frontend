import { inject } from '@angular/core';
import { patchState, signalStore, withHooks, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { FeesApi } from './fees.api';
import type { DiscountType, DiscountTypeInput, FeeHead } from './fees.models';

interface State {
  types: DiscountType[];
  heads: FeeHead[];
  loading: boolean;
  error: string | null;
}

/** /fees/setup/discount-types: the school's discount catalogue (tenant-wide). */
export const DiscountTypesStore = signalStore(
  withState<State>({ types: [], heads: [], loading: false, error: null }),
  withMethods((store, api = inject(FeesApi)) => ({
    async load(): Promise<void> {
      patchState(store, { loading: true, error: null });
      try {
        const [types, heads] = await Promise.all([
          firstValueFrom(api.discountTypes()),
          firstValueFrom(api.heads()),
        ]);
        patchState(store, { types, heads, loading: false });
      } catch (e) {
        patchState(store, {
          loading: false,
          error: toProblem(e).detail ?? 'Could not load discount types',
        });
      }
    },
  })),
  withMethods((store, api = inject(FeesApi)) => ({
    /** Throws the HTTP error for the caller. */
    async save(id: string | null, input: DiscountTypeInput): Promise<DiscountType> {
      const t = await firstValueFrom(api.saveDiscountType(id, input));
      await store.load();
      return t;
    },
    async remove(id: string): Promise<void> {
      await firstValueFrom(api.deleteDiscountType(id));
      patchState(store, { types: store.types().filter((t) => t.id !== id) });
    },
  })),
  withHooks({ onInit: (store) => void store.load() }),
);
