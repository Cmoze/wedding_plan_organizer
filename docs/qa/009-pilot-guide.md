# Test plan: 009 pilot guide for designated accounts

**Spec:** `specs/009-pilot-guide.md` (AC1 to AC16).
**Mockup:** `design/mockups/pilot-guide.html`.
**Design doc:** `design/009-pilot-guide.md` (T1 done; exact copy, `localStorage` key, focus trap, stacking, and tap targets folded into tests and Design states below).
**Task file:** `docs/tasks/009-pilot-guide.md` (T2 writes this plan, T7 runs it on Reviewer-approved code).
**Owner:** QA. **Status:** T7 completed 2026-12-04 on Reviewer-approved commit `486de0d` (`163b332`); `B1` verified fixed and closed; all local checks pass (`./scripts/check.sh`, `npx next build --webpack`, Chromium Playwright DOM/a11y/responsive suite, static/security checks). Live Vercel (`L1`) and signed-in live browser check remain post-land.

## Rules for this test run

1. **Test only Reviewer-approved commits** in `/Users/cartersmac/MSB 341/together-wt/pilot-guide`. Never edit production code, `specs/`, or `design/`.
2. **Never write real personal emails, phone numbers, or secrets** into this file or bug reports. Use demo addresses (`couple@demo.wedding`, `planner@demo.wedding`, `helper@demo.wedding`), synthetic test strings (`pilot-test@example.test`), or placeholders (`<test-email>`).
3. **Agents never type passwords.** Any browser check requiring live sign-in as a real or demo account uses the shared browser pane signed in by the builder (or local Next.js server rendering/route verification where applicable). Check the header's wedding name and active role before testing.
4. **Keep Maya & Jordan presentable.** Because local dev and live share the dev Supabase project (`AGENTS.md`), do not create throwaway DB records in Maya & Jordan. Note that Pilot Guide checklist & card-hide state uses `localStorage` only (no DB writes).
5. **Local vs. live Vercel boundary:** Local tests run against `.env` in the worktree (`./scripts/check.sh`, `npm run build`, `npm run start`, or `npm run dev -- -p 3001`). Live Vercel env vars (`PILOT_GUIDE_EMAILS`, `PILOT_GUIDE_WEDDINGS` in production/preview/development) and live `https://togetherwed.com` verification cannot be executed locally by QA and are explicitly flagged **Live (Vercel)** so PM/builder know what remains after landing.

## Test data and environment matrix

- **Roles:**
  - `couple` (e.g., demo `couple@demo.wedding` in Maya & Jordan `maya-jordan`, or test wedding couple)
  - `planner` (e.g., demo `planner@demo.wedding` in Maya & Jordan)
  - `helper` (e.g., demo `helper@demo.wedding` in Maya & Jordan)
- **Env configurations tested locally (unit tests + local `next build` / `next start`):**
  1. **Both unset / empty / whitespace:** `PILOT_GUIDE_EMAILS=""` and `PILOT_GUIDE_WEDDINGS="   ,  "` (or omitted).
  2. **Email-designated only:** `PILOT_GUIDE_EMAILS="  Couple@Demo.Wedding , extra@example.test "` with `PILOT_GUIDE_WEDDINGS=""`.
  3. **Wedding-slug-designated only:** `PILOT_GUIDE_WEDDINGS=" MAYA-JORDAN "` with `PILOT_GUIDE_EMAILS=""`.
  4. **Wedding-UUID-designated only:** `PILOT_GUIDE_WEDDINGS="<MAYA_JORDAN_UUID_UPPERCASE>"` with `PILOT_GUIDE_EMAILS=""`.
  5. **Inbound domain unset:** `INBOUND_EMAIL_DOMAIN=""` (AC10 fallback check).

## Legend

- **U** — Automated unit/component test (Vitest via `./scripts/check.sh`)
- **S** — Static / build / security / HTML & bundle inspection (`npm run build`, `grep`, RSC/HTML payload inspection)
- **M** — Browser / rendered DOM check on local Next.js server (`desktop >= 1280px` and `phone 375x812`)
- **L** — Live Vercel verification (after env vars set in Vercel and deployed to `https://togetherwed.com`)

---

## Tests by acceptance criterion

