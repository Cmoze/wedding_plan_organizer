# Spec 009: In-app pilot guide for designated accounts

**Status:** Shipped 2026-12-04 (`b9444a6`). Turned on for both pilot weddings 2026-12-07
(`PILOT_GUIDE_WEDDINGS` in Vercel Production). Not yet confirmed live from a pilot account, or
that an unlisted wedding doesn't see it.
**Date:** 2026-12-04
**Mockup:** `design/mockups/pilot-guide.html` (interactive static mockup; open in a browser)

## Problem

Sprint 6 puts 2 pilot couples and their helpers into Together on their own (`cmoser0_msb341/sprints/sprint-6-plan.md`). Guided first steps (spec 006) walk someone through sending an invite and starting a checklist, and **Quick tour** points out each menu item — but neither gives pilot participants a clear, persistent reference for what to try during the pilot or what to expect:

- Forwarding or sending vendor emails from the wedding **Inbox** (`@mail.togetherwed.com`) and trying Piper's email suggestions (spec 004).
- Assigning a task so a helper sees it under **Tasks → Assigned to me** on their own login.
- The current Gmail spam caveat on invite emails and the **Copy link** workaround (spec 004, AC11).
- Quiet notification expectations (spec 008), **Forgot password?** (spec 007), the pilot visit-tracking notice (spec 005), and what feedback to share.

At the same time, pilot-only instructions and caveats shouldn't clutter the workspace for everyone else. Only accounts or weddings the builder designates should see the Pilot Guide.

## User stories

- **As one of the couple**, I want a calm, persistent pilot guide inside Together that shows me what to test (inviting our team, assigning a task, trying our wedding Inbox address, asking Piper) and warns me about the Gmail spam caveat, so I know how to get the most out of the pilot without guessing.
- **As a planner**, I want the same pilot guide checklist and real wedding Inbox address as the couple, so I can test inviting helpers, assigning tasks, and forwarding vendor emails on the couple's behalf.
- **As a helper**, I want a shorter, helper-specific guide focused on finding tasks assigned to me, asking Piper before texting the couple, and sharing ideas or checking the calendar, without seeing couple-only setup steps or invite-spam warnings.
- **As a non-pilot user**, I want zero pilot banners, header buttons, or pilot config exposed in my workspace, so Together stays clean and focused.
- **As the builder**, I want to toggle the Pilot Guide for specific user emails or whole weddings via server-only environment variables (no database migration), so any partner or helper invited to a designated pilot wedding gets the guide automatically.

## What we're making

An accessible, role-aware **Pilot guide** inside the signed-in workspace, shown **only** when the signed-in account or active wedding is designated via approved server-side environment variables (`PILOT_GUIDE_EMAILS` / `PILOT_GUIDE_WEDDINGS`, no database migration needed), matching the layout, structure, and copy direction in `design/mockups/pilot-guide.html`.

### 1. Designation via environment variables (server-only)

Two optional comma-separated env vars (documented in `.env.example` and configured in Vercel):

- `PILOT_GUIDE_EMAILS`: comma-separated user emails (case-insensitive, trimmed), e.g. `maya@example.com,jordan@example.com`. Grants access to a specific account or test login across any wedding.
- `PILOT_GUIDE_WEDDINGS`: comma-separated wedding `email_slug` values or wedding UUIDs (case-insensitive, trimmed), e.g. `maya-jordan`. Grants access to a pilot couple's wedding so **both partners and any planner or helper they invite later** automatically see the guide without the builder needing to know every helper's email up front.

A server-only helper (`lib/pilot-guide.ts` → `hasPilotGuideAccess({ email, wedding })`) checks both lists. When neither matches (including when both vars are empty or unset), it returns `false` and **nothing** pilot-related is rendered or sent to the client. Allowlist values are never exposed to client code.

### 2. Two entry points in the workspace

1. **Header button (`Pilot guide`):** Rendered in `WorkspaceShell` right beside **Quick tour** (or in the header actions group when **Quick tour** is hidden) on every workspace section (`Home`, `Calendar`, `Tasks`, `Budget`, `Guests`, `Ideas`, `Inbox`, `Registry`, `Team`). Opens the slide-over guide drawer from anywhere in the app.
2. **Compact Home card (`Welcome to the pilot`):** Rendered on **Home** with a 3-tile summary for the viewer's role, an `X of Y tried` progress badge, **Open full pilot guide**, a quick-jump button (**Go to Team** for Couple/Planner, **Go to Tasks** for Helper), and **Hide card (keep in header)**.

### 3. Role-aware slide-over guide drawer

Opens as an accessible modal dialog (`role="dialog"`, `aria-modal="true"`, `Esc` and backdrop click to close, focus moved into the dialog and restored on close, 44 px+ tap targets, responsive at 375 px and desktop):

