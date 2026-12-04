/** Safe localStorage wrapper (private mode / SSR / blocked storage never throw). Never store tokens here. */
const PREFIX = 'sms.';

export const storage = {
  get(key: string): string | null {
    try {
      return globalThis.localStorage?.getItem(PREFIX + key) ?? null;
    } catch {
      return null;
    }
  },
  set(key: string, value: string | null): void {
    try {
      if (value === null) globalThis.localStorage?.removeItem(PREFIX + key);
      else globalThis.localStorage?.setItem(PREFIX + key, value);
    } catch {
      /* ignore */
    }
  },
};
