import { inject } from '@angular/core';
import { patchState, signalStore, withHooks, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { SettingsApi } from './settings.api';
import type { ProfileUpdate, SchoolProfile } from './settings.models';

interface State {
  profile: SchoolProfile | null;
  loading: boolean;
  error: string | null;
}

/** /settings/school. Saving also refreshes the tenant shown in the shell (name, brand colour, locale). */
export const ProfileStore = signalStore(
  withState<State>({ profile: null, loading: false, error: null }),
  withMethods((store, api = inject(SettingsApi), ctx = inject(TenantContext)) => ({
    async load(): Promise<void> {
      patchState(store, { loading: true, error: null });
      try {
        patchState(store, { profile: await firstValueFrom(api.profile()), loading: false });
      } catch (e) {
        patchState(store, {
          loading: false,
          error: toProblem(e).detail ?? 'Could not load the school profile',
        });
      }
    },

    /** Throws the HTTP error for the form to show. */
    async save(u: ProfileUpdate): Promise<SchoolProfile> {
      const p = await firstValueFrom(api.updateProfile(u));
      patchState(store, { profile: p });
      ctx.tenant.update((t) =>
        t
          ? { ...t, name: p.name, brand_hue: p.brand_hue, locale: p.locale, timezone: p.timezone }
          : t,
      );
      return p;
    },
  })),
  withHooks({
    onInit(store) {
      void store.load();
    },
  }),
);