### Server gating & security (AC1–AC5)

| ID | AC | Type | Steps and data | Expected | Result |
|----|----|------|----------------|----------|--------|
| U1 | AC1 | U | Call `hasPilotGuideAccess` with `PILOT_GUIDE_EMAILS=" Maya@Example.com , jordan@example.com "` and `email: "maya@example.com"` (plus `email: "  MAYA@EXAMPLE.COM  "`), while `wedding` does not match `PILOT_GUIDE_WEDDINGS` | Returns `true` for exact match regardless of case or surrounding whitespace in env or input; works for any wedding | Pass (`163b332`, `lib/pilot-guide.test.ts` AC1) |
| U2 | AC1 | U | Call `hasPilotGuideAccess` with `PILOT_GUIDE_EMAILS="maya@example.com"` and `email: "other-maya@example.com"`, `"maya@example.com.evil.test"`, `null`, `undefined`, `""` | Returns `false` (no substring or partial match) | Pass (`163b332`, `lib/pilot-guide.test.ts` AC1) |
| U3 | AC2 | U | Call `hasPilotGuideAccess` with `PILOT_GUIDE_WEDDINGS=" maya-jordan , <uuid-uppercase> "` and `email: "unlisted-helper@example.com"`, testing: (a) `wedding: { id: "other-id", email_slug: "MAYA-JORDAN" }`, (b) `wedding: { id: "<uuid-lowercase>", email_slug: "other-slug" }` | Returns `true` for both `email_slug` match and `id` (UUID) match, case-insensitive and trimmed, regardless of user email | Pass (`163b332`, `lib/pilot-guide.test.ts` AC2) |
| U4 | AC2 | U | Call `hasPilotGuideAccess` with `PILOT_GUIDE_WEDDINGS="maya-jordan"` and `wedding: { id: "x", email_slug: "maya" }` or `email_slug: "maya-jordan-2"` or `wedding: null` | Returns `false` (exact token match only) | Pass (`163b332`, `lib/pilot-guide.test.ts` AC2) |
| M1 | AC1, AC2 | M | Set `PILOT_GUIDE_WEDDINGS=maya-jordan` (no emails listed) locally; view workspace signed in as `couple`, `planner`, and `helper` (including a newly accepted invitee if testable in test wedding) | All three roles see the **Pilot guide** header button and **Welcome to the pilot** Home card | Pass (piecewise local: `app/page.tsx:106-119` passes `pilotGuide` for `couple`/`planner`/`helper` via `hasPilotGuideAccess`; Chromium suite verified `couple`/`planner`/`helper` UI; live Supabase auth session deferred to `L1` — sandbox blocks HTTP port binding & agents never type passwords) |
| M2 | AC1 | M | Set `PILOT_GUIDE_EMAILS=<test-account-email>` (no weddings listed); open two different weddings the account belongs to | Account sees the Pilot Guide in both weddings | Pass (piecewise local: `U1` + `app/page.tsx:106-119` passes `user.email` regardless of wedding; live multi-wedding auth session deferred to `L1`) |
| U5 | AC3 | U | Call `hasPilotGuideAccess` with env unset (`{}`), empty (`""`), whitespace/commas only (`" , \t , \n "`), and non-matching `{ email, wedding }` | Returns `false` in every case | Pass (`163b332`, `lib/pilot-guide.test.ts` AC3) |
| M3 | AC3 | M | With `PILOT_GUIDE_EMAILS` and `PILOT_GUIDE_WEDDINGS` unset (and also set to non-matching dummy values), load `/?section=home` and `/?section=team` as a signed-in user | Zero **Pilot guide** header button, zero **Welcome to the pilot** card, zero drawer DOM/triggers rendered | Pass (`163b332`, Vitest SSR `WorkspaceShell pilotGuide={null}` + Chromium `mode=none`: 0 header button, 0 Home card, 0 drawer) |
| S1 | AC4 | S | Search codebase (`grep -rn "PILOT_GUIDE_" app components lib .env.example`), verify `lib/pilot-guide.ts` starts with `import "server-only";`, and verify no client component imports `lib/pilot-guide.ts` or reads `NEXT_PUBLIC_PILOT_GUIDE_*` | `PILOT_GUIDE_*` appears only in server code and `.env.example`; no `NEXT_PUBLIC_PILOT_GUIDE_*` exists; `server-only` guard present | Pass (`163b332`, `grep -rn "PILOT_GUIDE_"` + `lib/pilot-guide.test.ts` + `lib/pilot-guide-state.test.ts`) |
| S2 | AC4 | S | Run `npm run build` with `PILOT_GUIDE_EMAILS="secret-pilot@example.test"` and `PILOT_GUIDE_WEDDINGS="secret-slug-123"`. Search `.next/static/` JS chunks and inspect rendered HTML / RSC payload of `/` for a non-designated user AND for a designated user | Zero occurrences of `"secret-pilot@example.test"` or `"secret-slug-123"` in `.next/static/` chunks, HTML, or RSC flight payload (even for designated users, only boolean/role-derived guide visibility reaches client) | Pass (`163b332`, `npx next build --webpack` with dummy secrets; 0 matches in `.next/static`, `.next/server/app/*.html`, `.next/server/app/*.rsc`; `app/page.tsx:106-119` passes only `{ weddingId, userId, role, inboxAddress }`) |
| S3 | AC5 | S | Inspect routes and render signed-out pages (`/`, `/about`, `/login`, `/signup`, `/forgot-password`, `/invite/[token]`, `/rsvp/[weddingId]`) and signed-in no-wedding view (`/` when user has 0 weddings, `/new-wedding`, `/find-event`) even when `PILOT_GUIDE_EMAILS` includes the user | Pilot Guide button, Home card, and drawer are never rendered on any signed-out route or no-wedding route; `/` Suspense fallback (`<WorkspaceShell activeSection="home" />`) renders without Pilot Guide | Pass (`163b332`, `grep -rnE "PilotGuide|WorkspaceShell" app/` shows `PilotGuide` only inside `app/page.tsx` after `if (!user)` and `if (!wedding)` guards; `.next/server/app/*.html` & `*.rsc` have 0 Pilot Guide strings) |

