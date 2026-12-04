---
name: session-handoff
description: Wrap up a work session so the next Claude session can continue cheaply — update docs/PROGRESS.md and DECISIONS.md, sync product docs, then commit. Use at the end of every task or when the user says "wrap up", "save progress" or "handoff".
---

# Session handoff

1. **Verify:** `npm run build && npm test`. If anything is red, say so in the log line.
2. **`docs/PROGRESS.md`:** tick items (⬜ → ✅, or 🟡 partial with a 5-word note), set **Next up**, and add one Session-log line (`YYYY-MM-DD — done; blocked by …`).
3. **`docs/DECISIONS.md`:** append any non-obvious choice (new library, pattern change, UX convention).
4. **Design system:** new shared components must be in `shared/ui/index.ts`, on `/dev/ui-kit`, and in the `docs/DESIGN_SYSTEM.md` catalog.
5. **Product docs** (`docs/product/*`) are synced copies; the backend repo is the source of truth. If you changed rules, make the same edit there (or tell the user).
6. **Commit** with a conventional message and push the working branch.
7. Keep edits terse. These files are loaded every session, so every line costs tokens forever.
