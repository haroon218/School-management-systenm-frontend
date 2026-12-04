# Design System

Goal: a calm, fast, information-dense UI that looks premium in light and dark, and that each school can brand with one colour.
Live reference: run the app and open **`/dev/ui-kit`** (non-production builds).

## 1. Principles

1. **Clarity over decoration.** Neutral surfaces, one accent colour, and colour used for meaning (status) only.
2. **Density with breathing room.** 14 px base text, a 4 px spacing grid, generous card padding (20 px).
3. **Every state is designed:** loading (skeletons), empty (explain + action), error (retry), success (toast).
4. **Fast feedback:** buttons show `loading`, optimistic UI where it is safe, transitions of 150–220 ms with `ease-out-soft`.
5. **Accessible by default:** AA contrast, visible focus, keyboard-first menus and dialogs.

## 2. Tokens (`src/styles/tokens.css` → Tailwind utilities in `styles.css`)

| Group    | Utilities                                                                                                            | Notes                                                                                        |
| -------- | -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Brand    | `primary-50 … primary-900`                                                                                           | Generated from `--brand-h` (OKLCH hue). Default 262 is royal blue. Tenants set their own hue |
| Surfaces | `bg-bg` (app background), `bg-surface` (cards), `bg-surface-2` (hover, table head), `bg-surface-3` (skeleton, chips) | Auto light/dark                                                                              |
| Text     | `text-fg`, `text-fg-muted` (secondary), `text-fg-subtle` (hints, placeholders)                                       | —                                                                                            |
| Lines    | `border-border`, `border-border-strong` (inputs)                                                                     | —                                                                                            |
| Status   | `success / warning / danger / info` and `*-soft` backgrounds                                                         | Use via `statusTone()`                                                                       |
| Radius   | `rounded-md` (controls), `rounded-lg` (menus), `rounded-xl` (cards)                                                  | —                                                                                            |
| Shadow   | `shadow-xs` (cards, buttons), `shadow-md` (hover), `shadow-lg` (overlays)                                            | Tinted, soft                                                                                 |
| Motion   | `duration-150/200`, `ease-out-soft`                                                                                  | Reduced motion respected                                                                     |
| Font     | Inter 400/500/600/700, `tabular-nums` for numbers                                                                    | —                                                                                            |

**Typography scale:** page title `text-xl sm:text-2xl font-semibold tracking-tight` · card title `text-sm font-semibold` ·
body `text-sm` · meta `text-xs text-fg-muted` · KPI `text-2xl font-semibold tabular-nums` · section label `text-[11px] uppercase tracking-wider text-fg-subtle`.

**Layout:** shell = sidebar 256 px (72 px collapsed) + sticky topbar 64 px. Content max-width is 1440 px, with padding `px-4 sm:px-6 lg:px-8`.
Grids use `gap-4` between cards and `gap-6` between sections. Dashboards: 4 KPI cards → 2/3 + 1/3 chart row → table + list row.

## 3. Component catalog (`src/app/shared/ui`)

