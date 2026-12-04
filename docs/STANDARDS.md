# Angular Coding Standards

These rules are mandatory. Reviews reject violations.

## 1. Components
- Standalone only. `changeDetection: ChangeDetectionStrategy.OnPush` (also the schematic default).
- Use `input()`, `input.required()`, `output()`, `model()`, `computed()` and `signal()`. No `@Input/@Output` decorators, no `ngOnChanges`.
- Use `inject()`, not constructor injection.
- Templates use the `@if / @for (track) / @switch / @defer` control flow. No `*ngIf/*ngFor`, except custom structural directives such as `*hasPermission`.
- **Inline template** when it is ≤ ~60 lines (shared UI). A separate `.html` for pages.
- Host bindings go in the `host: {}` metadata. No `@HostBinding/@HostListener`.
- No component-level CSS files unless unavoidable (keyframes). Use Tailwind utilities + tokens.
- `protected` for template-only members, `readonly` everywhere possible.
- No logic in templates beyond simple expressions. Derive with `computed()`.
- A component file stays under ~250 lines. Split into child components otherwise.

## 2. Naming
| Thing | Convention | Example |
|---|---|---|
| Files | kebab-case, role suffix | `invoice-list.page.ts`, `invoice.store.ts`, `invoice.api.ts`, `invoice.models.ts` |
| Shared UI selector | `ui-*` (element) or `[uiX]` (attribute) | `<ui-card>`, `<button uiButton>` |
| App/feature selector | `app-*` | `app-invoice-list-page` |
| Classes | PascalCase, no "Component" suffix | `InvoiceListPage`, `UiButton` |
| Signals | nouns (`loading`, `items`) | — |
| Outputs | past-tense or event-like (`rowClick`, `saved`) | — |
| API model fields | keep the backend snake_case as-is (`amount_minor`) | — |

## 3. Design-system usage (UI/UX rules)
- **Always use `shared/ui` components** for buttons, inputs, selects, cards, tables, badges, dialogs, menus, toasts, empty states and stat cards. Never style a raw `<button>` from scratch in a feature.
- If a needed component is missing, create it in `shared/ui/` (use the `/ui-component` skill), add it to `index.ts` and show it on `/dev/ui-kit`.
- Colours only through tokens (`bg-surface`, `text-fg-muted`, `bg-primary-600`, `text-danger`). **No hex/rgb values, and no Tailwind palette colours like `bg-blue-500`** in features.
- Status colours only via `statusTone()`.
- Every async view has 3 states: **loading** (skeleton matching the layout), **empty** (`ui-empty-state` with a next action) and **error** (message + retry).
- Every page starts with `ui-page-header`. Primary action at the top right, destructive actions confirmed with `DialogService.confirm`.
- Forms: `ui-form-field` around every control, inline validation on blur/submit, and the submit button shows `loading`.
- Responsive: design mobile-first. Tables hide secondary columns with `hidden md:table-cell`.

## 4. State and data
- Each feature has `data-access/` with `*.api.ts` (thin HttpClient wrapper returning typed observables/promises), `*.store.ts` (SignalStore) and `*.models.ts`.
- Pages inject stores. Presentational components never inject stores or HttpClient.
- No manual `subscribe()` in components. Use the store methods, `toSignal`, or the async helpers in stores. Where unavoidable, use `takeUntilDestroyed()`.
- Lists use server-side filters, sort and cursor pagination (see `API_CONVENTIONS.md`). Keep filters in the URL query params so views are shareable.

## 5. TypeScript
- Strict mode (TS 6 default). No `any`. Use `unknown` + narrowing. `$any()` only for DOM events in templates.
- Prefer `type` imports (`import type { X }`). Use `satisfies` for config objects.
- No enums. Use string-literal unions (they match the API).

## 6. Testing (Vitest)
- Shared UI: render tests for states and a11y attributes (see `button.spec.ts`).
- Stores: test methods with `provideHttpClientTesting()`.
- Pure functions (formatters, mappers, calculators): table tests (`it.each`).
- Run `npm test` before every commit. E2E (Playwright) arrives in Phase 1 for login, invoice and payment flows.

## 7. Git
- Conventional commits: `feat(fees): invoice list page`. Branches `feat/<module>-<short>`.
- Update `docs/PROGRESS.md` in the same PR.
