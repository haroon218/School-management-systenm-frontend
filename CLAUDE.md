# CLAUDE.md — School Management SaaS · Frontend (Angular)

Angular 22 (zoneless, standalone, signals) · Tailwind v4 + design tokens · Angular CDK · @ngrx/signals · ECharts · Vitest.
Backend API (Go) lives in `haroon218/School-management-system-backend` (it owns `api/openapi.yaml` and the DB).

## Start every session like this (token-efficient)
1. Read `docs/PROGRESS.md` → **Next up**. Do not read every doc.
2. Load only what the task needs:
   | Need | Read |
   |---|---|
   | Screens and routes to build for a module | `docs/UI_MODULES.md` → only that `## Mxx` |
   | Business rules for a module | `docs/product/MODULES.md` → only that `## Mxx` |
   | Components, tokens, UX patterns | `docs/DESIGN_SYSTEM.md` (+ `src/app/shared/ui/index.ts`) |
   | Folders, state, routing, HTTP | `docs/ARCHITECTURE.md` |
   | Code rules | `docs/STANDARDS.md` |
   | API envelopes, errors, pagination | `docs/API_CONVENTIONS.md` |
3. Skills: `/feature-module` (build a module's screens), `/ui-component` (new shared component), `/session-handoff` (before you finish).
4. Reference implementations to copy from: `features/dashboard/` (store + page), `shared/ui/button/` (component + spec).

## Non-negotiable rules
- Use `shared/ui` components for all UI. Colours **only** via tokens (`bg-surface`, `text-fg-muted`, `bg-primary-600`, `text-danger`). No hex, and no `bg-blue-500`-style palette classes.
- Every async view has loading (skeleton), empty (`ui-empty-state`) and error (retry) states. Every page starts with `ui-page-header`.
- OnPush, `input()/output()/model()`, `inject()`, `@if/@for` with `track`. No decorators for inputs/outputs, no NgModules.
- Features are lazy and never import other features. Stores (SignalStore) are provided at page level; components stay presentational.
- Money is integer `*_minor` → display with the `money` pipe; never float maths. API fields stay snake_case.
- Permissions: `permissionGuard` on routes, `*hasPermission` in templates (UX only; the backend enforces).
- `core/` and `app.ts` import UI from component files, not the barrel (initial-bundle size).
- Before committing: `npm run build && npm test` pass. Update `docs/PROGRESS.md`. New shared components appear on `/dev/ui-kit`.

## Commands
```
npm start            # http://localhost:4200 (dev env: demoMode on, API at :8080)
npm test             # vitest (ng test --watch=false)
npm run build        # production build (budgets enforced)
npm run format       # prettier
npm run e2e          # Playwright E2E in demo mode (web on :4310, mobile app on :4311)
npm run start:mobile # parents' mobile app (projects/mobile, Ionic) on :4300; build:mobile, test:mobile
```
Demo: on `/login` click "Explore demo workspace" (dev builds only). UI kit: `/dev/ui-kit` (navigate inside the app; the demo session is in memory).