| Component        | Selector                                                                     | Use for                                                                                                                                                                               |
| ---------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Button           | `button[uiButton]`, `a[uiButton]`                                            | `variant`: primary, secondary, outline, ghost, danger, link · `size`: sm, md, lg, icon · `icon`, `iconRight`, `loading`, `disabled`, `block`                                          |
| Icon             | `ui-icon`                                                                    | `name` from `icons.ts` (add new Lucide icons there)                                                                                                                                   |
| Card             | `ui-card` (+ `flush`), `ui-card-header`                                      | All content blocks                                                                                                                                                                    |
| Stat card        | `ui-stat-card`                                                               | KPIs: `value`, `delta`, `invertDelta`, `tone`, `loading`                                                                                                                              |
| Badge            | `ui-badge`                                                                   | Status pills. `tone` from `statusTone(status)`                                                                                                                                        |
| Form field       | `ui-form-field`                                                              | Label, hint, error wrapper                                                                                                                                                            |
| Input / Textarea | `input[uiInput]`, `textarea[uiInput]`                                        | Text controls. Set `aria-invalid` on error                                                                                                                                            |
| Select           | `select[uiSelect]`                                                           | Native select (≤ ~30 options); use the combobox for longer or searched lists                                                                                                          |
| Checkbox         | `input[type=checkbox][uiCheckbox]`                                           | —                                                                                                                                                                                     |
| Data table       | `ui-data-table` + `ng-template[uiCell]`                                      | Lists: sort, skeleton, empty slot (`[empty]`), row click                                                                                                                              |
| Pagination       | `ui-pagination`                                                              | Cursor prev/next under tables                                                                                                                                                         |
| Tabs             | `ui-tabs`                                                                    | Sub-views within a page                                                                                                                                                               |
| Dialog           | `DialogService.open(Comp)`, `ui-dialog-shell`, `DialogService.confirm()`     | Forms in modals, confirmations                                                                                                                                                        |
| Menu             | `ui-menu`, `button[uiMenuItem]`, `ui-menu-separator` + `[cdkMenuTriggerFor]` | Row actions, user menu                                                                                                                                                                |
| Toast            | `ToastService.success/error/info/warning`                                    | Feedback after actions                                                                                                                                                                |
| Empty state      | `ui-empty-state`                                                             | Empty lists, errors, coming-soon                                                                                                                                                      |
| Skeleton         | `ui-skeleton`                                                                | Loading placeholders sized with utilities                                                                                                                                             |
| Spinner          | `ui-spinner`                                                                 | Inline loading only (buttons, small areas)                                                                                                                                            |
| Avatar           | `ui-avatar`                                                                  | People. Initials fallback with a stable colour                                                                                                                                        |
| Page header      | `ui-page-header`                                                             | Title, breadcrumbs, actions of every page                                                                                                                                             |
| Chart            | `ui-chart`                                                                   | ECharts (bar, line, pie registered), themed from tokens, lazy-loaded                                                                                                                  |
| Combobox         | `ui-combobox` (CVA)                                                          | Searchable single select: `options` (`{value,label,hint,disabled}`), local filter or `remote` + `(search)` + `loading`, `clearable`, `(picked)`                                       |
| Date picker      | `ui-date-picker` (CVA)                                                       | `'YYYY-MM-DD'` values; type (day-first) or pick; `min`, `max`, `required`. Helpers in `date-utils.ts`                                                                                 |
| Switch           | `ui-switch` (CVA or `[(checked)]`)                                           | Booleans that apply at once / settings; `description`                                                                                                                                 |
| Tooltip          | `[uiTooltip]`                                                                | Hints for icon buttons; `tooltipPosition`; also sets `aria-describedby`                                                                                                               |
| Stepper          | `ui-stepper`                                                                 | Wizards: `steps`, `[(active)]`, `navigable` (back only); the page renders each step                                                                                                   |
| Drawer           | `DrawerService.open(Comp, data, width)`, `ui-drawer-shell`                   | Side-sheet create/edit forms and previews over a list                                                                                                                                 |
| Filter bar       | `ui-filter-bar`                                                              | List toolbar: debounced `[(search)]`, projected filters, `activeCount` + `(clear)`, `[filter-actions]` slot                                                                           |
| File upload      | `ui-file-upload`                                                             | Drop zone + list: `accept`, `maxBytes`, `multiple`, `items` (progress), `(selected)`, `(rejected)`, `(remove)`. Upload with `core/files/FileUploadService` (pre-signed, backend D031) |

**Planned (add when the first feature needs them):** multi-select combobox, date-range picker, popover, radio group,
segmented control, timeline,
calendar/month view (timetable, events), command palette (⌘K), filter bar, bulk-action bar, kanban (admissions pipeline).

**Gotcha:** a `uiButton` sets its own `display` (`inline-flex`). To hide one responsively, use an important utility on it, e.g. `class="max-lg:hidden!"`, or wrap it in an element.

## 4. Patterns

- **List page:** page header (title + primary action) → filter bar (search, selects, "More filters" drawer) → card(flush) with table → pagination. Row menu for actions. Bulk-select bar appears on selection.
- **Detail page (360°):** header with avatar, name, status badge and actions → tabs (Overview, Fees, Attendance, Results, Documents …) → cards in 2/3 + 1/3 grids.
- **Form page or dialog:** sections with titles, 2-column grid on ≥ md, sticky footer with Cancel / Save. Unsaved-changes guard.
- **Wizard:** stepper on top, one concern per step, summary step before commit (signup, promotion, fee generation, payroll run).
- **Dashboard:** KPI row → trend charts → actionable lists ("needs attention"). Every widget links to its module.
- **Money:** right-aligned, `tabular-nums`, `money` pipe. Negative values in `text-danger`.
- **Dates:** relative for recent ("2 h ago"), absolute `MMM d, y` otherwise, in the tenant timezone.

## 5. Theming per tenant

`ThemeService.setBrandHue(hue)` recolours the whole primary scale (the backend sends `tenant.brand_hue`). Keep chroma via `--brand-c`.
Logos appear in the sidebar header and on printed documents.
