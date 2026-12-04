# UI Module Plan — routes and screens

> The feature rules are in `docs/product/MODULES.md` (`## Mxx`). This file lists **what to build in the UI**, per module.
> Read only the section you are implementing. Status is tracked in `docs/PROGRESS.md`.
> Legend: 📄 page · 🪟 dialog/drawer · 🧙 wizard · 📊 dashboard widget · 🔐 permission

## Portals
| Portal | Root | Users | Shell |
|---|---|---|---|
| School admin | `/` | owner, principal, admin, accountant, HR … | Sidebar (`ADMIN_NAV`) |
| Teacher | `/teach` | teachers | Simplified sidebar + "Today" home |
| Parent | `/family` | guardians | Mobile-first bottom nav, child switcher |
| Student | `/learn` | students | Mobile-first bottom nav |
| Platform console | `/platform` | platform admins | Separate nav |
| Public | `/signup`, `/apply/:branch`, `/verify/:code`, `/pay/:token` | anonymous | Minimal layout |

---

## M00 Platform & Signup
- 🧙 `/signup` ✅: school name → slug (live availability check) → owner account → country, currency, timezone → plan → done (auto-login).
- 📄 `/settings/subscription`: plan, usage meters (students, SMS, storage), invoices, upgrade.
- Platform console 📄 `/platform/tenants` (list, filters by status/plan), 📄 tenant detail (usage, impersonate 🔐 `platform.impersonate`), 📄 plans.

## M01 Identity & Access
- 📄 `/login` ✅, `/forgot-password` ✅, `/reset-password?token=` ✅ (link from the reset email), `/accept-invite/:token`, MFA step.
- 📄 `/settings/users`: users table (name, roles, branches, status, last login), 🪟 invite user, row menu (suspend, reset password, change roles).
- 📄 `/settings/roles`: role list → role editor with a permission matrix grouped by module (checkbox grid with module-level select-all), clone role.
- 📄 `/settings/audit-log`: filter by user, entity and date, with an expandable before/after diff.
- 📄 `/account`: profile, password, MFA setup (QR), active sessions.

## M02 School Setup
- 📄 `/settings` hub (cards linking to each section).
- 📄 `/settings/school`: profile, logo upload, brand colour picker (live preview with `setBrandHue`).
- 📄 `/settings/branches`: list + 🪟 form.
- 📄 `/settings/academic-years`: years with terms (nested), activate / 🧙 close year (checklist: pending marks, unpaid invoices).
- 📄 `/settings/calendar`: month calendar of holidays and events, 🪟 add event, weekly-offs toggle.
- 📄 `/settings/infrastructure`: tabs for buildings, rooms, departments and designations.
- 📄 `/settings/preferences`: grading defaults, numbering formats (live preview "INV-2026-00042"), attendance mode, late-fee policy.

## M03 Academic Structure
- 📄 `/academics/classes`: classes with sections as chips (capacity bar), 🪟 class form, 🪟 section form (class teacher picker, room).
- 📄 `/academics/subjects`: subject list + 🪟 form.
- 📄 `/academics/curriculum`: class × subject matrix (periods/week, max/pass marks), editable inline.
- 📄 `/academics/assignments`: section × subject grid → teacher picker, conflict hints, teacher-load summary.
- 🧙 Clone structure from last year.

## M04 Students & Guardians
- 📄 `/students`: filter bar (search, class, section, status, category, fee status) + table (photo, name, admission no, class, guardians, status), bulk actions (promote, message, export), saved views.
- 🧙 `/students/new`: student info → guardians (search existing by phone to link siblings, or create) → enrollment (class, section, roll) → fees (structure preview, discounts) → documents → review.
- 📄 `/students/:id` **360° view**. Header: photo, name, class, status, quick actions (collect fee, message guardian, print ID). Tabs: Overview · Guardians · Attendance (calendar heatmap) · Fees (ledger) · Results · Documents · Activities · Health/Discipline · History.
- 🧙 `/students/import`: upload → map columns → validate (row errors) → preview → commit (progress bar).
- 🧙 `/students/promotion`: choose year/class → list with the suggested action (promote/detain/graduate) → section mapping → confirm.
- 📄 `/guardians` list and guardian detail (linked children, payments).

## M05 Admissions
- 📄 `/admissions/enquiries`: **kanban** pipeline (new → contacted → visited → applied → lost) + table toggle, 🪟 follow-up log.
- 📄 `/admissions/applications`: table with status filters, application detail (form answers, documents, test score, decision buttons).
- 📄 `/admissions/form-builder`: configure fields for the public form.
- 📄 Public `/apply/:branch`: mobile-friendly multi-step form + application fee payment.
- 📊 Funnel chart, seats available per class.

## M06 Staff & HR
- 📄 `/staff`: directory table/grid toggle (photo cards), filters (department, designation, type, status).
- 🧙 `/staff/new` and 📄 `/staff/:id` (tabs: Profile, Contract, Salary, Attendance, Leave, Documents, Timetable).
- 📄 `/hr/leave`: requests inbox (approve/reject inline), team leave calendar, balances.
- 📄 `/hr/attendance`: daily staff attendance grid, biometric import.

