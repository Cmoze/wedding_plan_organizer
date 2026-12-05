# Design Doc: 009 — In-app pilot guide for designated accounts

**Spec:** `specs/009-pilot-guide.md` (AC1–AC16)  
**Mockup:** `design/mockups/pilot-guide.html`  
**Owner:** Designer  

---

## 1. User flow

### Eligibility & entry
1. Server evaluates `hasPilotGuideAccess({ email: user.email, wedding })` inside the signed-in workspace (`app/page.tsx`).
2. **Non-designated or signed-out viewers:** Signed-out routes (`/`, `/about`, `/login`, `/signup`), signed-in users without an active wedding (`<AboutContent signedIn />`), and signed-in workspaces where `hasPilotGuideAccess` returns `false` render **zero** Pilot Guide UI and receive **zero** allowlist data (`PILOT_GUIDE_EMAILS` / `PILOT_GUIDE_WEDDINGS` stay strictly on the server).
3. **Designated viewers (`couple`, `planner`, or `helper`):**
   - **Header entry point (every workspace section):** A **Pilot guide** pill button sits in the `WorkspaceShell` top header bar across all nine sections (`home`, `calendar`, `tasks`, `budget`, `guests`, `ideas`, `inbox`, `registry`, `team`).
   - **Home entry point (`HomeSection`):** A compact **Welcome to the pilot** card sits near the top of **Home**, directly below the hero banner (and below the *Invite the couple* banner if shown) and above the **Getting started** card (`GettingStartedCard`).

### Core interactions
1. **Opening the slide-over drawer:**
   - Clicking **Pilot guide** in the header or **Open full pilot guide** on the Home card opens the slide-over modal drawer (`PilotGuideDrawer`), sets `aria-expanded="true"` on the trigger, and moves keyboard focus into the drawer's Close (`✕`) button.
   - If the viewer clicks **Pilot guide** in the header while the drawer is already open, it closes the drawer.
2. **Checking off pilot items:**
   - Inside the drawer, the viewer checks/unchecks items in their role-specific checklist (5 items for `couple` / `planner`; 3 items for `helper`).
   - State writes immediately to `localStorage` keyed by `(weddingId, userId)` and notifies subscribed components in the same tab so the **Welcome to the pilot** Home card's `X of Y tried` badge updates live without reloading.
3. **Jumping to sections from the drawer:**
   - Clicking any section link inside the drawer (e.g., **Open Team →**, **Open Tasks →**, **Open Inbox →**, **Open Guests →**, **Open Budget →**, or **Open Assigned to me →** for helpers) closes the drawer and navigates to that section (`/?section=...`).
   - Clicking **Go to Team** (`/?section=team`) or **Go to Tasks** (`/?section=tasks&show=mine`) on the Home card navigates straight to that section.
4. **Opening Ask Piper from the drawer:**
   - Clicking **Open Ask Piper →** closes the drawer and dispatches the window custom event (`together:open-piper`) listened to by `AssistantChat`, opening the **Piper the Planner** chat panel and focusing its input.
5. **Dismissing & restoring the Home card:**
   - Clicking **Hide card (keep in header)** persists `homeCardHidden: true` in `localStorage` for `(weddingId, userId)`, hides the Home card, and replaces it with a compact inline notice containing **Show it again**.
   - Clicking **Show it again** sets `homeCardHidden: false` and restores the Home card. In both states, **Pilot guide** remains accessible in the header.
6. **Closing the drawer:**
   - Pressing `Escape`, clicking the dimmed backdrop outside the drawer, or clicking the `✕` Close button closes the drawer and restores focus to the trigger button that opened it (unless closed by navigating away or opening Ask Piper).

---

## 2. Screens & layout

### Reuse of existing tokens & patterns
All surfaces reuse Together's existing palette and Tailwind utilities from `app/globals.css`, `components/workspace-shell.tsx`, `components/wedding/getting-started.tsx`, and `components/wedding/ui.tsx`:
- **Colors:** Page `#faf7f4`, Paper `#fffdfb`, Blush `#fbf3f5`, Accent `#f4e7eb`, Wine `#6f1d37`, Hover Wine `#58172c`, Ink `#35151f`, Body `#695b60` / `#5e4f55`, Eyebrow `#956779`, Border `#eadfe2` / `#ddcbd1`, Focus ring `#8c3c58`, Warning callout `#f8e7dc` / `#8a3f1d`.
- **Typography:** `font-heading` (Bodoni/serif) for card & drawer titles (`h2`), system sans for body, `font-mono` (`<code>`) for the wedding inbox address.

