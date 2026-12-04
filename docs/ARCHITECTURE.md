# Frontend Architecture

## 1. Stack (decided — see `docs/DECISIONS.md` before changing)

| Concern | Choice |
|---|---|
| Framework | **Angular 22**: standalone components, **zoneless**, signals, new control flow (`@if/@for/@switch`), `input()/output()/model()` |
| Build | `@angular/build` (esbuild + Vite dev server) |
| Styling | **Tailwind CSS v4** + design tokens (CSS variables, OKLCH) → `docs/DESIGN_SYSTEM.md` |
| Behaviour primitives | **Angular CDK** (Dialog, Menu, Overlay, A11y), wrapped by our own `shared/ui` components |
| State | **`@ngrx/signals` SignalStore** per feature, plus root services with signals for session/context |
| HTTP | `HttpClient` (`withFetch`) + functional interceptors (auth/refresh, global errors) |
| Forms | Typed Reactive Forms (`NonNullableFormBuilder`). Move to Signal Forms once they are stable |
| Charts | ECharts 6, lazy-loaded inside `<ui-chart>` (never in the initial bundle) |
| Icons | `lucide` icon data rendered by `<ui-icon>` (only registered icons are bundled) |
| Tests | Vitest (unit, jsdom) via `ng test`; Playwright for E2E (Phase 1) |
| Code style | Prettier (`.prettierrc`), strict TypeScript 6 |

## 2. Folder structure

```
src/
├── app/
│   ├── app.ts / app.config.ts / app.routes.ts   # root, providers, top-level lazy routes
│   ├── core/                     # singletons, loaded once (no feature logic)
│   │   ├── auth/                 # AuthService, TenantContext, guards, interceptor, models
│   │   ├── http/                 # api.models (envelopes, ApiProblem), error interceptor
│   │   ├── layout/               # Shell, Sidebar, Topbar, title strategy
│   │   ├── nav/                  # nav.config.ts (sidebar per portal)
│   │   └── theme/                # ThemeService (dark mode, tenant brand hue)
│   ├── shared/                   # reusable, stateless, no feature knowledge
│   │   ├── ui/                   # DESIGN SYSTEM: ui-* components (import via 'shared/ui' barrel)
│   │   ├── pipes/ directives/ utils/
│   └── features/<feature>/       # one folder per product module (lazy-loaded)
│       ├── <feature>.routes.ts   # child routes (lazy)
│       ├── data-access/          # <x>.api.ts (HTTP), <x>.store.ts (SignalStore), <x>.models.ts (API types)
│       ├── pages/                # routed smart components (*.page.ts + .html)
│       └── components/           # feature-specific presentational components
├── environments/                 # environment.ts (prod) / environment.development.ts
└── styles.css + styles/tokens.css
```

### Dependency rules
- `features/*` may import `core/*` and `shared/*`. **A feature never imports another feature.** Shared needs move to `shared/` (UI) or `core/` (services).
- `shared/*` never imports `features/*`. It may import `core/` only for context services (TenantContext, ThemeService, AuthService).
- Pages (smart) talk to stores. Components (dumb) take `input()`s and emit `output()`s only, with no HttpClient and no stores.
- `core/` and `app.ts` import UI components from the **component file**, not the barrel, to keep the initial bundle small. Lazy features use the `shared/ui` barrel.

## 3. Routing
- Everything is lazy: `loadComponent` for single pages, `loadChildren: () => import('./features/fees/fees.routes')` for modules.
- Guards (functional, `canMatch`): `authGuard`, `guestGuard`, `permissionGuard` (reads `data.permissions`).
- `withComponentInputBinding()`: route params and data arrive as component `input()`s.
- Roadmap modules without code route to `ComingSoonPage` automatically (built from `ADMIN_NAV`). When a module ships, add its link to `IMPLEMENTED` in `app.routes.ts` and register its real routes.
- Portals (Phase 2): `/` = school admin. The Teacher, Parent and Student portals become separate route trees with their own nav configs and shells, selected by `user_type` after login.

## 4. State pattern (SignalStore)
```ts
export const InvoicesStore = signalStore(
  withState<State>({ items: [], loading: false, error: null, cursor: null, hasMore: false, filters: {} }),
  withComputed(({ items }) => ({ total: computed(() => items().length) })),
  withMethods((store, api = inject(InvoicesApi), ctx = inject(TenantContext)) => ({
    async load() { … patchState(store, { loading: true }); … },
  })),
  withHooks({ onInit(store) { effect(() => { ctx.branchId(); store.load(); }); } }),
);
```
- Provide stores at the **page** level (`providers: [InvoicesStore]`) so state dies with the page. Use `providedIn: 'root'` only for cross-page caches (e.g. classes and subjects lookups).
- Stores react to `TenantContext.branchId()` / `academicYearId()` changes.
- Reference implementation: `features/dashboard/data-access/dashboard.store.ts`.

## 5. HTTP and the API
- Base URL: `environment.apiUrl`. Responses are `{data}` / `{data, meta}`, and errors are RFC 9457 → `ApiProblem` (`toProblem()`).
- `authInterceptor` adds the Bearer token, and on `401 token_expired` refreshes once and retries.
- `errorInterceptor` toasts network, 5xx, 403 and 429 errors. Forms show 422 field errors inline (map `errors[].field` → control).
- `SILENT_ERRORS` context token suppresses toasts for requests that handle their own errors.
- Money arrives as integer `*_minor`. Display it with the `money` pipe. Never do float maths on money.
- API types: hand-written in `data-access/*.models.ts` mirroring the backend OpenAPI. Phase 1: generate from `api/openapi.yaml` (openapi-typescript) once it is complete.

## 6. Auth and security
- Access token in memory only. Refresh token in an HttpOnly cookie (`withCredentials`). `AuthService.restore()` runs in `provideAppInitializer`.
- Permissions come from `/me`. Use `*hasPermission`, `permissionGuard` and `auth.can()`. These are UX only; the backend enforces everything.
- Never use `innerHTML` with server data, except sanitized rich text through Angular's sanitizer. No `bypassSecurityTrust*`.
- Demo mode (`environment.demoMode`, dev only) is a sample session for UI work before the backend endpoints exist.

## 7. Performance budget
| Metric | Budget |
|---|---|
| Initial JS (gzip) | < 120 kB (currently ≈ 94 kB) |
| Route chunk | < 60 kB gzip |
| LCP on dashboard (4G) | < 1.5 s |
| Long lists | > 100 rows → server pagination; > 500 visible rows → CDK virtual scroll |

Techniques: OnPush everywhere (it is the schematic default), zoneless, `@defer (on viewport)` for below-the-fold widgets, lazy charts, `track` in every `@for`, `NgOptimizedImage` for photos.

## 8. Accessibility (WCAG 2.2 AA)
Semantic HTML first. Every interactive element is keyboard reachable with a visible focus ring. Labels for every control (`ui-form-field`). Colour is never the only signal. Toasts use `aria-live`. Dialogs trap focus (CDK). Respect `prefers-reduced-motion`.

## 9. i18n and RTL readiness
Phase 2 adds runtime i18n (Transloco or Angular i18n, decided then). Until then: user-facing strings live in templates (not in TS logic) so extraction is easy. Use logical CSS (`ps-*`, `pe-*`, `ms-*`, `start-*`) for anything direction-sensitive. Dates, numbers and money use `Intl` with the tenant locale.