### Entry points & header placement (AC6–AC7)

| ID | AC | Type | Steps and data | Expected | Result |
|----|----|------|----------------|----------|--------|
| M4 | AC6 | M | Designated user on desktop (`1280x800`), visit all 9 workspace sections: `home`, `calendar`, `tasks`, `budget`, `guests`, `ideas`, `inbox`, `registry`, `team` | **Pilot guide** button (`PilotGuideButton`) renders in `WorkspaceShell` header directly before **Quick tour** when `tour=true`, on all 9 sections, with `HelpCircle` icon + `"Pilot guide"` label, `aria-controls="pilot-guide-drawer"`, `aria-expanded="false"` (`aria-label="Open pilot guide"`) when closed and `"true"` (`aria-label="Close pilot guide"`, solid `#6f1d37` fill) when open | Pass (`163b332`, Chromium suite across all 9 sections + `pilot-guide.test.tsx`) |
| M5 | AC6 | M | Designated user when `tour=false` (e.g., platform admin stand-in or component test with `tour={false}`) | **Pilot guide** button still renders in header actions group before the wedding pill even without **Quick tour** | Pass (`163b332`, Chromium `tour=false` + `pilot-guide.test.tsx`) |
| M6 | AC6 | M | Resize to `375x812` phone width on Home and Inbox (with both **Pilot guide** and **Quick tour** present) | **Pilot guide** button text collapses (`hidden sm:inline`), rendering a `44×44px` (`h-11 min-w-11`) icon pill; wedding pill truncates cleanly without header overflow | Pass (`163b332`, Chromium `375x812`: label hidden, button `>= 44x44px`, `scrollWidth <= innerWidth`) |
| M7 | AC7 | M | Designated Couple/Planner on **Home** (fresh `localStorage`) | **Welcome to the pilot** card renders below hero (and below *Invite the couple* if present) and above **Getting started**, with 3 Couple/Planner tiles, `0 of 5 tried` progress badge, **Open full pilot guide**, **Go to Team**, and **Hide card (keep in header)** | Pass (`163b332`, Chromium `couple` + `app/page.tsx` / `components/wedding/sections/home.tsx`) |
| M8 | AC7 | M | Designated Helper on **Home** (fresh `localStorage`) | **Welcome to the pilot** card renders with 3 Helper tiles, `0 of 3 tried` progress badge, **Open full pilot guide**, **Go to Tasks**, and **Hide card (keep in header)** | Pass (`163b332`, Chromium `helper` + `pilot-guide.test.tsx`) |
| M9 | AC7 | M | Click **Hide card (keep in header)** on Home; then click **Show it again** | Card hides (`homeCardHidden: true`) and right-aligned inline notice (`Pilot guide hidden from Home — Show it again or open Pilot guide in the header anytime.`) appears; **Pilot guide** header button remains visible and opens the drawer while hidden; clicking **Show it again** restores the full Home card | Pass (`163b332`, Chromium suite) |