- **Couple / Planner (`couple` or `planner`):**
  - **Heads-up callout:** Explains that invite emails from our new domain can land in **Spam**, and reminds them to tell invitees to check Spam or use **Copy link** to text the invite. *(Easy to remove once spec 004 AC11 passes.)*
  - **5-item interactive pilot checklist** with direct section/panel links:
    1. Invite your partner & at least one helper (**Team**, with one-line descriptions of Couple / Planner / Helper and reminder to sign up with the invited email).
    2. Build a starter checklist & assign a task (**Tasks**).
    3. Forward or send a vendor email in **Inbox** (shows their active wedding's real `<email_slug>@<INBOUND_EMAIL_DOMAIN>` address via `weddingInboxAddress`, plus trying Piper's email suggestions).
    4. Ask **Piper** a question about your plan (closes drawer and opens the **Ask Piper** chat panel).
    5. Try **Guests** (*A family or group*), **Budget**, **Calendar**, **Ideas**, or **Registry** (links to Guests and Budget).
- **Helper (`helper`):**
  - **3-item interactive pilot checklist** (no invite-spam callout):
    1. Find tasks assigned to you (**Tasks → Assigned to me** or Home's **My tasks**, linking to `/?section=tasks&show=mine`).
    2. Ask **Piper** before texting the couple (closes drawer and opens the **Ask Piper** chat panel).
    3. Share ideas on **Ideas** and check **Calendar**.
- **Shared "Good to know" & feedback (all roles):**
  - Quiet email notifications & **Team → Email notifications** toggle (spec 008).
  - **Forgot password?** link on `/login` (spec 007).
  - **Privacy / usage tracking disclosure (spec 005):** *"During the pilot, Together records when you visit and which sections you open (not what you type) so we know if the app is genuinely useful to come back to."*
  - **Feedback prompt:** Text Carter anytime if anything is confusing, broken, or missing — plus spec 004's question: *"Would you reply to vendors from Together's Inbox, or from your personal email?"*

### 4. Client state persistence (no DB migration)

Checked pilot items and whether the Home card is hidden are stored in `localStorage` keyed by `(weddingId, userId)`. Hiding the Home card shows a small inline option (**Show it again**) to restore it and keeps **Pilot guide** available in the header.

## Acceptance criteria

Each criterion describes one observable pass/fail behavior:

- **AC1 (Designation by email):** When the signed-in user's email matches an entry in `PILOT_GUIDE_EMAILS` (comma-separated, whitespace-trimmed, case-insensitive), the signed-in workspace enables the Pilot Guide for that user across any wedding they open.
- **AC2 (Designation by wedding):** When the active wedding's `email_slug` or `id` (UUID) matches an entry in `PILOT_GUIDE_WEDDINGS` (comma-separated, whitespace-trimmed, case-insensitive), every member of that wedding (`couple`, `planner`, and `helper` — including newly invited members who accept later) sees the Pilot Guide in that wedding's workspace.
- **AC3 (Non-designated & empty gating):** When neither the signed-in user's email nor the active wedding matches `PILOT_GUIDE_EMAILS` or `PILOT_GUIDE_WEDDINGS` — including when both env vars are unset, empty, or whitespace-only — neither the **Pilot guide** header button, the **Welcome to the pilot** Home card, nor the drawer is rendered.
- **AC4 (Server-only allowlist security):** `PILOT_GUIDE_EMAILS` and `PILOT_GUIDE_WEDDINGS` are read exclusively in server code (no `NEXT_PUBLIC_` prefix), and the allowlist values (other emails, slugs, or wedding IDs) are never serialized into client component props, HTML, or network responses.
- **AC5 (Signed-out & no-wedding routes):** Signed-out routes (`/`, `/about`, `/login`, `/signup`) and signed-in views without an active wedding never render the Pilot Guide.
- **AC6 (Header button across all workspace sections):** For a designated viewer, `WorkspaceShell` renders the **Pilot guide** button in the header (beside **Quick tour** when **Quick tour** is present) on every workspace section (`home`, `calendar`, `tasks`, `budget`, `guests`, `ideas`, `inbox`, `registry`, `team`). Its button text label collapses on narrow phone screens while keeping the icon visible, and it sets `aria-expanded` to match the drawer open/closed state and `aria-controls` pointing to the drawer.
- **AC7 (Compact Home card + hide/restore):** On **Home** for a designated viewer, the **Welcome to the pilot** card renders with the 3-tile summary for the viewer's role, a live `X of Y tried` progress badge (`0 of 5 tried` for Couple/Planner; `0 of 3 tried` for Helper), **Open full pilot guide**, a role-appropriate quick-jump button (**Go to Team** for Couple/Planner; **Go to Tasks** for Helper), and **Hide card (keep in header)**. Clicking **Hide card (keep in header)** hides the card and shows an inline notice with **Show it again**; clicking **Show it again** restores the card, while the **Pilot guide** header button remains usable in both states.
- **AC8 (Role-specific Couple / Planner content):** When the viewer's role is `couple` or `planner`, the Home card shows the 3 Couple/Planner tiles and **Go to Team**, and the drawer renders the **Heads-up on invite emails** spam/Copy-link callout plus the 5-item checklist (Team with Couple/Planner/Helper role summaries and same-email sign-up reminder, Tasks assignment, Inbox forwarding/sending + Piper suggestions, Ask Piper, and Guests/Budget/Calendar/Ideas/Registry).
- **AC9 (Role-specific Helper content):** When the viewer's role is `helper`, the Home card shows the 3 Helper tiles and **Go to Tasks** (linking to `/?section=tasks&show=mine`), and the drawer omits the Couple/Planner invite-spam callout and renders the 3-item checklist (Tasks → Assigned to me / My tasks, Ask Piper before texting the couple, and Ideas/Calendar).
- **AC10 (Real wedding inbox address):** For Couple/Planner viewers, checklist item 3 in the drawer displays the active wedding's real `<email_slug>@<INBOUND_EMAIL_DOMAIN>` address (matching `InboxSection` via `weddingInboxAddress(wedding.email_slug)`), and if `INBOUND_EMAIL_DOMAIN` is unset it falls back to clean phrasing without `null`, `undefined`, or hardcoded `maya-jordan@mail.togetherwed.com`.
- **AC11 (Shared "Good to know" & feedback):** For all roles in the drawer, **Good to know** lists quiet email notifications (`Team → Email notifications`), **Forgot password?** on `/login`, and the spec 005 usage-tracking privacy disclosure verbatim/clearly (*"During the pilot, Together records when you visit and which sections you open (not what you type)..."*), followed by the feedback card asking them to text Carter and whether they would reply to vendors from Together's Inbox or personal email.
- **AC12 (Drawer navigation & Ask Piper trigger):** Clicking any section jump link inside the drawer closes the drawer and navigates to that workspace section (e.g., Team, Tasks, `Tasks → Assigned to me`, Inbox, Guests, Budget); clicking **Open Ask Piper →** closes the drawer and opens the **Ask Piper** chat panel.
- **AC13 (`localStorage` persistence per `(weddingId, userId)`):** Checking/unchecking pilot checklist items (updating the Home card's `X of Y tried` badge) and hiding/restoring the Home card persist across page reloads via `localStorage` keyed by `(weddingId, userId)`, do not leak between different weddings or different users on the same browser, and fail safely without throwing if `localStorage` is unavailable or contains malformed JSON.
- **AC14 (Drawer accessibility):** The Pilot Guide drawer uses `role="dialog"`, `aria-modal="true"`, and `aria-labelledby`, moves focus into the drawer on open, restores focus to the trigger button on close, closes on `Escape`, backdrop click, and the close (`✕`) button, and maintains visible keyboard focus outlines.
- **AC15 (Responsive layout & 44 px+ tap targets):** On both desktop and `375 px` phone viewports, the header button, Home card, and drawer render with zero horizontal overflow (`scrollWidth <= innerWidth`), interactive controls (header buttons, drawer close button, Home card action buttons, checklist checkboxes/links) meet `>= 44 px` tap targets, and the drawer and **Ask Piper** button do not collide awkwardly.
- **AC16 (`.env.example` & automated checks):** `.env.example` documents `PILOT_GUIDE_EMAILS` and `PILOT_GUIDE_WEDDINGS` as server-only optional comma-separated variables. Unit tests cover env parsing/matching (case-insensitivity, whitespace trimming, empty/unset values, email vs `email_slug` vs wedding UUID), role content/address formatting, and `localStorage` key/state helpers; `./scripts/check.sh` and `npm run build` pass.

## Out of scope

- Database tables, migrations, or RLS changes (env vars + `localStorage` avoid schema changes and keep the feature reversible).
- An in-app admin dashboard for toggling pilot flags (Vercel env vars are sufficient for 2 pilot couples).
- Showing the Pilot Guide on signed-out routes (`/`, `/about`, `/login`, `/signup`).
- Replacing **Getting started** (spec 006) or **Quick tour** — the Pilot Guide complements them.
- In-app feedback submission forms or analytics tracking for Pilot Guide clicks.

## Open questions

None remaining for implementation. (Removing the Gmail spam heads-up callout once spec 004 AC11 passes is a later copy change decided by the builder.)

## Definition of done

- [x] AC1 through AC16 pass QA verification, with Reviewer approval and all review/bug rows closed.
- [ ] `./scripts/check.sh` and `npm run build` pass (`./scripts/check.sh` and `npx next build --webpack` 23/23 pages passed locally; `npm run build` Turbopack hit sandbox PostCSS IPC panic and runs during `./scripts/land.sh` / Vercel deploy).
- [ ] Shipped: env vars set in Vercel, live on `https://togetherwed.com`, verified on a designated test account/wedding and confirmed hidden on a non-designated account (`L1`).
- [ ] How we'll know it's used: ask pilot couples directly whether the guide helped, and verify via `npm run usage` that designated couples/helpers return and try Team, Tasks, and Inbox.