### A. Header trigger (`PilotGuideButton` in `WorkspaceShell`)
- **Placement:** Inside `<div className="flex shrink-0 items-center gap-1.5 sm:gap-2">` in `components/workspace-shell.tsx`, placed directly before `{tour && <QuickTourButton />}` (so it appears beside **Quick tour** when present, and cleanly before the wedding pill when `tour === false`).
- **Desktop (`>= 640px`):** Pill button (`min-h-12 px-4`), `HelpCircle` icon (`h-5 w-5`) + `Pilot guide` label.
  - Closed: `border-[#d6b6c1] bg-[#fbf3f5] text-[#6f1d37] hover:bg-[#f4e7eb]`.
  - Open (`aria-expanded="true"`): `border-[#6f1d37] bg-[#6f1d37] text-white hover:bg-[#58172c]`.
- **Phone (`375px`, `< 640px`):** Label collapses via `hidden sm:inline`; button renders as a `44×44px` (`h-11 min-w-11 justify-center px-2.5`) icon pill.
- **375px header width budget note:** When both **Pilot guide** (`44px`) and **Quick tour** (`44px`) are visible alongside the mobile hamburger (`48px`), compact brand mark (`40px`), wedding pill, and `Log out` (`44px`), the wedding pill's title span must remain shrinkable (`min-w-0 max-w-[16vw] truncate sm:max-w-[min(38vw,280px)]`) so the header never overflows `375px` (`scrollWidth <= innerWidth`).

### B. Compact Home card (`PilotGuideHomeCard` in `HomeSection`)
- **Placement:** Inside `HomeSection`'s `<div className="space-y-8">`, below the hero `<section>` (and *Invite the couple* banner if shown) and above `<GettingStartedCard />`.
- **Card container:** `rounded-[1.75rem] border-2 border-[#dfbec9] bg-gradient-to-b from-[#fffdfb] to-[#fbf3f5] p-5 shadow-sm sm:p-7`.
- **Header row:** Flex-wrap container with eyebrow (`WELCOME TO THE PILOT`) + serif heading (`Three things to try this week`) on the left, and live progress pill (`X of Y tried`, `bg-[#f4e7eb] text-[#6f1d37]`) on the right.
- **3-tile grid:** `mt-4 grid grid-cols-1 gap-3 md:grid-cols-3` (stacks vertically to 1 column at `375px`, 3 equal columns on `md+`). Each tile (`rounded-2xl border border-[#eadfe2] bg-white p-3.5`) contains a `24×24px` numbered wine-tinted badge (`1`, `2`, `3`), bold title, and short description.
- **Footer row:** `mt-4 flex flex-wrap items-center justify-between gap-3`:
  - Left button group: **Open full pilot guide** (primary pill, `min-h-11 rounded-full bg-[#6f1d37] px-5 text-sm font-bold text-white`) + role quick-jump `<Link>` (**Go to Team** or **Go to Tasks**, secondary pill, `min-h-11 rounded-full border border-[#ddcbd1] bg-white px-4 text-sm font-bold text-[#6f1d37]`).
  - Right button: **Hide card (keep in header)** (`inline-flex min-h-11 items-center px-1 text-[13px] font-semibold text-[#75666c] underline underline-offset-4`).
- **Hidden inline notice:** When hidden, renders a compact right-aligned notice (`text-right text-[13px] text-[#75666c]`) with an inline **Show it again** button (`min-h-11` hit height) and reminder that **Pilot guide** stays in the header.

### C. Slide-over modal drawer (`PilotGuideDrawer`)
- **Portal & stacking:** Rendered via `createPortal(..., document.body)` when open. Uses backdrop `fixed inset-0 z-50 flex justify-end bg-[#35151f]/42`. Sitting at `z-50` places it cleanly **above** the **Ask Piper** floating button/panel (`z-40`) and mobile nav dropdown (`z-20`), while remaining below confirmation modals (`z-60`) and `GuidedLessons` (`z-[55]`).
- **Panel geometry:**
  - Desktop: `h-full w-full max-w-[620px] border-l border-[#eadfe2] bg-[#fffdfb] shadow-2xl flex flex-col`.
  - Phone (`375px`): `w-full` (full viewport width, no left border), zero horizontal overflow.