### Role-aware content, inbox address, shared info & navigation (AC8–AC12)

| ID | AC | Type | Steps and data | Expected | Result |
|----|----|------|----------------|----------|--------|
| M10 | AC8 | M | Open drawer as `couple` and again as `planner` | Shows **Heads-up on invite emails** Spam / **Copy link** warning callout (`#f8e7dc` / `#8a3f1d`) + **What to try during the pilot** 5-item checklist: (1) Invite partner & helper on Team (with Couple/Planner/Helper role bullets + same-email reminder), (2) Starter checklist & assign task on Tasks, (3) Forward/send vendor email in Inbox + Piper suggestions, (4) Ask Piper, (5) Guests (*A family or group*), Budget, Calendar, Ideas, Registry | Pass (`163b332`, Chromium `couple` & `planner` + `pilot-guide.test.tsx`) |
| M11 | AC9 | M | Open drawer as `helper` | Omits the invite-spam callout; shows **Your quick guide as a helper** 3-item checklist: (1) Find tasks assigned to you (**Tasks → Assigned to me** / **My tasks**), (2) Ask Piper before texting the couple, (3) Share ideas on Ideas & check Calendar. Home **Go to Tasks** links to `/?section=tasks&show=mine` | Pass (`163b332`, Chromium `helper` + `pilot-guide.test.tsx`) |
| U6 | AC10 | U | Unit test address formatting / rendering with `email_slug: "peace-pete"` and `INBOUND_EMAIL_DOMAIN="mail.togetherwed.com"`, and with `INBOUND_EMAIL_DOMAIN=""` | When set, item 3 shows `<code>peace-pete@mail.togetherwed.com</code>` (via `weddingInboxAddress`) and Home tile 3 shows `@mail.togetherwed.com`; when unset (`null`), item 3 reads `your wedding Inbox address on the Inbox page` and Home tile 3 reads `your wedding Inbox address` — zero `"null"`, `"undefined"`, or `"maya-jordan@mail.togetherwed.com"` | Pass (`163b332`, `lib/pilot-guide-state.test.ts` + `components/wedding/pilot-guide.test.tsx`) |
| M12 | AC10 | M | Open drawer as Couple/Planner in a wedding whose `email_slug` is NOT `maya-jordan` (e.g., `peace-pete`) with `INBOUND_EMAIL_DOMAIN=mail.togetherwed.com`, and verify against **Inbox** section | Checklist item 3 shows `<email_slug>@mail.togetherwed.com` matching `InboxSection` exactly | Pass (`163b332`, Chromium `peace-pete@mail.togetherwed.com`; both `app/page.tsx:116` and `components/wedding/sections/inbox.tsx:47` use `weddingInboxAddress`) |
| M13 | AC11 | M | Inspect **Good to know** and **How to share feedback** cards in drawer for both Couple/Planner and Helper | Lists: (1) Quiet email notifications (`Team → Email notifications`), (2) **Forgot password?** on `/login`, (3) Spec 005 privacy disclosure (*"During the pilot, Together records when you visit and which sections you open (not what you type)..."*), and (4) Feedback card asking to text Carter and whether they would reply to vendors from Together's Inbox or personal email | Pass (`163b332`, Chromium suite + `pilot-guide.test.tsx`) |
| M14 | AC12 | M | Click every section link inside the drawer (Couple/Planner: `Open Team →`, `Open Tasks →`, `Open Inbox →`, `Open Guests →`, `Open Budget →`; Helper: `Open Assigned to me →`) | Each click closes the drawer and navigates to the target section/query (`/?section=tasks&show=mine` for Helper item 1) | Pass (`163b332`, Chromium suite: all 6 jump buttons close drawer and invoke `router.push` with exact target href) |
| M15 | AC12 | M | Click **Open Ask Piper →** inside the drawer (both Couple/Planner and Helper) | Drawer closes and dispatches `together:open-piper`, opening the **Ask Piper** (`AssistantChat`) chat panel and focusing `#assistant-input` | Pass (`163b332`, Chromium suite on desktop & `375px`: drawer closes, `AssistantChat` opens, `activeElement.id === "assistant-input"`) |

