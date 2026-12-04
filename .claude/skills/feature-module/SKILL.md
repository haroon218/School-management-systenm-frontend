---
name: feature-module
description: Build the UI for a product module (students, fees, attendance, exams …) — routes, data-access (api, store, models), pages and components following the design system. Use when implementing a frontend backlog item from docs/PROGRESS.md.
---

# Build a feature module

## 0. Scope (read only these)
- `docs/PROGRESS.md` → the item. `docs/UI_MODULES.md` → `## Mxx` (screens). `docs/product/MODULES.md` → `## Mxx` (rules).
- The API shape: the backend `api/openapi.yaml` if available. Otherwise agree on the shape and note it in `*.models.ts`.

## 1. Structure
```
src/app/features/<feature>/
├── <feature>.routes.ts          # export default Routes (lazy children)
├── data-access/
│   ├── <x>.models.ts            # API types (snake_case, *_minor money)
│   ├── <x>.api.ts               # @Injectable({providedIn:'root'}) thin HttpClient wrapper
│   ├── <x>.store.ts             # signalStore(...) — copy the dashboard.store.ts pattern
│   └── <x>.demo.ts              # optional sample data for demo mode (delete when the API is live)
├── pages/<x>-list.page.ts/.html, <x>-detail.page.ts/.html
└── components/<x>-form.ts …     # presentational: inputs/outputs only
```

## 2. Wire routes
- `app.routes.ts`: add `{ path: '<feature>', canMatch: [permissionGuard], data: { permissions: [...] }, loadChildren: () => import('./features/<feature>/<feature>.routes') }`
  **before** `...roadmapRoutes`, and add the link to the `IMPLEMENTED` set so the coming-soon page stops shadowing it.
- Keep the `core/nav/nav.config.ts` entry (label, icon, permissions) in sync.

## 3. Data-access rules
- API: `get<ListResponse<T>>(url, { params: cleanParams(p) })`. Always pass `branch_id` / `academic_year_id` from `TenantContext` when the resource is scoped.
- Store state: `items, loading, error, filters, sort, cursor, cursorStack, hasMore`. Methods: `load()`, `setFilters()`, `next()`, `prev()`, and CRUD that patch state optimistically when safe.
- Reload on `TenantContext` change (an effect in `withHooks.onInit`).
- Errors: `toProblem(e)`. Map 422 `errors[]` to form controls (`control.setErrors({ server: msg })`).

## 4. Pages (UX checklist)
- [ ] `ui-page-header` with breadcrumbs and a primary action (`*hasPermission`)
- [ ] Filter bar. Filters synced to URL query params
- [ ] `ui-card flush` + `ui-data-table` (`uiCell` templates for badges, money, avatars) + `ui-pagination`
- [ ] Loading skeleton, `ui-empty-state` with an action, error state with retry
- [ ] Forms in `DialogService.open()` (short) or a page/wizard (long). `ui-form-field` everywhere; the submit button shows `loading`
- [ ] Destructive actions go through `DialogService.confirm({ tone: 'danger' })`. Success uses `ToastService`
- [ ] Mobile layout checked (390 px). Secondary columns `hidden md:table-cell`
- [ ] Money via the `money` pipe, statuses via `statusTone()`

## 5. Tests and verify
- Store spec with `provideHttpClientTesting()` (load, filters, error). Specs for any pure helpers.
- `npm run build && npm test`. Screenshot the main page (light + dark) with Playwright if possible.
- Run `/session-handoff`.