- **Drawer header (fixed at top of drawer):** White background (`bg-white border-b border-[#eadfe2] px-4 py-4 sm:px-6 sm:pt-5 sm:pb-4`), flex row with:
  - Eyebrow `TOGETHER PILOT · DEC 2026`, `h2` (`Pilot guide`), and 1-line subtitle.
  - Close button (`h-11 w-11 shrink-0 rounded-full border border-[#eadfe2] bg-white text-[#35151f] hover:bg-[#fbf3f5]`).
- **Drawer body (independently scrollable):** `flex-1 overflow-y-auto px-4 py-4 space-y-4 sm:px-6 sm:py-5`:
  1. **Couple / Planner only:** Warm warning callout (`rounded-2xl bg-[#f8e7dc] p-3.5 text-sm leading-6 text-[#8a3f1d]`) with `AlertTriangle` icon (`aria-hidden="true"`).
  2. **Role-specific checklist card:** White rounded card (`rounded-[20px] border border-[#eadfe2] bg-white p-4.5`), heading + list of interactive checklist rows separated by `border-t border-[#f2eaec]`.
     - Each row uses a `44×44px` (`h-11 w-11`) `<button type="button" role="checkbox" aria-checked={isChecked} aria-labelledby={titleId}>` displaying a `22×22px` visual checkbox square inside, paired with the title, description, optional role-list (on Couple/Planner item 1), and `min-h-11` pill jump link(s) (`Open Team →`, `Open Tasks →`, `Open Inbox →`, `Open Ask Piper →`, `Open Guests →`, `Open Budget →`, or `Open Assigned to me →`).
     - Checked rows apply `line-through text-[#75666c]` to the step title while keeping description and action links readable.
  3. **Shared "Good to know" card (all roles):** White rounded card (`rounded-[20px] border border-[#eadfe2] bg-white p-4.5`) with three `#faf7f4` info rows (`Quiet email notifications`, `Forgot password?`, `What Together records (privacy)`).
  4. **Shared Feedback card (all roles):** Blush tinted card (`rounded-[18px] border border-[#e2c8d1] bg-[#fbf3f5] p-4`).

---

## 3. States

| Dimension | State | Behavior & Rendering |
|---|---|---|
| **Access gating** | Non-pilot / signed-out / no wedding | Nothing rendered: no header button, no Home card, no drawer, no `localStorage` reads, no env allowlists serialized to client. |
| **Role** | `couple` or `planner` | Home card shows 3 Couple/Planner tiles + **Go to Team** (`/?section=team`) + `X of 5 tried`. Drawer shows **Heads-up on invite emails** callout + 5-item checklist (including real `weddingInboxAddress(wedding.email_slug)`). |
| **Role** | `helper` | Home card shows 3 Helper tiles + **Go to Tasks** (`/?section=tasks&show=mine`) + `X of 3 tried`. Drawer omits the invite-spam callout and shows the 3-item helper checklist. |
| **Checklist progress** | Empty (`0 of Y tried`) | All checkboxes unchecked; no strikethrough titles; badge reads `0 of 5 tried` (Couple/Planner) or `0 of 3 tried` (Helper). |
| **Checklist progress** | Partial (`1..Y-1 of Y tried`) | Checked items show wine-filled checkbox + `Check` icon + struck-through title; badge updates live across Drawer & Home card. |
| **Checklist progress** | Complete (`Y of Y tried`) | Badge reads `5 of 5 tried` or `3 of 3 tried`. Card stays available (does not auto-vanish) so participants can still jump to links or review Good to know. |
| **Home card visibility** | Visible (`homeCardHidden: false`) | **Welcome to the pilot** card renders on Home; dismissed notice is not shown. |
| **Home card visibility** | Hidden (`homeCardHidden: true`) | Home card is hidden; inline notice (`Pilot guide hidden from Home — Show it again or open Pilot guide in the header anytime.`) renders on Home; header **Pilot guide** button remains visible and functional. |
| **Drawer** | Closed (default) | Header button has `aria-expanded="false"`; Home card **Open full pilot guide** has `aria-expanded="false"`; drawer portal is unmounted. |
| **Drawer** | Open | Header button & Home card button have `aria-expanded="true"`; header button switches to solid `#6f1d37` active style; drawer portal mounts with `role="dialog" aria-modal="true"`; focus moves inside drawer. |
| **Inbox domain** | `INBOUND_EMAIL_DOMAIN` set | Couple/Planner item 3 renders exact `<email_slug>@<INBOUND_EMAIL_DOMAIN>` inside `<code>`, and Home tile 3 mentions `@<INBOUND_EMAIL_DOMAIN>`. |
| **Inbox domain** | `INBOUND_EMAIL_DOMAIN` unset (`null`) | Couple/Planner item 3 renders clean fallback (`your wedding Inbox address on the Inbox page`), and Home tile 3 renders (`your wedding Inbox address`) — never `null`, `undefined`, or hardcoded `maya-jordan@mail.togetherwed.com`. |
| **Storage** | `localStorage` unavailable or malformed JSON | Safely defaults to `{ checked: [], homeCardHidden: false }` in memory without throwing; persists separately per `together:pilot-guide:${weddingId}:${userId}`. |