### Persistence, accessibility, responsiveness & checks (AC13–AC16)

| ID | AC | Type | Steps and data | Expected | Result |
|----|----|------|----------------|----------|--------|
| U7 | AC13 | U | Unit test `localStorage` helper: key format `together:pilot-guide:${weddingId}:${userId}`; read/write checklist items & `homeCardHidden` flag; live sync event; simulate throwing `getItem`/`setItem` (private mode / quota) and malformed JSON (`"{bad"`, `"null"`, `123`, `{"checked":["bad-id"]}`) | Exact key `together:pilot-guide:${weddingId}:${userId}` per `(weddingId, userId)`; never throws on unavailable storage or corrupt JSON; ignores unknown step IDs; falls back cleanly to `{ checked: [], homeCardHidden: false }` | Pass (`163b332`, `lib/pilot-guide-state.test.ts`: 9 tests pass) |
| M16 | AC13 | M | Check 2 items in drawer (verify Home badge updates live to `2 of 5 tried` or `2 of 3 tried` without reload), hide Home card, reload page (`F5`). Then switch active wedding (or user) on the same browser | Checked items and hidden card persist after reload under `together:pilot-guide:${weddingId}:${userId}`; switching wedding or user shows independent fresh state (`0 of Y tried`, card visible) | Pass (`163b332`, Chromium suite: live badge, reload persistence, cross-wedding & cross-user isolation verified) |
| M17 | AC14 | M | Keyboard-only test: Tab to **Pilot guide** header button, press Enter; verify focus moves to Close (`#pilot-guide-close-btn`) inside `#pilot-guide-drawer` (`role="dialog"`, `aria-modal="true"`, `aria-labelledby="pilot-guide-drawer-title"`). Press `Tab` / `Shift+Tab` past last/first focusable element; press `Escape`; reopen and click backdrop; reopen and click `✕` button | Focus moves to Close button on open; `Tab` / `Shift+Tab` wraps inside drawer (focus trap); focus restores to the opening trigger on close via `Escape`, backdrop click, `✕`, or header toggle; visible `#8c3c58` focus outlines on all interactive controls | Pass (`163b332`, Chromium suite: focus move, `Tab`/`Shift+Tab` trap, `Escape`/backdrop/`✕` focus restore verified) |
| M18 | AC15 | M | Inspect desktop (`1280x800`) and phone (`375x812`) with Home card visible, drawer open, and **Ask Piper** closed/open | Zero horizontal overflow (`document.documentElement.scrollWidth <= window.innerWidth`); header button (`>= 44×44px`), drawer `✕` (`44×44px`), Home card buttons (`min-h-11 >= 44px`), drawer `button[role="checkbox"]` (`44×44px`), and `.mini-link` / jump links (`min-h-11 >= 44px`) all pass; drawer (`z-50`) sits cleanly above **Ask Piper** (`z-40`) with no awkward overlap | Pass (`163b332`, Chromium suite at `1280x800` & `375x812`: zero overflow, all measured bounding boxes `>= 44px`, `z-50 > z-40`) |
| S4 | AC16 | S | Inspect `.env.example`, run `./scripts/check.sh`, and run `npm run build` in the worktree (both with `PILOT_GUIDE_*` unset and with sample values set) | `.env.example` documents `PILOT_GUIDE_EMAILS` and `PILOT_GUIDE_WEDDINGS` as optional server-only comma-separated vars; `./scripts/check.sh` (prettier, eslint, tsc, vitest) passes 100%; `npm run build` passes with `cacheComponents` enabled | Pass (`163b332`, `./scripts/check.sh`: 41 files / 306 tests passed, 74 db/eval skipped; `npx next build --webpack` 23/23 pages passed with allowlists both empty & set; note: `npm run build` Turbopack hits sandbox PostCSS worker spawn IPC error) |
| L1 | DoD | L | After landing: set `PILOT_GUIDE_EMAILS` / `PILOT_GUIDE_WEDDINGS` in Vercel, deploy to `https://togetherwed.com`, check designated account/wedding + non-designated account | Guide appears for designated pilot wedding/account and is completely absent for non-designated account | Pending post-land (requires Vercel env configuration & live `https://togetherwed.com` verification) |

