# Progress Tracker — Frontend

> **Read this first every session.** Keep it short: update the checkboxes, "Next up" and one line in the Session log.

## Next up

**Phase 1 · F1.9 Users & roles** (backend 1.5 ✅): users list + invite drawer (role, branch scope), resend/cancel invite,
suspend; roles list + permission matrix editor (grouped by module from `GET /permissions`); audit log list with
filters; public `/accept-invite/:token` page (new account sets a password; existing account just accepts), reusing
`AuthService.startSession`. Then F1.4 settings, F1.7 academics, F1.5/F1.6 students, F1.10–F1.13 fees + dashboards
(backend for all of Phase 1 is done: see backend `api/openapi.yaml` 0.15.0).

## Phase 0 — Foundation ✅

- [x] Angular 22 (zoneless, standalone, Vitest), Tailwind v4, CDK, SignalStore, ECharts (lazy), lucide icons
- [x] Design tokens (OKLCH, light/dark, tenant brand hue), `styles.css` theme mapping
- [x] Shared UI (19): button, icon, spinner, card(+header), badge(+statusTone), form-field, input/textarea, select, checkbox, avatar, skeleton, empty-state, page-header, stat-card, data-table(+uiCell, sort), pagination, tabs, dialog(+confirm), toast(+toaster), menu, chart
- [x] Core: AuthService (memory token, refresh cookie, demo mode), TenantContext (branch/year), guards, auth + error interceptors, ThemeService, title strategy
- [x] Layout: shell (collapsible sidebar, mobile drawer), topbar (search, branch/year switchers, theme, notifications, user menu), permission-filtered nav
- [x] Pages: login, admin dashboard (KPIs, charts, recent payments, upcoming), UI kit (`/dev/ui-kit`), coming-soon (auto for roadmap modules), 403/404
- [x] Pipes/directives: `money`, `*hasPermission`
- [x] Tests: 13 passing (button, badge, money, auth service, app). Prod build: initial ≈ 94 kB gzip
- [x] Docs + Claude skills

## Phase 1 — MVP backlog

| #     | Item                                                                                     | Module | Backend dep | Status |
| ----- | ---------------------------------------------------------------------------------------- | ------ | ----------- | ------ |
| F1.1  | Wire real login/refresh/`/me`, forgot/reset password (accept invite → with F1.9)         | M01    | 1.3         | ✅     |
| F1.2  | Signup wizard (`/signup`)                                                                | M00    | 1.2         | ✅     |
| F1.3  | New UI: combobox, date picker, drawer, stepper, file upload, filter bar, switch, tooltip | UI     | —           | ✅     |
| F1.4  | Settings: school profile + brand colour, branches, academic years/terms, preferences     | M02    | 1.6         | ⬜     |
| F1.5  | Students list, 360° view, add-student wizard, guardians                                  | M04    | 1.9         | ⬜     |
| F1.6  | Student import wizard                                                                    | M04    | 1.10        | ⬜     |
| F1.7  | Classes/sections/subjects, curriculum matrix, teacher assignments                        | M03    | 1.7         | ⬜     |
| F1.8  | Staff directory + profile (basic)                                                        | M06    | 1.8         | ⬜     |
| F1.9  | Users & roles (permission matrix), audit log                                             | M01    | 1.5         | ⬜     |
| F1.10 | Fee setup (heads, structures matrix, installments, discount types, fines)                | M07    | 1.11–1.12   | ⬜     |
| F1.11 | Invoice generation wizard + invoices list/detail + challan print                         | M07    | 1.13        | ⬜     |
| F1.12 | Fast cashier screen, payments, ledger, defaulters                                        | M07    | 1.14        | ⬜     |
| F1.13 | Fees dashboard; admin dashboard on the real API                                          | M23    | 1.15        | ⬜     |
| F1.14 | Playwright E2E: login → collect payment                                                  | QA     | —           | ⬜     |
| F1.15 | Mobile: branch/year switcher inside the user menu (hidden on < sm today)                 | UX     | —           | ⬜     |

## Session log (newest first)

- 2026-12-04 — F1.3: combobox (local/remote, ARIA combobox), date picker (typed day-first + calendar grid with keyboard, ISO values), switch, tooltip (CDK overlay), stepper, drawer (`DrawerService`), filter bar (debounced search), file upload (validation + progress list) and `FileUploadService` (pre-signed PUT → complete). All on `/dev/ui-kit`, checked in the browser. 41 tests green.
- 2026-12-04 — F1.1/F1.2: shared auth layout, sign-up wizard (live slug check, region defaults, plan), forgot/reset password, login error mapping, `startSession`. Verified end to end against the real API with Playwright (sign-up → dashboard → reload restore → login). 27 tests green.
- 2026-12-04 — Phase 0 done: Angular 22 scaffold, design system, shell, login, dashboard (demo data), docs, skills. Build + tests green.
