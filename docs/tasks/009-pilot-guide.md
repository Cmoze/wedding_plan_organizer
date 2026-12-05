# Tasks: 009-pilot-guide

Spec: `specs/009-pilot-guide.md` (AC1 to AC16). Mockup: `design/mockups/pilot-guide.html`. Design doc: `design/009-pilot-guide.md`. Test plan: `docs/qa/009-pilot-guide.md`.

## Roster

| Role | Agent ID |
|------|----------|
| pm | 30ddf0e2-2d7e-4671-968f-c344013a2f9a |
| designer | b726b781-1cfe-4bc0-98cf-68483ca4fbfa |
| developer | d2671468-2f49-4434-9bb9-fe9d65181a59 |
| reviewer | 9d7569ca-1e62-4c82-8ee3-86150687f202 |
| qa | 3cc8be48-6aad-48cb-94f3-d7a29133b1db |

## Tasks

| ID | Type | Task | Owner | Status | Notes |
|----|------|------|-------|--------|-------|
| T1 | work | Design doc `design/009-pilot-guide.md`: header **Pilot guide** button (desktop & 375 px, next to Quick tour / without Quick tour), compact Home card + hide/restore notice, role-aware Couple/Planner vs Helper drawer layout & copy, Ask Piper trigger behavior, focus/a11y states, and `localStorage` persistence key/behavior (AC6–AC15) | designer | done | Wrote `design/009-pilot-guide.md` covering flows, desktop/375px layout, states, exact copy, >=44px tap targets, focus trap/restore, and AC1–AC16 map |
| T2 | work | Test plan `docs/qa/009-pilot-guide.md` covering AC1 to AC16 (unit, integration, browser desktop & 375 px, non-designated security checks) | qa | done | Drafted `docs/qa/009-pilot-guide.md` (U1–U7, S1–S4, M1–M18, L1, X1–X12); will fold in `design/009-pilot-guide.md` states once T1 is done |
| T3 | work | Slice 1: server gating & env (`lib/pilot-guide.ts` → `hasPilotGuideAccess`, `.env.example` for `PILOT_GUIDE_EMAILS` / `PILOT_GUIDE_WEDDINGS`, server-only guard & unit tests covering case-insensitivity, whitespace, empty/unset vars, email vs `email_slug` vs wedding UUID). Covers AC1–AC4, AC16 | developer | done | Commit `6a3bf60`: implemented `lib/pilot-guide.ts`, documented env vars in `.env.example`, and added 10 unit tests in `lib/pilot-guide.test.ts` (`./scripts/check.sh` passed) |
| T4 | work | Slice 2: Pilot Guide UI components, `localStorage` persistence per `(weddingId, userId)`, `WorkspaceShell` header button, `HomeSection` card, `AssistantChat` open hook/event, real `<email_slug>@<INBOUND_EMAIL_DOMAIN>` display, a11y & 375 px responsiveness, plus unit/component tests. Covers AC5–AC16 | developer | done | Commit `de342c8`: implemented `lib/pilot-guide-state.ts`, `components/wedding/pilot-guide.tsx`, header/Home/Ask Piper/page wiring, and 14 new unit/component tests (`./scripts/check.sh` 41/43 files 305 tests passed; `npx next build --webpack` passed; `npm run build` Turbopack hit pre-existing CSS worker spawn panic) |
| T5 | work | Review Slice 1 (T3) | reviewer | done | Approved commit `6a3bf60` (`bacf2cb`): clean server-only env allowlist gating in `lib/pilot-guide.ts`, `.env.example` docs, 10 unit tests passing, `./scripts/check.sh` green |
| T6 | work | Review Slice 2 (T4) | reviewer | done | Approved `1d773aa` (`72741af`) and B1 fix `486de0d` (`163b332`): `R1` closed, `B1` fix verified (`detail.progress` + `memoryFallback` + `sanitizePilotGuideProgress`); `./scripts/check.sh` (41 files / 306 tests) and `npx next build --webpack` (23/23 pages) pass (`npm run build` Turbopack blocked by sandbox PostCSS worker IPC) |
| T7 | work | Test run against `docs/qa/009-pilot-guide.md`, every AC (AC1–AC16) pass or fail, on the reviewed build | qa | done | Verified `163b332` (`486de0d`): all local checks pass (`./scripts/check.sh` 41 files / 306 tests, `npx next build --webpack` 23/23 pages, Chromium Playwright desktop & 375px suite, static security/leakage checks). `B1` verified fixed and closed. Live Vercel env (`L1`) and live signed-in browser check noted in `docs/qa/009-pilot-guide.md` |
| T8 | work | PM sign-off | pm | done | Signed off for landing on `163b332` (`486de0d`): QA passed AC1–AC16 locally, Reviewer approved T5 & T6, `R1` and `B1` closed, `./scripts/check.sh` (41 files / 306 tests) and `npx next build --webpack` (23/23 pages) pass. Run `npm run build` (Turbopack) via `./scripts/land.sh` outside sandbox and verify `L1` on `https://togetherwed.com` after setting Vercel env vars |
| R1 | review | Move `writePilotGuideProgress` side effect out of `setProgress` updater in `usePilotGuideProgress` | developer | closed | Verified fixed in commit `1d773aa` (`72741af`); `progressRef` keeps `setProgress` pure and `./scripts/check.sh` + `npx next build --webpack` pass |
| B1 | bug | When `localStorage` is unavailable or throws, checklist toggles and Home card hide reset immediately in memory (`PILOT_GUIDE_CHANGE_EVENT` overwrites state from storage) | developer | closed | Verified fixed in `486de0d` (`163b332`): Chromium `throwStorage=1` check (`aria-checked="true"`, `1 of 5 tried`, hide/restore) and `lib/pilot-guide-state.test.ts` pass |