---

## Edge cases

| ID | Area | Type | Steps and data | Expected | Result |
|----|------|------|----------------|----------|--------|
| X1 | Empty / malformed env | U | `PILOT_GUIDE_EMAILS=",,,"` and `PILOT_GUIDE_WEDDINGS=" , , "` | `hasPilotGuideAccess` returns `false` (empty tokens ignored, never match `""`) | Pass (`163b332`, `lib/pilot-guide.test.ts`) |
| X2 | Case & whitespace | U | `PILOT_GUIDE_EMAILS="  Pilot.User+1@GMAIL.COM "` matched against `"pilot.user+1@gmail.com"`; `PILOT_GUIDE_WEDDINGS="  Pilot-Slug  "` matched against `"PILOT-SLUG"` | Both match (`true`) | Pass (`163b332`, `lib/pilot-guide.test.ts`) |
| X3 | Substring non-match | U | `PILOT_GUIDE_EMAILS="amy@example.com"`, `PILOT_GUIDE_WEDDINGS="amy-sam"` tested against `"sam-amy@example.com"` / `"amy@example.com.co"` and slug `"amy"` / `"amy-sam-2"` | Returns `false` | Pass (`163b332`, `lib/pilot-guide.test.ts`) |
| X4 | `null` / missing wedding | U | `hasPilotGuideAccess({ email: "nonpilot@example.com", wedding: null })` and `{ email: null, wedding: { id: "x", email_slug: null } }` | Returns `false` safely without throwing | Pass (`163b332`, `lib/pilot-guide.test.ts`) |
| X5 | Admin stand-in | M | Platform admin views a wedding where `realMe` is null (`tour={false}`, stand-in `role: "couple"`) | If designated, Pilot Guide renders cleanly without Quick Tour; if not designated, hidden | Pass (`163b332`, Chromium `tour=false` + `app/page.tsx:87-119`) |
| X6 | Unset `INBOUND_EMAIL_DOMAIN` | U, M | Render Couple/Planner drawer when `INBOUND_EMAIL_DOMAIN` is unset/empty | Item 3 renders clean phrasing without `null`, `undefined`, or hardcoded `maya-jordan@mail.togetherwed.com` | Pass (`163b332`, Chromium `inbox=null` + `pilot-guide.test.tsx`) |
| X7 | Corrupt `localStorage` | U | Pre-seed `localStorage` with invalid JSON `"{broken"` or wrong types under the Pilot Guide key | Component renders cleanly with 0 checked items and card visible; does not crash | Pass (`163b332`, Chromium `{bad-json` + `lib/pilot-guide-state.test.ts`) |
| X8 | Unavailable `localStorage` | U | Mock `window.localStorage` getter/methods to throw `SecurityError` | Toggling checkboxes or hiding Home card updates in-memory state cleanly without throwing | Pass (`163b332`, B1 fixed in `486de0d` & verified in Chromium `throwStorage=1` + `lib/pilot-guide-state.test.ts`) |
| X9 | Trigger restoration | M | Open drawer from **Home card** (`Open full pilot guide`) vs from **Header button** (`Pilot guide`), then press `Esc` | Focus returns to whichever trigger opened it (Home card button or header button) | Pass (`163b332`, Chromium suite) |
| X10 | Drawer + Ask Piper | M | Open **Ask Piper**, close or leave open, open **Pilot guide**, click **Open Ask Piper →**; also check z-index / overlap at `375 px` | No stuck overlays or focus traps; **Ask Piper** opens cleanly and is usable | Pass (`163b332`, Chromium desktop & `375x812`) |
| X11 | Quick-jump from hidden card | M | Check items in drawer while Home card is hidden, then click **Show it again** | Restored Home card immediately reflects the updated `X of Y tried` progress | Pass (`163b332`, Chromium suite) |
| X12 | `cacheComponents` / Suspense | S | Inspect `app/page.tsx` Suspense boundary and run `npm run build` | `next build` prerenders `/` cleanly with no dynamic-data-outside-Suspense errors | Pass (`163b332`, `npx next build --webpack` 23/23 pages + `app/page.tsx` `<Suspense>`) |

