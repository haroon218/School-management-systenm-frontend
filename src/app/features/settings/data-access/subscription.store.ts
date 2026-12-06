import { inject } from '@angular/core';
import { patchState, signalStore, withHooks, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { SettingsApi } from './settings.api';
import type { Subscription } from './subscription.models';

/** /settings/subscription — the school's plan, billing and usage. */
export const SubscriptionStore = signalStore(
  withState<{ data: Subscription | null; error: string | null }>({ data: null, error: null }),
  withMethods((store, api = inject(SettingsApi)) => ({
    async load(): Promise<void> {
      patchState(store, { error: null });
      try {
        patchState(store, { data: await firstValueFrom(api.subscription()) });
      } catch (e) {
        patchState(store, { error: toProblem(e).detail ?? 'Could not load your plan' });
      }
    },
  })),
  withHooks({ onInit: (store) => void store.load() }),
);