---

## 4. Exact UI copy

All copy follows Together's voice (plain, warm, specific; never uses "family" as a synonym for helpers, except the literal existing Guests UI button label *"A family or group"*).

### Header trigger
- Visible label (desktop): `Pilot guide`
- `aria-label` (closed): `Open pilot guide`
- `aria-label` (open): `Close pilot guide`

### Compact Home card (`Welcome to the pilot`)
- **Eyebrow:** `Welcome to the pilot`
- **Heading:** `Three things to try this week`
- **Progress badge:** `{doneCount} of {totalCount} tried` (e.g., `0 of 5 tried` / `0 of 3 tried`)
- **Couple / Planner tiles:**
  1. Title: `Invite your team`  
     Body: `Add your partner or a helper on Team. If an invite hits Spam, use Copy link.`
  2. Title: `Assign a to-do`  
     Body: `Give at least one task to someone helping so they see it under Assigned to me.`
  3. Title: `Test your wedding Inbox`  
     Body (when `inboxDomain` is set): `Forward a vendor email to your @{inboxDomain} address and try Piper.`  
     Body (when `inboxDomain` is null): `Forward a vendor email to your wedding Inbox address and try Piper.`
- **Helper tiles:**
  1. Title: `See your tasks`  
     Body: `Open Tasks → Assigned to me (or My tasks on Home) and check one off.`
  2. Title: `Ask Piper a question`  
     Body: `Tap Ask Piper in the corner instead of texting the couple for dates or details.`
  3. Title: `Share ideas & notes`  
     Body: `Drop inspiration on Ideas or check the shared Calendar anytime.`
- **Card actions:**
  - Primary button: `Open full pilot guide`
  - Secondary quick-jump (Couple / Planner): `Go to Team`
  - Secondary quick-jump (Helper): `Go to Tasks`
  - Dismiss button: `Hide card (keep in header)`
- **Dismissed inline notice:**
  - Text + button: `Pilot guide hidden from Home — ` **[`Show it again`]** ` or open Pilot guide in the header anytime.`

### Slide-over drawer header
- **Eyebrow:** `Together Pilot · Dec 2026`
- **Title (`#pilot-guide-drawer-title`):** `Pilot guide`
- **Subtitle:** `A quick checklist of what to try and what to expect while testing Together.`
- **Close button `aria-label`:** `Close pilot guide`

### Drawer — Couple / Planner content
- **Heads-up callout:**
  - Bold heading: `Heads-up on invite emails`
  - Body: `Our email domain is brand new, so invite emails can land in Spam. Let your partner or helper know to check Spam—or tap Copy link after inviting and text it to them.`
- **Checklist card heading:** `What to try during the pilot`
- **Item 1 (`c1`):**
  - Title: `1. Invite your partner & at least one helper`
  - Body: `Go to Team, enter their email, and pick their role. Ask them to sign up using the same email you invited.`
  - Role bullets:
    - `Couple: full access, including team settings.`
    - `Planner: add and change tasks, budget, calendar, ideas, and invites.`
    - `Helper: add ideas, comment, and check off tasks assigned to them.`
  - Action button: `Open Team →`
- **Item 2 (`c2`):**
  - Title: `2. Build a starter checklist & assign a task`
  - Body: `Add a few tasks (from suggestions or your own) and pick someone under Assigned to. They'll see it on their own login right away.`
  - Action button: `Open Tasks →`
- **Item 3 (`c3`):**
  - Title: `3. Forward or send a vendor email in Inbox`
  - Body (when `inboxAddress` is set): `Copy your {inboxAddress} address and forward a vendor message—or compose/reply right from Inbox. Try Piper's suggestions to turn an email into a task, date, or budget item.`
  - Body (when `inboxAddress` is null): `Copy your wedding Inbox address on the Inbox page and forward a vendor message—or compose/reply right from Inbox. Try Piper's suggestions to turn an email into a task, date, or budget item.`
  - Action button: `Open Inbox →`
