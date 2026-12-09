# Spec 006: Guided first steps

**Status:** In progress. Phase 1 built 2026-11-30 (commit 342cfd8). The Getting started card
and 10-step Quick tour were observed on the live site at `https://togetherwed.com` on
2026-12-02 (`main` `9204416`). The builder reports that first-use steps appeared after
creating a new account and wedding earlier this week. Other acceptance criteria remain
unchecked; see the live check below.
**Date:** 2026-11-30

## Progress

- **2026-11-30, built:** migration `20261130120000_getting_started.sql` (applied to the dev
  project), lessons as data in `lib/getting-started.ts`, the coach, welcome card and Home card
  in `components/wedding/getting-started.tsx`, `data-tour` hooks in Tasks, the invite form and
  Piper. `npm run usage` has a Lessons column. `check.sh` passes; `npm run test:db` 29/29
  (two new checks: own row only).
- **Checked locally (port 3002, demo helper Sam):** welcome card → Tasks with "Assigned to me"
  lit → the list switched to Sam's to-dos → checking one off (through the app's own confirm
  dialog) moved on only after the save → Piper answered a starter question with no change
  offered, so "Yes, do it" was skipped → Home's card ticked off each lesson and went away.
- **Changed from the draft:**
  - "Do it for me" is **Skip this step**: the coach can't save real changes for someone.
  - Helpers' "leave a note" step is out: helpers have no way to add notes to a task yet.
  - The coach shows "Step 2", not "Step 2 of 3": some steps only appear depending on the page.