## M07 Fees & Billing
- 📄 `/fees` (dashboard): KPIs (billed, collected, outstanding, collection %), collection trend, ageing buckets, top defaulters.
- 📄 `/fees/setup`: tabs: Fee heads · Structures (class × head matrix editor per year, copy from last year) · Installment plans · Discount types (rule builder: sibling tiers) · Fine rules.
- 📄 `/fees/discounts`: student discounts list with an approval queue 🔐 `fees.discount.approve`.
- 🧙 `/fees/generate`: period → scope (classes/sections) → **preview** (count, total gross/discount/net, per-class summary) → confirm → background task progress.
- 📄 `/fees/invoices`: filters (period, class, status, overdue), bulk print challans, bulk remind. Invoice detail drawer (lines, discounts, fines, payments, credit note 🪟, void 🔐).
- 📄 `/fees/collect` **fast cashier screen**: search student (name, admission no, scanning the challan barcode) → family dues across siblings → select invoices → amount and mode → receipt print. Keyboard-first.
- 📄 `/fees/payments`: payments log, cheque clearing, reversals 🔐.
- 📄 `/fees/ledger/:studentId` and the family ledger.
- 📄 `/fees/defaulters`: ageing table, bulk reminder (SMS/WhatsApp), block admit card toggle.
- 📄 `/fees/reports`: day book, by cashier, by mode, by head, concessions.

## M08 Attendance
- 📄 `/attendance/mark`: pick section and date (and period) → roster grid, all present by default, tap to cycle status, keyboard shortcuts (P/A/L), sticky submit. Works offline (queue).
- 📄 `/attendance/register`: monthly matrix (students × days) with colour cells and totals, export.
- 📄 `/attendance/leave`: student leave requests (approve/reject).
- 📊 Today's attendance by class, chronic-absentee list.

## M09 Timetable
- 📄 `/timetable/bell-schedules`: periods editor (drag to reorder, time pickers).
- 📄 `/timetable/sections/:id`: **drag-and-drop grid** (days × periods). The palette lists subjects with remaining periods/week. Live conflict badges (teacher/room busy).
- 📄 Views by teacher and by room. Publish with an effective date.
- 📄 `/timetable/substitutions`: today's absent teachers → suggested free substitutes → assign.

## M10 Examinations & Results
- 📄 `/exams`: exam list (status stepper chips). 🧙 create exam (type, term, classes, grading scale) → date sheet builder (calendar).
- 📄 `/exams/:id/marks`: section + subject picker → **spreadsheet-like marks grid** (keyboard navigation, validation against max marks, absent/exempt toggles, autosave, submit/lock).
- 📄 `/exams/:id/results`: compute (task progress) → results table (rank, %, grade) → publish 🔐.
- 📄 Report card designer (in M22) and a print preview per student/section.
- 📄 `/exams/grading-scales`: bands editor.
- 📊 Subject averages, toppers, pass %.

## M11 Homework & Learning
- 📄 Teacher: `/teach/homework` (assign with attachments, see submissions, grade). Student: `/learn/homework` (to-do list, submit).
- 📄 Study materials library per subject. Quiz builder (question bank, preview) and quiz player (timer).

## M12 Communication
- 📄 `/communication/announcements`: list + 🪟 composer (rich text, audience picker by role/class/section, schedule, require acknowledgement) + read stats.
- 📄 `/communication/messages`: inbox with threads (two-pane on desktop).
- 📄 `/communication/templates`: per event and channel, with variable chips and a preview.
- 📄 `/communication/logs`: delivery logs and SMS credit usage.
- Topbar 🔔 notification centre (popover, mark all read).

## M13 Payroll
- 📄 `/payroll/components` and `/payroll/structures` (formula editor with test values).
- 📄 `/payroll/employees`: salary assignments, increments history.
- 🧙 `/payroll/runs/new`: month → attendance/leave pull summary → compute → review table (inline overrides) → approve → mark paid / bank file.
- 📄 Payslip preview and bulk email. 📄 Loans and advances.

## M14 Accounting
- 📄 `/accounts/chart`: tree table of the chart of accounts.
- 📄 `/accounts/journals`: list, manual voucher form (balanced-entry validation).
- 📄 `/accounts/expenses`: list + form with receipt upload, approval queue. Vendors.
- 📄 `/accounts/bank`: reconciliation (statement lines ↔ journal lines, two-column matcher).
- 📄 Reports: trial balance, P&L, balance sheet, cash flow, day book (date range, export).

## M15–M21 Campus modules
- **Activities:** clubs list/detail (members), events calendar + detail (participants, consent tracking), achievements, house points leaderboard.
- **Library:** catalog (cover grid), copy management, issue/return desk (barcode scan, borrower lookup), overdue list.
- **Transport:** vehicles (expiry alerts), routes with a stops map (Leaflet), student assignments, trip boarding log.
- **Hostel:** room/bed map grid, allocations, out-passes.
- **Inventory:** items and stock levels (low-stock badges), purchase orders flow, store POS screen, asset register.
- **Front office:** visitor log (quick entry with photo), gate pass, complaints board.
- **Health & discipline:** infirmary visit log, incident reports, alerts on the student 360° view.

## M22 Documents
- 📄 `/documents/templates`: template list → designer (HTML editor with variable picker + live PDF preview).
- 🧙 Bulk generate (ID cards for a section, certificates). 📄 Issued register. 📄 Public `/verify/:code`.

## M23 Reports & Dashboards
- 📊 Role home pages: Admin ✅ (`/dashboard`), Accountant (`/fees`), Teacher (`/teach`: today's classes, pending attendance/marks), Parent (`/family`: child cards with attendance %, dues, latest result, notices).
- 📄 `/reports`: report catalog by module → report viewer (filters, table, chart, export CSV/XLSX/PDF, save view).

## M24 System
- Shared file upload component (pre-signed upload with progress), import wizard framework (reused by students, staff, marks), background-task progress toasts.
