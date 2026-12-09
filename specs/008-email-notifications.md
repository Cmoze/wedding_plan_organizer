# Spec 008: Email notifications

**Status:** Shipped 2026-12-02 (`9204416`); live-checked 2026-12-07. Sign-in follow-up shipped 2026-12-07 (`00d22f5`).
**Date:** 2026-12-02

## Problem

Sprint 6's goal (`sprints/sprint-6-plan.md`) is that pilot couples and their helpers use Together and **come back** on later days. At the same time, echoing every vendor email into someone's personal Gmail would defeat the point of having a separate wedding Inbox.

So notifications split into two quiet, targeted kinds:

1. **Action-only emails for everyone:** let someone know when *someone else* assigns them a to-do (or joins their wedding), without pinging personal email for every vendor message.
2. **One quiet weekly summary for the couple only:** once a week, send the couple one short roundup if anything needs attention (unread vendor emails in Together, overdue or upcoming to-dos) — bringing them back without crowding their personal inbox.

## What we're making

Plain, personal-looking emails sent via Resend from `"Together" <noreply@mail.togetherwed.com>` (complete HTML document + plain text, no tracking or images), each with a direct link into Together and a one-click way to turn notifications off:

### 1. Action emails (everyone: couple, planners, helpers)

- **To-do assigned to you:** when `updateTaskAction` assigns a task (`assignee_id` changes to a member other than the person making the edit), email that member with the task title, due date (if set), who assigned it, and a link to `/?section=tasks`.
- **Someone joined the wedding:** when `acceptInviteAction` adds a member, email existing **couple and planners** (excluding the person who joined) with their name, role, and a link to `/?section=team`.
- *(No per-message Inbox arrival emails — vendor mail stays in Together's Inbox.)*

### 2. Weekly summary email (couple only)

- **Vercel Cron** (`vercel.json`, Fridays `0 15 * * 5`, authenticated via `Authorization: Bearer <CRON_SECRET>`) runs `GET /api/cron/weekly-digest`.
- For each non-demo, non-test wedding (skipping `@demo.wedding` and `"Test..."` weddings), checks each **couple** member (`role = 'couple'`) with `email_notifications = true` who hasn't received a digest in the last 6 days (`last_digest_sent_at`).
- Counts:
  - Unread received emails in the Inbox (`direction = 'received'`, `is_read = false`)
  - Overdue open to-dos (`due_date < today`)
  - Open to-dos due in the next 7 days (`today <= due_date <= today + 7d`)
- **Only sends if at least 1 item exists** (never sends an empty "nothing to do" email). Lists the counts + up to 5 top items and a link into Together, then records `last_digest_sent_at = now()`.

### 3. Opt-out & safety

- A simple **"Email notifications"** toggle on **Team** for your own membership (default on).
- A signed one-click **"Turn off email notifications for this wedding"** link at the bottom of every notification email (`/notifications/unsubscribe?token=...`, HMAC-SHA256 signed with a derived server key from `SUPABASE_SERVICE_ROLE_KEY`, no sign-in required).
- Best-effort delivery: notification failures are logged and never break saving a task, accepting an invite, or other members' digests.
- Skips anyone with `email_notifications = false`, anyone without an email, `@demo.wedding` accounts, and addresses known to have bounced in `email_sends` for that wedding.
- Separate from `email_sends` so notifications don't use up the couple's 30/day outbound vendor & invite cap.

### Proposed schema change (needs builder's OK before writing migration)

- Add `members.email_notifications boolean not null default true`.
- Add `members.last_digest_sent_at timestamptz` (readable/writable only by service role via column/RLS, never granted to `authenticated`).
- Add `public.set_email_notifications(_wedding_id uuid, _enabled boolean)` RPC (`security definer`, checks `auth.uid()` belongs to `_wedding_id`, updates only `email_notifications` on their own `members` row) — keeping `members` role-change RLS completely untouched.

### Env var

- Add `CRON_SECRET` to `.env.example` and Vercel (Production, Preview, Development).

## Out of scope

- Per-message Inbox arrival notifications.
- Digests for planners or helpers.
- Notifications for idea comments, budget edits, calendar events, or task completions.
- Per-event granular checkboxes (one on/off switch per wedding is enough for V1).
- SMS / push notifications.

## Definition of done

- [x] Assigning a to-do to another member emails them with the task and a link to Tasks; assigning to yourself sends nothing.
- [x] Accepting an invite emails existing couple & planners (not the new member).
- [x] Receiving a vendor email in the Inbox sends **no** immediate email.
- [x] Calling the weekly digest helper/cron sends one summary email only to `couple` members when there are unread emails or overdue/upcoming tasks, skips empty weddings, and won't double-send within 6 days.
- [x] Clicking the unsubscribe link or toggling off on Team sets `email_notifications = false` and stops further action & digest emails for that member in that wedding.
- [x] A helper/member cannot change their own `role` or `last_digest_sent_at` (`npm run test:db`).
- [x] `./scripts/check.sh`, `npm run test:db`, and `npm run build` pass, with unit tests for templates, digest filtering, cooldown, and signed unsubscribe tokens.
- [x] Shipped: live on `https://togetherwed.com` (with `CRON_SECRET` set in Vercel) and verified end-to-end with a live task-assignment email, digest run, and unsubscribe link. *(2026-12-07 live check below; the digest run is confirmed from the database, not an inbox.)*
- [ ] How we'll know it's used: pilot couples and helpers return to Together via notification links (`npm run usage`).

## Progress

- 2026-12-02: Schema migration `20261202180000_email_notifications.sql` pushed to dev Supabase and `lib/db/types.ts` regenerated.
- 2026-12-02: Implemented action notifications (`notifyTaskAssigned`, `notifyMemberJoined`), Friday couple-only weekly digest cron (`GET /api/cron/weekly-digest`, `0 15 * * 5`), Team toggle (`EmailNotificationsToggle`), and signed one-click `/notifications/unsubscribe`.
- 2026-12-02: Verified `./scripts/check.sh` (38 test files / 281 tests passed; 2 DB/eval files skipped), `npm run test:db` (48/48 passed), and `npm run build` (passed).

- **Live check (2026-12-07, `https://togetherwed.com`, `main` `c9f89d6`, then `00d22f5` for the
  last row):** test wedding "Test Kim & Test Lee", signed in as its couple (builder's `+invite1`);
  the planner is the builder's `+couple2`.
  - Team shows the **Email notifications** card, "On", with **Turn off**: **pass**.
  - Assigning a new to-do to the planner emailed `+couple2`; it arrived in the Gmail inbox, not
    spam: **pass**.
  - Assigning a to-do to yourself sent nothing to `+invite1`: **pass**.
  - The email's **Turn off email notifications** link, clicked signed out, set the planner's
    `email_notifications` to false: **pass**.
  - Friday digest: the cron ran on 2026-12-04 (15:29 UTC) and set `last_digest_sent_at` on
    `couple` members only, skipping the Test weddings: **pass** (database evidence; no digest
    inbox checked).
  - The email's Tasks link, opened signed out: landed on Home after logging in: **fail** on
    `c9f89d6`; fixed in `00d22f5` (follow-up below) and rechecked live: login, then Tasks:
    **pass**.
  - Joined-the-wedding email: **not checked** (needs an invite accepted).
  - **Test data (deleted 2026-12-09 with the wedding, builder's OK):** two to-dos "Live check 008
    (assign to bob)" and "Live check 008 (assign to me)" in Test Kim & Test Lee; the planner's
    notifications there are now off (turn back on from Team as that account if needed).

### Follow-up: email links keep their destination through sign-in (2026-12-07)

Found in the 2026-12-07 live check: a signed-out person who clicks "Open Tasks" in an assignment
email sees the public landing page, and after logging in lands on Home, not Tasks.

- A signed-out visit to a workspace link (`/?section=...`) or any other signed-in page goes to
  `/login?next=<that path>`; plain `/` still shows the landing page.
- After logging in, the person goes to `next` (only a same-site path; anything else falls back
  to Home). An invite link still wins over `next`.
- Already signed in and opening `/login?next=...` goes straight to `next`.
- **Rejected: signing people in from the email link.** Anyone the email is forwarded to would get
  the whole account (guests, budget, inbox); sign-in links are single-use and expire within
  hours, so a Friday digest read on Sunday would fail; and mail scanners that open links first
  would use them up.
- **Done when:** unit tests cover the redirect helper (safe paths, open-redirect attempts,
  plain `/`), `./scripts/check.sh` passes, and on the live site a signed-out click on the email's
  Tasks link reaches Tasks after logging in.

## Ready to confirm

- [x] OK to write and push the migration (`members.email_notifications`, `members.last_digest_sent_at`, and `set_email_notifications` RPC) and add `CRON_SECRET` to `.env.example` + Vercel? *(Approved 2026-12-02; migration pushed; add `CRON_SECRET` in Vercel before or alongside deploy.)*
