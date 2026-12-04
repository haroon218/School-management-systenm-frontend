# Progress Tracker — Frontend

> **Read this first every session.** Keep it short: update the checkboxes, "Next up" and one line in the Session log.

## Next up

**Phase 1 · F1.12 Cashier, payments, ledger, defaulters** (backend 1.14 ✅): `features/fees` — fast cashier screen
`/fees/collect` (student search → open invoices with balances → amount, method, reference → `POST /payments` with an
`Idempotency-Key`, explicit-then-FIFO allocation, receipt `RCT-` print view, overpayment shown as advance credit),
payments list (`/payments`, reverse with reason), student/family ledger (`/fee-ledger/students/{id}`,
`/fee-ledger/families/{guardian_id}`) and a defaulters list (overdue balances; `GET /invoices?overdue=true`). Add the
payments list to the invoice drawer once `/payments` can filter by invoice. Read `docs/UI_MODULES.md` M07 and backend
`api/openapi.yaml` payment/ledger paths first. Then F1.13 dashboards (the dashboard store still calls
`/dashboards/admin`; backend is `/dashboard/admin`, different shape), F1.14 E2E, F1.15 mobile switcher. Not built yet:
a standalone `/guardians` list page, bulk challan printing.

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
| F1.4  | Settings: school profile + brand colour, branches, academic years/terms, preferences     | M02    | 1.6         | ✅     |
| F1.5  | Students list, 360° view, add-student wizard, guardians                                  | M04    | 1.9         | ✅     |
| F1.6  | Student import wizard                                                                    | M04    | 1.10        | ✅     |
| F1.7  | Classes/sections/subjects, curriculum matrix, teacher assignments                        | M03    | 1.7         | ✅     |
| F1.8  | Staff directory + profile (basic)                                                        | M06    | 1.8         | ✅     |
| F1.9  | Users & roles (permission matrix), audit log                                             | M01    | 1.5         | ✅     |
| F1.10 | Fee setup (heads, structures matrix, installments, discount types, fines)                | M07    | 1.11–1.12   | ✅     |
| F1.11 | Invoice generation wizard + invoices list/detail + challan print                         | M07    | 1.13        | ✅     |
| F1.12 | Fast cashier screen, payments, ledger, defaulters                                        | M07    | 1.14        | ⬜     |
| F1.13 | Fees dashboard; admin dashboard on the real API                                          | M23    | 1.15        | ⬜     |
| F1.14 | Playwright E2E: login → collect payment                                                  | QA     | —           | ⬜     |
| F1.15 | Mobile: branch/year switcher inside the user menu (hidden on < sm today)                 | UX     | —           | ⬜     |

## Session log (newest first)

