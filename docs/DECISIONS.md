# Decision Log — Frontend

Newest at the bottom. **ID · date · decision** — context → consequence.

- **F001 · 2026-12-04 · Angular 22, zoneless, standalone, signals-first.** This is the latest stable and the fastest change detection, with less RxJS boilerplate.
- **F002 · 2026-12-04 · Own design system (`shared/ui`) on Tailwind v4 + Angular CDK instead of a component library (Material/PrimeNG).** We get full visual control for a premium, brandable UI and a smaller bundle. CDK gives a11y behaviour. Cost: we build components ourselves, tracked in DESIGN_SYSTEM.md.
- **F003 · 2026-12-04 · OKLCH tokens with a single `--brand-h` hue.** Per-tenant branding with consistent contrast across hues, and automatic dark mode through semantic tokens.
- **F004 · 2026-12-04 · `@ngrx/signals` SignalStore per feature.** Structured, testable state without Redux boilerplate. Stores are provided at page level.
- **F005 · 2026-12-04 · Access token in memory, refresh in an HttpOnly cookie.** Limits the damage of XSS. The session restores via `/auth/refresh` on startup.
- **F006 · 2026-12-04 · ECharts lazy-loaded behind `<ui-chart>`.** Rich charts with zero initial-bundle cost.
- **F007 · 2026-12-04 · `lucide` (framework-free) + our own `<ui-icon>`.** `lucide-angular` did not support Angular 22. The registry keeps the bundle to the icons we actually use.
- **F008 · 2026-12-04 · Demo mode (dev only) with sample data.** UI work can proceed before backend endpoints exist. Remove the demo data per feature once its API ships.
- **F009 · 2026-12-04 · Working product name "Campus OS".** It is a placeholder brand used on the login page and in titles. Change it in `index.html`, `login.page.html` and `title-strategy.ts`.
- **F010 · 2026-12-04 · Signed-out pages share `features/auth/auth-layout.ts` and show errors inline.** Their requests carry `SILENT_ERRORS` so the global toast interceptor stays quiet; error codes map to copy in one place (`loginErrorMessage`, sign-up `handleError`).
- **F011 · 2026-12-04 · Sign-up auto-login goes through `AuthService.startSession(tokens)`.** Any endpoint that issues tokens (sign-up now, accept-invite next) reuses it; the refresh cookie is set by the API.
- **F012 · 2026-12-04 · Reset link is `/reset-password?token=…` (query, not path) and the route has no guest guard,** so the emailed link works even in a signed-in browser. Matches the backend mailer.

- **F013 · 2026-12-06 · Parents' app native shells with Capacitor, config at the repo root.** The Capacitor CLI only runs at an npm package root, so `capacitor.config.ts` lives at the root and points `android.path`/`ios.path` at `projects/mobile/{android,ios}`. The API host is fixed per build (`MOBILE_API_URL` through `--define`, https only) rather than chosen in the app, so a store build can only talk to its own API. The native projects are committed (generated web assets and `capacitor.config.json` are ignored); icons and splash are rendered from code by `scripts/native-assets.mjs` so a rebrand is one script run.
