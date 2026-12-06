import { Injectable } from '@angular/core';
import { Preferences } from '@capacitor/preferences';

/** Small key/value store: native secure-ish preferences on devices, localStorage on the web. */
@Injectable({ providedIn: 'root' })
export class Storage {
  async get(key: string): Promise<string | null> {
    try {
      return (await Preferences.get({ key })).value;
    } catch {
      return null;
    }
  }

  async set(key: string, value: string | null): Promise<void> {
    try {
      if (value === null) await Preferences.remove({ key });
      else await Preferences.set({ key, value });
    } catch {
      /* storage unavailable (private mode): the session just won't survive a restart */
    }
  }
}
