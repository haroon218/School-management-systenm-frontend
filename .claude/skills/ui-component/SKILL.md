---
name: ui-component
description: Create or extend a shared design-system component in src/app/shared/ui (e.g. combobox, date picker, drawer, stepper, file upload). Use when a feature needs UI that the existing ui-* components don't cover, or when asked to improve the design system.
---

# Create a shared UI component

1. **Check first:** read `src/app/shared/ui/index.ts` and the catalog in `docs/DESIGN_SYSTEM.md §3`. Extend an existing component rather than duplicating one.
2. **Behaviour:** if it involves overlays, focus or keyboard (combobox, popover, drawer, tooltip, listbox), build on **Angular CDK** (`Overlay`, `Listbox`, `Dialog`, `A11yModule`). Don't hand-roll focus traps.
3. **File:** `src/app/shared/ui/<name>/<name>.ts` (+ `<name>.spec.ts`). Follow `button/button.ts`:
   - `selector`: `ui-<name>` for elements, or `[ui<Name>]` on native elements (keeps native semantics)
   - `changeDetection: OnPush`, signal `input()/model()/output()`, `host: { class: … }` for root styling
   - Inline template. Tailwind utilities with **tokens only** (`bg-surface`, `border-border`, `text-fg-muted`, `primary-*`, `danger` …)
   - Variants/sizes as `Record<Variant, string>` maps + a `computed()` class string
   - States: hover, `focus-visible` ring (`outline-ring`), disabled, loading/empty where relevant, and dark mode (automatic via tokens; verify it)
   - a11y: roles and `aria-*`, a keyboard map (document it in the JSDoc), labels
   - JSDoc with a usage snippet at the top of the class
4. **Export:** add it to `src/app/shared/ui/index.ts`.
5. **Showcase:** add a demo block to `src/app/features/dev/ui-kit.page.ts` (all variants and states).
6. **Test:** a spec covering variants/inputs, disabled/loading, and aria attributes (`TestBed` + a host component; see `button.spec.ts`).
7. **Docs:** add a row to the catalog table in `docs/DESIGN_SYSTEM.md` and remove it from "Planned".
8. **Verify:** `npm run build && npm test`. Visually check `/dev/ui-kit` in light and dark (Playwright screenshot if you can't open a browser).

Quality bar: it should feel as polished as Linear or Stripe: subtle shadows, 150–200 ms transitions, aligned 4 px grid, no layout shift.
