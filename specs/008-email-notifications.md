# Spec 008: Email notifications

**Status:** Draft (awaiting confirmation of scope and schema before building)
**Date:** 2026-12-02

## Problem

Sprint 6's goal (`sprints/sprint-6-plan.md`) is that pilot couples and their helpers use Together and **come back** on later days. Today, nothing reaches out to bring them back:

- When a vendor emails the wedding inbox (or replies to an email Together sent), nobody gets notified unless they happen to open Together and check Inbox.
- When the couple assigns a to-do to a parent, friend, or planner, that helper never finds out until someone texts them.
- When an invited helper or partner accepts their invite and joins, the couple doesn't get a heads-up.

## What we're making

Plain, personal-looking email notifications sent via Resend from `"Together" <noreply@mail.togetherwed.com>` (complete HTML document + plain text, no tracking or images), each with a clear link straight into the wedding and a one-click way to turn notifications off:

1. **New email or reply in the Inbox:** when `app/api/inbound-email/route.ts` saves an inbound email, notify the wedding's **couple and planners** (not helpers, to keep noise down). Includes sender, subject, and a link to `/?section=inbox&email=<id>`.
2. **To-do assigned to you:** when `updateTaskAction` assigns a to-do (`assignee_id` changes to a different member who isn't the actor), notify that **member**. Includes the task title, due date (if set), who assigned it, and a link to `/?section=tasks`.
3. **Someone joined the wedding:** when `acceptInviteAction` adds a new member, notify the existing **couple and planners** (excluding the person who joined). Includes their name, role, and a link to `/?section=team`.
4. **Opt-out & preferences:**
   - A simple **"Email notifications"** toggle for your own membership on **Team** (default on).
   - A signed one-click **"Turn off email notifications for this wedding"** link at the bottom of every notification email (`/notifications/unsubscribe?token=...`, no login required, HMAC-signed with a server secret) that sets `email_notifications = false` for that member.

### Best-effort delivery & safety

- Notifications never block or fail the primary action (if Resend errors, log it and return success for the task/invite/webhook).
- Skip anyone with `email_notifications = false`, anyone without an email on their auth user, and (for the wedding) any address known to have bounced in `email_sends`.
- Keep notification sends separate from `email_sends` (so a busy day of vendor mail doesn't eat into the couple's 30/day outbound vendor & invite cap), with a short per-recipient/per-event cooldown or rate limit so rapid edits don't spam.

### Proposed schema change (needs builder's OK before writing migration)

- Add `members.email_notifications boolean not null default true`.
- Update RLS on `public.members`: allow a member to update **only** `email_notifications` on their own row (`user_id = auth.uid()`), without letting them change `role`, `wedding_id`, or `user_id` (enforced via column-level `grant update (email_notifications) on public.members to authenticated` + policy, or a small `set_email_notifications(_wedding_id uuid, _enabled boolean)` RPC so `members` update grants stay untouched). Using a dedicated `set_email_notifications` RPC (mirroring `record_visit` / `mark_lesson_done`) keeps `members` role-change RLS completely untouched!

## Out of scope

- Daily/weekly scheduled digest emails or overdue-task cron jobs.
- Notifications for idea comments, budget edits, calendar events, or task completions.
- Per-event granular checkboxes (one on/off switch per wedding is enough for V1).
- SMS / push notifications.

## Definition of done

- [ ] Assigning a to-do to another member emails them with the task and a working link to Tasks; assigning to yourself sends nothing.
- [ ] Accepting an invite emails existing couple & planners (not the new member).
- [ ] Receiving a vendor email in the Inbox emails couple & planners (not helpers) with a link to that email.
- [ ] Clicking the unsubscribe link or toggling off on Team sets `email_notifications = false` and stops further emails for that member in that wedding.
- [ ] A helper/member cannot change their own `role` via the preference update (`npm run test:db`).
- [ ] `./scripts/check.sh`, `npm run test:db`, and `npm run build` pass, with unit tests for templates, recipient filtering, and signed unsubscribe tokens.
- [ ] Shipped: live on `https://togetherwed.com` and verified end-to-end with at least one live notification email + unsubscribe check.
- [ ] How we'll know it's used: pilot members return to Together via notification links (`npm run usage` shows return visits).

## Open questions (confirm before building)

1. **Events for V1:** Do these three triggers (**Inbox email/reply arrived**, **To-do assigned**, **Someone joined**) cover what we want for the pilot?
2. **Unsubscribe / preference mechanism:** OK with `members.email_notifications` (default `true`) + a `set_email_notifications` RPC + a signed one-click unsubscribe link (using an existing server key or `NOTIFICATION_UNSUBSCRIBE_SECRET` env var)?
3. **Who gets Inbox alerts:** Couple and planners only (not helpers), or everyone in the wedding?