### R1
- **Where:** `components/wedding/pilot-guide.tsx:43-95` (`usePilotGuideProgress`)
- **What's wrong:** `writePilotGuideProgress(weddingId, userId, next)` is called inside the `setProgress((prev) => ...)` state updater. In React 19 (and StrictMode in `next dev`), state updaters must be pure; `writePilotGuideProgress` writes to `localStorage` and synchronously dispatches `PILOT_GUIDE_CHANGE_EVENT`, which triggers `setProgress` in the sibling `PilotGuideHomeCard` / `PilotGuideTrigger` while React is evaluating the state updater (causing `"Cannot update a component while rendering a different component"` warnings and double writes in StrictMode).
- **What to do:** Track the latest progress in a `useRef<PilotGuideProgress>` (kept in sync inside `refresh()` and `update()`), compute `next = updater(progressRef.current)` outside `setProgress`, update `progressRef.current = next` and `setProgress(next)`, and call `writePilotGuideProgress(weddingId, userId, next)` after `setProgress(next)` in the event handler.
- **Blocking:** Yes (causes React StrictMode state-update-during-render errors when toggling items or hiding/restoring the Home card).

### B1
- **AC:** AC13 (`localStorage` persistence per `(weddingId, userId)` — fail safely without throwing if `localStorage` is unavailable) / QA `X8`
- **Where:** `lib/pilot-guide-state.ts:258-285` (`writePilotGuideProgress`) and `components/wedding/pilot-guide.tsx:53-76` (`usePilotGuideProgress`)
- **Repro steps:**
  1. Open the workspace in a browser where `window.localStorage` throws `SecurityError` or `QuotaExceededError` (e.g., strict private/blocked-storage mode).
  2. Open the Pilot Guide drawer and click the first checklist checkbox (`c1`).
  3. Close the drawer and click **Hide card (keep in header)**.
- **Expected:** Neither action throws; the checkbox remains checked (`aria-checked="true"`), the Home card progress badge updates live to `1 of 5 tried`, and **Hide card (keep in header)** hides the card in memory for the current session (matching `design/009-pilot-guide.md` Section 3: "Safely defaults to `{ checked: [], homeCardHidden: false }` in memory without throwing").
- **Actual:** While neither action throws, `writePilotGuideProgress` dispatches `PILOT_GUIDE_CHANGE_EVENT` with only `{ weddingId, userId }`, and `usePilotGuideProgress`'s `onCustomChange` listener calls `refresh()`, which calls `readPilotGuideProgress(...)`. Because `localStorage` failed/threw, `readPilotGuideProgress` returns `DEFAULT_PROGRESS` (`checked: []`, `homeCardHidden: false`) and immediately overwrites both `PilotGuideTrigger`'s and `PilotGuideHomeCard`'s in-memory state back to unchecked / visible (`checked=false`, `1 of 5 tried` never appears, Home card never hides).
- **Suggested fix:** Include `progress` in `PILOT_GUIDE_CHANGE_EVENT`'s `detail` (`{ weddingId, userId, progress }`) in `writePilotGuideProgress`, and in `usePilotGuideProgress`'s `onCustomChange`, apply `detail.progress` (sanitized against `validIds` if desired) directly to `progressRef.current` and `setProgress` instead of re-reading from `localStorage`. Keep `refresh()` for initial mount and cross-tab `"storage"` events.