- 2026-12-04 — F1.11 Invoices: `features/fees` — 4-step generation wizard (monthly/installment period, class + section scope, preview with per-class totals and skipped reasons via `POST /invoice-batches/preview`, run + poll the batch, recent runs), invoices list (status/period/class/section/overdue filters, batch banner, cursor paging), detail drawer (lines with discounts, fines, totals, void with reason, waive fine), printable 3-copy challan (A4 landscape, shell hides on print), "Apply late fees". `/me` years carry start/end dates. Verified in demo and on the real API. 103 tests green.
- 2026-12-04 — F1.10 Fee setup: `features/fees` — fee heads (CRUD, add standard heads), structures page (class × head matrix for the switcher year with dirty cells, sticky save bar, per-year totals, copy from another year, read-only when the year is closed, category variants), structure drawer (per-line amount/frequency/months/due day, rename/activate/delete, installment plans with even-split helper, live amount preview and validation), discount types (manual/sibling tiers/staff child/category/early payment, caps, head scope, approval), `/fees/discounts` (status tabs with counts, grant drawer with student search, approve/reject/revoke with note). Fixed: drawers ignored their width (shell now fills the panel); `money` pipe shows 2 decimals for non-whole amounts. Verified in demo and on the real API. 95 tests green.
- 2026-12-04 — F1.8 Staff: `features/staff` — directory (search name/code/phone/email, department/designation/teaching/status filters, cursor paging, table ↔ cards toggle remembered per browser), add/edit drawer (personal, job with designation → teaching flag, contact, emergency contact, qualifications list; PATCH sends only changed fields, "" clears; code fixed once issued), `/staff/:id` profile (job, personal & contact, qualifications, teaching tab with subjects per section + class-teacher-of from Academics, hidden without academics access; HR records placeholder), status drawer (exit date ≥ joining for leavers). Fixed: `ui-chart` threw NG0911 when the page was left before echarts loaded (spec added); mobile header wrap on student/staff profiles. Backend: PATCH employees `gender: ""` clears. Verified in demo and on the real API. 83 tests green.
- 2026-12-04 — F1.6 Student import: `/students/import` wizard — CSV upload (5 MB, template download), column mapping with the backend's header aliases mirrored client-side (sample values, required-field chips, duplicate/section-needs-class checks, only overrides sent), server dry-run with polling (row errors by CSV line + preview of mapped columns), commit with skip-invalid confirm, progress and result, recent imports list that reopens a job. Demo backend runs a real snapshot/rollback dry run. Verified in demo and on the real API (F1.5 screens too); backend row messages made readable. 78 tests green.
- 2026-12-04 — F1.5 Students: `features/students` — list (search incl. guardian phone, class/section/status filters, cursor paging, avatar rows), admission wizard (`/students/new`: profile → guardians via find-by-phone combobox or new, link flags, one primary → class/section/roll → review; server errors routed back to their step), 360° view (`/students/:id`: header with class/roll + medical banner, overview/guardians/history/siblings tabs, edit drawer, change section / enroll drawer, guardian add/edit/remove, archive). Demo backend mirrors the API's rules and codes. Verified in demo mode (desktop + mobile). 71 tests green.
- 2026-12-04 — F1.7 Academics: `features/academics` with sub-nav — classes & sections (section cards with room/capacity/class teacher, class + section drawers, copy-from-a-year drawer, delete guards), subjects (filter + table, colour tones), curriculum grid (periods, exact marks, optional, elective groups, reorder, validation, sticky save bar, unsaved-change guard on class switch), teacher assignments (section picker, per-subject teacher select, teacher-load card). Year-closed read-only; follows branch/year switchers. Fixed app-wide: `UiMenuItem` never emitted `cdkMenuItemTriggered` (host-directive output not exposed — row menus and Log out did nothing); native `<select [value]>` lost its value when options render later → `[selected]` on options (topbar switchers too). Verified in demo and on the real API. 66 tests green.
- 2026-12-04 — F1.4 part 2: `/settings/calendar` (month grid with multi-day events, event drawer, weekly-off toggles per branch, month list), `/settings/infrastructure` (tabs for buildings, rooms, departments, designations via a generic field-driven lookup drawer mapping problem codes to fields), `/settings/preferences` (attendance, fees + late-fee policy, academics, grading bands with validation, branch-override scope with reset links, sticky save bar, number formats with live preview — next number forward-only). F1.4 done. 59 tests green.
- 2026-12-04 — F1.4 part 1: `features/settings` — `/settings` hub (permission-filtered cards, upcoming sections greyed), school profile (identity, contact, region, logo upload via `FileUploadService` → `logo_file_id`, brand-hue presets + slider with live preview reverted on leave), branches (table + drawer, code clash / plan-limit messages, synced into the branch switcher), academic years per branch (cards with progress + current term, create with next-year suggestion, edit, terms drawer with overlap/bounds checks, activate with close-current confirm, close) synced into the year switcher. Two lazy `/settings` route entries (settings, then iam). Verified in demo mode and on the real API. 55 tests green.
- 2026-12-04 — F1.9: `features/iam` — users list (URL-synced filters, cursor paging, row menu: change roles, resend/cancel invite, suspend/reactivate), invite/manage drawer with role + branch-scope rows, roles page (list + permission matrix by module with tri-state select-all, clone, delete, unsaved-changes guard), audit log (type + date filters, before/after drawer), public `/accept-invite?token=` (new account sets a password, existing just accepts → `startSession`). In-memory demo backend for demo mode. Root `/` and login now land on the first permitted nav page. Verified end to end against the real API (invite → accept → teacher signs in). 51 tests green.
- 2026-12-04 — F1.3: combobox (local/remote, ARIA combobox), date picker (typed day-first + calendar grid with keyboard, ISO values), switch, tooltip (CDK overlay), stepper, drawer (`DrawerService`), filter bar (debounced search), file upload (validation + progress list) and `FileUploadService` (pre-signed PUT → complete). All on `/dev/ui-kit`, checked in the browser. 41 tests green.
- 2026-12-04 — F1.1/F1.2: shared auth layout, sign-up wizard (live slug check, region defaults, plan), forgot/reset password, login error mapping, `startSession`. Verified end to end against the real API with Playwright (sign-up → dashboard → reload restore → login). 27 tests green.
- 2026-12-04 — Phase 0 done: Angular 22 scaffold, design system, shell, login, dashboard (demo data), docs, skills. Build + tests green.