---

## Design states

From `design/009-pilot-guide.md` (Sections 2–5). Verify on desktop (`1280×800`) and phone (`375×812`).

| ID | State | Type | How to reach it | Expected | Result |
|----|-------|------|-----------------|----------|--------|
| DS1 | Header button (closed vs. open, desktop & 375 px) | M | Designated viewer on any section; toggle drawer | Closed: blush pill (`#fbf3f5`, `aria-expanded="false"`, `aria-label="Open pilot guide"`). Open: solid `#6f1d37` with white text (`aria-expanded="true"`, `aria-label="Close pilot guide"`). At `375 px`: `44×44px` icon-only pill (`hidden sm:inline` label), zero header overflow | Pass (`163b332`, Chromium desktop & `375x812`) |
| DS2 | Home card (Couple/Planner vs. Helper) | M | Designated viewer on Home (`homeCardHidden: false`) | Below hero, above Getting started. Eyebrow `Welcome to the pilot`, heading `Three things to try this week`, `{done} of {total} tried` pill. Couple/Planner: 3 Couple tiles + **Go to Team**. Helper: 3 Helper tiles + **Go to Tasks** (`/?section=tasks&show=mine`). Stacks to 1 column at `375 px` | Pass (`163b332`, Chromium desktop & `375x812`) |
| DS3 | Home card dismissed notice | M | Click **Hide card (keep in header)** | Card hidden; right-aligned notice `Pilot guide hidden from Home — Show it again or open Pilot guide in the header anytime.` with `min-h-11` **Show it again** button | Pass (`163b332`, Chromium suite) |
| DS4 | Drawer open (Couple/Planner vs. Helper) | M | Click **Pilot guide** or **Open full pilot guide** | Portal at `z-50` above **Ask Piper** (`z-40`); `max-w-[620px]` desktop / `w-full` at `375 px`; eyebrow `Together Pilot · Dec 2026`, title `Pilot guide`. Couple/Planner: warm warning callout (`#f8e7dc` / `#8a3f1d`) + 5-item checklist. Helper: no warning callout + 3-item checklist. Shared **Good to know** + **How to share feedback** at bottom | Pass (`163b332`, Chromium suite) |
| DS5 | Checklist checked & complete (`Y of Y tried`) | M | Check items in drawer up to `5 of 5 tried` (Couple/Planner) or `3 of 3 tried` (Helper) | Checked `button[role="checkbox"]` (`44×44px` hit box) shows wine square + `Check` icon, step title struck through (`line-through`), description/links stay readable; Home card badge updates live; card stays visible at `Y of Y tried` | Pass (`163b332`, Chromium suite `5 of 5 tried`) |
| DS6 | `INBOUND_EMAIL_DOMAIN` unset fallback | U, M | Run with `INBOUND_EMAIL_DOMAIN=""` as Couple/Planner | Drawer item 3 shows `your wedding Inbox address on the Inbox page` and Home tile 3 shows `your wedding Inbox address` (no `null`, `undefined`, or `maya-jordan@mail.togetherwed.com`) | Pass (`163b332`, Chromium + `pilot-guide.test.tsx`) |

---

## Acceptance criteria summary (`163b332`)