- **Item 4 (`c4`):**
  - Title: `4. Ask Piper a question about your plan`
  - Body: `Tap Ask Piper in the bottom corner on any page. Piper only makes changes after you tap Yes, do it.`
  - Action button: `Open Ask Piper →`
- **Item 5 (`c5`):**
  - Title: `5. Try Guests, Budget, Calendar, Ideas, or Registry`
  - Body: `Try adding a household under Guests (A family or group) or logging a deposit under Budget.` *(Note: "A family or group" quotes the literal UI control label in Guests.)*
  - Action buttons: `Open Guests →`, `Open Budget →`

### Drawer — Helper content
- *(No invite-spam callout)*
- **Checklist card heading:** `Your quick guide as a helper`
- **Item 1 (`h1`):**
  - Title: `1. Find tasks assigned to you`
  - Body: `Check My tasks on Home, or go to Tasks and tap Assigned to me. Tap a checkbox when you finish one—the couple sees it right away.`
  - Action button: `Open Assigned to me →`
- **Item 2 (`h2`):**
  - Title: `2. Ask Piper before texting the couple`
  - Body: `Tap Ask Piper to look up dates, guest counts, or what's left to do without waiting on a reply.`
  - Action button: `Open Ask Piper →`
- **Item 3 (`h3`):**
  - Title: `3. Share ideas and check the calendar`
  - Body: `Save photos or links on Ideas, leave comments, and check Calendar for upcoming tastings or due dates.`

### Drawer — Shared "Good to know" & Feedback (all roles)
- **Section heading:** `Good to know`
- **Row 1:**
  - Title: `Quiet email notifications`
  - Body: `You only get an email when someone assigns you a to-do, someone joins the wedding, or (for the couple) a Friday roundup if anything needs attention. Turn them off anytime under Team → Email notifications.`
- **Row 2:**
  - Title: `Forgot password?`
  - Body: `There’s a Forgot password? link on the login screen if anyone gets locked out.`
- **Row 3:**
  - Title: `What Together records (privacy)`
  - Body: `During the pilot, Together records when you visit and which sections you open (not what you type) so we know if the app is genuinely useful to come back to.`
- **Feedback card:**
  - Title: `How to share feedback`
  - Body: `Text Carter anytime if something is confusing, broken, or missing. One thing we’d especially love to know: would you reply to vendors from Together’s Inbox, or from your personal email?`

---

## 5. Accessibility & responsive rules

- **Dialog semantics:** Drawer `<section>` has `id="pilot-guide-drawer"`, `role="dialog"`, `aria-modal="true"`, and `aria-labelledby="pilot-guide-drawer-title"`. Trigger buttons include `aria-expanded={open}` and `aria-controls="pilot-guide-drawer"`.
- **Keyboard & focus management:**
  - Opening moves focus synchronously (via `requestAnimationFrame` / `useEffect`) to the Close button (`#pilot-guide-close-btn`) inside the drawer.
  - `Tab` and `Shift+Tab` wrap cleanly between the first and last focusable elements inside the drawer while open (focus trap).
  - `Escape` key and clicking the backdrop outside the drawer close it.
  - Closing via `Escape`, backdrop click, Close button, or header toggle restores focus to the trigger element (`document.activeElement` captured on open). Closing via section jump links navigates away; closing via **Open Ask Piper →** hands focus to Piper's textarea (`#assistant-input`).
- **Tab order inside drawer:** Close (`✕`) button → Checklist item 1 checkbox → Item 1 jump link(s) → Item 2 checkbox → Item 2 jump link(s) → ... → last checklist item.
- **Tap targets (`>= 44×44 px`):**
  - Header **Pilot guide** button: `h-11 min-w-11` (`44×44px`) on phone, `sm:h-12` (`48px` tall) on desktop.
  - Drawer Close button: `h-11 w-11` (`44×44px`).
  - Home card buttons (**Open full pilot guide**, **Go to Team** / **Go to Tasks**, **Hide card (keep in header)**, **Show it again**): all `min-h-11` (`>= 44px` tall).
  - Drawer checklist checkboxes: `button[role="checkbox"]` with `h-11 w-11` (`44×44px`) bounding box wrapping the `22×22px` visual check square (avoiding small `22×22px` native `<input>` hit areas and avoiding nested buttons inside `<label>`).
  - Drawer jump links (**Open Team →**, **Open Ask Piper →**, etc.): `min-h-11` (`>= 44px` tall).