- **Added 2026-11-30, Quick tour (builder: "a little lost once the walkthrough ends"):** a
  look at every part of the app with Next and Back, nothing to do. It lights up each menu item
  (or "More", or the phone's menu button, with a line saying where to find it) plus Piper.
  Offered on the walkthrough's last screen ("Take a quick look around") and any time from a
  **Quick tour** button in the header. Not counted in Lessons. Checked locally on desktop: all
  10 steps run and it closes on Done.
- **Fixed 2026-11-30 (builder: "the More section seems janky, it highlights blank space"):**
  Chrome gives links inside a closed `<details>` a size even though nothing is drawn, so the
  tour lit up empty space. It now checks real visibility, **unfolds More (and the phone menu)**
  to show the actual link with "You'll find it under More in the menu", folds them back
  afterward, and puts the card beside sidebar items instead of over them. Checked on desktop
  and at 375 px.
- **Couple lessons, run by the builder (test account "Pilot", wedding "Pilot & Smith"):** both
  finished (2/2). Invite saved; one to-do, assigned to themselves, left open (the check-off step
  was skipped). Phone layout checked with the Quick tour at 375 px.
- **Live check (2026-12-02, `https://togetherwed.com`, `main` `9204416`):** in the designated
  test wedding `ctest-dtest`, Home showed the Getting started card at 0 of 2 done with Invite
  and Checklist lessons. The Quick tour opened, displayed all 10 steps, expanded More to show
  its links at step 6, and closed on Done; the Getting started card remained at 0 of 2. The
  Home target was visible beside the tour card in the desktop screenshot. No tasks or
  invitations were changed. **Pass:** live card presence and
  Quick tour sequence. **Fail:** starting **Start your checklist** from Home and pressing
  **Stop** left the app on Tasks instead of returning Home. Reloading remained on Tasks, so
  the unstarted lesson card on Home after reload was not confirmed. **Not checked:** console
  errors, 375 px layout, welcome-card once-only behavior, saved lesson actions, helper/Piper
  lesson, Hide for now across devices, and the `npm run usage` Lessons column.
- **Builder-reported live check (earlier this week, recorded 2026-12-02):** creating a new
  account and wedding displayed the guided first steps. Counted as a pass at the builder's
  request; it was not repeated in this session.
- **Stop fix and local recheck (2026-12-02, `wt/live-check-006`):** Stop clears the active
  lesson and navigates Home; Quick tour Stop closes in place. On the production build at
  `http://localhost:3006` in the designated test wedding: starting Checklist and stopping
  both before and after Tasks finished loading returned to `/?section=home`; reloading
  showed no coach and both unfinished lessons with Start buttons at 0 of 2. Quick tour Stop
  from Tasks stayed on Tasks across reload; returning Home still showed 0 of 2. No tasks or
  invitations were changed; no browser console errors were captured. `./scripts/check.sh`
  passed (281 tests; 74 skipped), and `npm run build` passed. These results are local;
  see the production verification below for the deployed result.
- **Stop fix deployed and verified (2026-12-02, `607c7bd`):** Vercel reported Ready for
  `togetherwedding-6n6ijmdss-cmoze.vercel.app`, aliased to `https://togetherwed.com`.
  In the designated test wedding, Checklist Start opened Tasks; Stop returned to
  `/?section=home`. Reload kept both lessons available at 0 of 2 with no coach resumed.
  Quick tour Stop from Tasks stayed on Tasks after reload; Home still showed 0 of 2.
  No browser console errors were captured and no tasks or invitations were changed.
  **Pass:** Stop navigation, unfinished lesson persistence after reload, and tour closing
  in place. This resolves the Stop failure above; other untested criteria remain open.
- **Next (2026-12-02):** complete the remaining helper/couple,
  responsive, cross-device and Lessons-report checks on safe test fixtures. The Inbox lesson
  remains Phase 2; Spec 004's new-domain inbox is now live.

## Test data to clean up

- Demo wedding (Maya & Jordan): Sam's "Reserve hotel room blocks for guests" was checked off and
  reopened; it's now **To do**, was **In progress**. Sam's `getting_started` row says both
  lessons are done, so the demo helper won't see the welcome card again until it's deleted
  (agents were blocked from deleting it).
- **Deleted 2026-12-09:** test account "Pilot" and wedding **"Pilot & Smith"**, with its
  pending `email.com` invite. Was: test account "Pilot" and wedding **"Pilot & Smith"** (to-do "Schedule Temple"). The wedding
  name doesn't start with "Test", so `npm run usage` counts it as a pilot person until it's
  deleted.
- A pending invite to an `email.com` address (an "aunt.linda" test address) in "Pilot &
  Smith": `email.com` is a real provider, so the address could be a stranger's. Invites now
  send themselves (spec 004, live 2026-12-01), but a pending one is only emailed if someone
  taps Send again; cancel it.
**Decision:** `decisions/003-guided-lessons-for-first-sign-in.md`
**Mockup:** `design/mockups/006-guided-lessons.html` (open from a local server, for example
`python3 -m http.server` in the repo root, so Piper's picture loads)

## Problem

Sprint 6's pilot puts 2 new couples and their helpers into Together with nobody sitting next to
them. After setup or an invite, everyone lands on Home with nothing saying what to do first.

- **Helpers can't find their own tasks** (severity 3, 3 of 3 remote sessions: 005, 006, 007).
  Each went to Tasks and scanned the whole list for their name. Nobody found Home's "My tasks"
  card or the "Assigned to me" filter.
- **A couple stalled adding a family** (001: "wait, how do I add a family?").
- A couple who skips the to-do picker has an empty checklist and nothing prompting them back.

If pilot couples don't get through the first few minutes, they won't come back, and the
sprint goal fails for a reason the usage report can't explain.

## What we're making

Short lessons that take you onto a real page, light up one control, and wait while you use it.
What you do is real: your own checklist, a real invite.

### First sign-in

The first time someone opens a wedding, a welcome card lists their lessons with how long each
takes. "Let's start" begins the first; "I'll look around first" closes it. Either way, any
lesson not done stays in a **Getting started** card at the top of Home, with Start buttons.
The card has "Hide for now," and disappears once every lesson is done.

### Lessons for the couple and planners

Order changed from the mockup: **invite first**, because a to-do can be given to someone who's
been invited but hasn't joined (pending assignee), and a new couple is usually alone.

1. **Invite someone helping you** (Team): Invite someone → their email (typed by them, never
   filled in) → pick a role (one-line explanation each) → Send.
2. **Start your checklist** (Tasks): if the checklist is empty, Browse suggestions → pick a few
   → Add. Then give one to someone (the person just invited is in the list) → check one off.
   If they already picked to-dos at setup, it starts at "give one to someone."
3. **Set up your wedding inbox** (Inbox): copy the address → forward a vendor email → open it →
   link it to a to-do. **Phase 2:** ships after spec 004 step 2 moves the inbox to
   `mail.togetherwed.com`, so we don't teach an address that's about to change.

### Lessons for helpers

1. **Find what's yours** (Tasks): tap "Assigned to me" → check one off → leave a note on one.
   If nothing is assigned to them yet, the lesson says so and shows where their tasks will be,
   then ends.
2. **Ask Piper** (Home): open Piper → tap a suggested question ("What do I need to do this
   month?") → if Piper offers a change, tap "Yes, do it." If it doesn't, the lesson ends after
   the answer.

### How each step behaves

- The page dims except the lit-up control; the coach card sits beside it, never on top of what
  it points at. Clicking elsewhere gives the card a small shake.
- The step moves on when the thing actually happens (the invite is sent, the to-do is checked),
  not on the click alone, so a failed save doesn't skip ahead.
- Every step has "Do it for me" (or "I'll do it later" for steps outside Together, like
  forwarding an email) and "Stop." Stopping returns to Home with the lesson still unfinished.
- After each lesson: "Nice work," what they did, and "Keep going" to the next lesson.
- **Phones (375 px):** the coach card becomes a sheet at the bottom of the screen; the lit-up
  control scrolls into view above it.
- Copy follows the voice note: plain, warm, short.

### What's stored

A new table, `getting_started` (migration needs the builder's OK): one row per person per
wedding with `welcomed_at`, `hidden_at`, and `done` (the lessons finished). Row level security:
each person reads and writes only their own row. Lesson state while in progress lives in the
browser only.

## Out of scope

- The feature tour and the checklist-only card (decision 003).
- Lessons for Guests, Budget, Calendar, Ideas, Registry. Add one if the pilot shows people stuck
  there; Guests ("add a family") is the likeliest next.
- Changing the setup form or the to-do picker themselves.
- Emails nudging people to finish (Sprint 6's email notifications item).
- A practice or demo copy of the wedding. Everything happens in their real wedding.

## Definition of done

- [ ] A new couple (test account) sees the welcome card, finishes Invite and Checklist, and the
      invite and to-dos are really there afterward; the to-do they gave out shows the invited
      person.
- [ ] A new helper (test invite) finishes "Find what's yours": "Assigned to me" shows their
      tasks, the checked one is done for the couple too, and the note is on the task.
- [ ] Stopping mid-lesson, then reloading, shows the lesson unstarted in Getting started on Home.
- [ ] The welcome card shows once per person per wedding; "Hide for now" sticks across devices.
- [ ] Works at 375 px and on desktop; no step's card covers its own target.
- [ ] Live before the first pilot couple signs up.
- [ ] How we'll know it's used: `npm run usage` gets a "Lessons" column (done of total) from
      `getting_started`, so each pilot person shows how far they got.
- [ ] Phase 2: the inbox lesson, after spec 004 step 2.

## Open questions

- Should "Do it for me" on the invite step exist at all? It can't invite a real person. Draft
  answer: on that step it's "I'll do it later" instead.
- Is "Keep going" right, or should the next lesson start on its own? The builder can decide
  after trying the build.