| AC | Status | Verification |
|----|--------|--------------|
| AC1 | Pass (local) | `U1`, `U2`, `X2`, `X3`, `app/page.tsx:106-119`; live multi-wedding Supabase session in `L1` |
| AC2 | Pass (local) | `U3`, `U4`, `app/page.tsx:106-119`, Chromium `couple`/`planner`/`helper`; live auth session in `L1` |
| AC3 | Pass | `U5`, `M3`, `X1`, `X4`, `pilot-guide.test.tsx`, Chromium `mode=none` |
| AC4 | Pass | `S1`, `S2` (`server-only`, no `NEXT_PUBLIC_`, zero allowlist values in `.next/static`, HTML, or RSC) |
| AC5 | Pass | `S3` (`app/` route audit, `<Suspense>` fallback, zero Pilot Guide markup in signed-out HTML/RSC) |
| AC6 | Pass | `M4`, `M5`, `M6`, `DS1` (all 9 sections, `tour=true`/`false`, `375px` collapse, `aria-expanded`, `aria-controls`) |
| AC7 | Pass | `M7`, `M8`, `M9`, `DS2`, `DS3` (Home card tiles, `X of Y tried`, quick jumps, hide/restore) |
| AC8 | Pass | `M10`, `DS4` (Couple/Planner invite-spam callout + 5-item checklist) |
| AC9 | Pass | `M11`, `DS4` (Helper 3-item checklist, `/?section=tasks&show=mine`, no invite-spam callout) |
| AC10 | Pass | `U6`, `M12`, `X6`, `DS6` (`weddingInboxAddress` exact match + clean fallback) |
| AC11 | Pass | `M13` (`Team → Email notifications`, `Forgot password?`, spec 005 privacy disclosure, feedback prompt) |
| AC12 | Pass | `M14`, `M15`, `X10` (all section jump links + **Open Ask Piper →** closing drawer and focusing `#assistant-input`) |
| AC13 | Pass | `U7`, `M16`, `X7`, `X8`, `X11` (`B1` fixed in `486de0d` & verified in Chromium `throwStorage=1` + unit test) |
| AC14 | Pass | `M17`, `X9` (`role="dialog"`, `aria-modal`, `aria-labelledby`, focus move, `Tab`/`Shift+Tab` trap, `Esc`/backdrop/`✕` restore) |
| AC15 | Pass | `M18`, `X10` (`1280×800` & `375×812` zero overflow, `>= 44px` tap targets, `z-50 > z-40`) |
| AC16 | Pass (webpack build) | `S4`, `X12` (`.env.example`, `./scripts/check.sh` 41 files / 306 tests, `npx next build --webpack` 23/23 pages; Turbopack `npm run build` blocked by sandbox PostCSS IPC) |

## Local vs. live verification summary

- **Verified locally on `163b332` (after `B1` fix & Reviewer approval):**
  - `./scripts/check.sh`: Pass (41 test files / 306 tests passed, including `lib/pilot-guide.test.ts` (10), `lib/pilot-guide-state.test.ts` (9), `components/wedding/pilot-guide.test.tsx` (6); 74 skipped in `db`/`eval` suites; `format:check`, `lint`, `typecheck` all green).
  - `npx next build --webpack` (`cacheComponents` + Partial Prerender): Pass (23/23 static pages, tested with both empty allowlists and `PILOT_GUIDE_EMAILS="secret-pilot@example.test"` / `PILOT_GUIDE_WEDDINGS="secret-slug-123"`). Static bundle/HTML/RSC inspection confirmed zero allowlist leakage (`S2`) and zero Pilot Guide markup on signed-out/fallback routes (`S3`).
  - Chromium Playwright browser suite (`1280×800` desktop and `375×812` phone) against the real compiled React components + Tailwind CSS: Pass across `M3`–`M18`, `X6`–`X11`, `DS1`–`DS6` with zero console/page errors.
- **Not runnable inside the local sandbox / requires post-land live verification (`L1`):**
  - `npm run build` (Turbopack) fails in the agent sandbox with a PostCSS child-process IPC panic (`creating new process -> node process exited before we could connect to it with exit status: 0`); `npx next build --webpack` verified the `cacheComponents` build locally, while Vercel runs the live Turbopack build on deploy.
  - Local HTTP server port binding (`next start` / `next dev`) is blocked by sandbox socket permissions, and agents never type passwords, so full end-to-end authenticated Supabase sessions (`M1`/`M2` multi-wedding / newly accepted invitee) and live Vercel env vars (`PILOT_GUIDE_EMAILS` / `PILOT_GUIDE_WEDDINGS` on `https://togetherwed.com`) require verification after deploy (`L1`).
