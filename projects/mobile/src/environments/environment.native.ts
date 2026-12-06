/** Set by `npm run build:native` (`--define MOBILE_API_URL=…`, `MOBILE_DEMO=…`). */
declare const MOBILE_API_URL: string;
declare const MOBILE_DEMO: boolean;

/** The app inside the Android/iOS shell: it calls the school API on its own host. */
export const environment = {
  production: true,
  apiUrl: MOBILE_API_URL,
  /** On only for store-review builds, so reviewers can look around without an account. */
  demoMode: MOBILE_DEMO,
};