- **Focus outlines:** All buttons, checkboxes, and links use `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8c3c58]` (or `outline-white` on dark `#6f1d37` surfaces if needed).
- **Contrast:** All text tokens meet WCAG AA (`#35151f` on `#fffdfb`/`#fff` > 12:1; `#6f1d37` on `#fff`/`#fbf3f5` > 7:1; `#ffffff` on `#6f1d37` > 8:1; `#8a3f1d` on `#f8e7dc` > 5.5:1; `#5e4f55` / `#695b60` on `#fff` > 5.8:1).
- **375 px viewport:** Zero horizontal overflow (`document.documentElement.scrollWidth <= window.innerWidth`) on Home, non-Home sections, and with the drawer open. Drawer sits at `z-50` above **Ask Piper** (`z-40`) so the floating Piper button never overlaps the drawer.

---

## 6. Acceptance criteria map

| AC | Satisfied by |
|---|---|
| **AC1** | Server-side `hasPilotGuideAccess` check against `PILOT_GUIDE_EMAILS` (case-insensitive, trimmed) in `app/page.tsx` enabling `WorkspaceShell` + `HomeSection` props. |
| **AC2** | Server-side `hasPilotGuideAccess` check against `PILOT_GUIDE_WEDDINGS` (`wedding.email_slug` or `wedding.id`) enabling Pilot Guide for all wedding roles (`couple`, `planner`, `helper`). |
| **AC3** | Conditional rendering gated on `pilotGuideEnabled === true`; nothing rendered when false or vars empty/unset. |
| **AC4** | `PILOT_GUIDE_*` read only on server; client receives only `pilotGuideEnabled` boolean plus current viewer's `weddingId`, `userId`, `role`, and `inboxAddress` (Couple/Planner only). |
| **AC5** | Pilot Guide is mounted only inside signed-in `SectionWorkspace` after `user` and `wedding` checks pass (never on `/`, `/about`, `/login`, `/signup`, or `<AboutContent signedIn />`). |
| **AC6** | `PilotGuideButton` in `WorkspaceShell` renders on all 9 sections beside `QuickTourButton` (or alone when `tour === false`), collapses label at `< 640px`, and binds `aria-expanded` & `aria-controls="pilot-guide-drawer"`. |
| **AC7** | `PilotGuideHomeCard` on Home with 3 role tiles, live `X of Y tried` badge, **Open full pilot guide**, role quick-jump, **Hide card (keep in header)**, and **Show it again** restore notice. |
| **AC8** | Couple/Planner branch: 3 Couple/Planner tiles + **Go to Team** on Home; **Heads-up on invite emails** callout + 5-item checklist with role summaries & same-email note in drawer. |
| **AC9** | Helper branch: 3 Helper tiles + **Go to Tasks** (`/?section=tasks&show=mine`) on Home; omits spam callout and shows 3-item helper checklist in drawer. |
| **AC10** | Server passes `weddingInboxAddress(wedding.email_slug)` to Couple/Planner Pilot Guide; renders exact `<email_slug>@<INBOUND_EMAIL_DOMAIN>` or clean fallback when `INBOUND_EMAIL_DOMAIN` is unset. |
| **AC11** | Shared **Good to know** card (quiet notifications + `Team → Email notifications`, `Forgot password?` on `/login`, spec 005 privacy disclosure) + **How to share feedback** card in drawer for all roles. |
| **AC12** | Section jump buttons close drawer and push `/?section=...`; **Open Ask Piper →** closes drawer and fires `together:open-piper` consumed by `AssistantChat`. |
| **AC13** | `localStorage` state stored under `together:pilot-guide:${weddingId}:${userId}` with defensive JSON parsing, live cross-component sync via custom event, and role-filtered progress counts. |
| **AC14** | `PilotGuideDrawer` uses `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, focus move on open, `Tab` focus trap, `Escape`/backdrop/`✕` close, focus restoration, and visible focus outlines. |
| **AC15** | `>= 44×44px` tap targets (`h-11 w-11` / `min-h-11`) on all interactive controls including `button[role="checkbox"]` and `.mini-link`; `z-50` drawer above `z-40` Ask Piper; zero horizontal overflow at `375px` (including shrinkable header wedding pill). |
| **AC16** | `.env.example` + unit/component tests + `./scripts/check.sh` + `npm run build` (implemented in T3/T4). |
