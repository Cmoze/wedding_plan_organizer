# Spec 005: Usage tracking for the pilot

**Status:** Shipped 2026-11-30 (commit 9326099).
**Date:** 2026-11-30

## Progress

- **2026-11-30:** migration `20261130000000_usage_visits.sql` applied to the dev project (it
  backs the live site too, so the table already exists there; nothing writes to it until this
  code deploys). Report tests and two new RLS tests pass (`npm run test:db`, 28/28).
- **Changed from the draft:** visits are recorded by a browser component
  (`components/wedding/visit-recorder.tsx`) on the workspace, not in `proxy.ts`. Next 16 hides
  the prefetch header from the proxy, so the proxy would have counted pages nobody opened. The
  component also records a visit when someone comes back to a tab left open.
- **Checked locally (port 3001, demo helper):** signing in and opening sections kept one visit
  and added each section; a menu click adds 1 page view. A full reload in `next dev` adds 2,
  because React runs effects twice in development; production adds 1.
- **Checked on the live site (2026-11-30, builder's account, Maya & Jordan):** loading Tasks,
  then clicking Guests, made one visit with 2 page views and both sections, America/Denver, no
  console errors. A full load counts once in production, as expected.
- **Live check (2026-12-07, `https://togetherwed.com`, `main` `c9f89d6`, test wedding "Test Kim &
  Test Lee", couple role):** opening Home, then Tasks by an in-app link, made one visit with 2 page
  views and sections `home`, `tasks`, America/Denver; the report went from 2 visits / 16 pages to
  3 / 18; no console errors: **pass**. Came back on a later day: **pass** from real data (the first
  pilot couple's sign-up 2026-12-05 and a visit 2026-12-07), not simulated.
- **Report:** `npm run usage` already lists 10 non-internal people (Sprint 4–5 testers and
  hackathon weddings) at 0 visits. Use `--since <pilot start>` to see only pilot sign-ups.

## Problem

Sprint 6's goal is that 2 pilot couples, each with a helper, use Together and come back before
the sprint ends. Today there is no way to see that. The `activity` table records edits (a task
added, a guest updated), but not someone who opens the app, reads the checklist, and leaves.
Supabase's `last_sign_in_at` doesn't help either: sign-ins last for weeks, so a couple who
comes back every day may never sign in again.

So "came back" has to mean "visited again," not "typed their password again." That's what the
Sprint 6 plan's "sign in again at a different time" was trying to measure.

## What we're making

1. **Visits.** A new table, `usage_visits`, with one row per visit: who, which wedding, when it
   started, when it was last seen, how many pages they opened, and which sections (home, tasks,
   guests, ...). A visit ends after 30 minutes with no page loads; the next page load starts a
   new one. Nothing about what's on the page is stored.
2. **Recording.** A small browser component on the workspace calls a database function,
   `record_visit(wedding_id, section, time_zone)`, when a section opens and when the tab comes
   back into view. The page never waits for it. The function
   uses the signed-in user's id, keeps the wedding only if they belong to it, and either
   extends their latest visit or starts a new one.
3. **Who can read it.** Row level security on, with no policies: nobody reads or writes the
   table through the app. Only `record_visit` writes, and only the service-role key reads.
4. **The report.** `npm run usage` prints one line per person: wedding, role, signed up, visits,
   days with a visit, last seen, and **came back** (yes if they had a visit that started on a
   later day than their sign-up, in the time zone of their first visit). It also counts each person's edits
   from `activity`. Demo accounts (`@demo.wedding`), test weddings (a name starting "Test"), and the
   builder's own account are left out by default (`--all` shows them); `--since YYYY-MM-DD`
   keeps only people who signed up on or after that day.

## Out of scope

- Third-party analytics (PostHog, Vercel Analytics, Google Analytics). Rejected: they count
  anonymous page views, not "this couple's helper came back," they add a dependency and a
  cookie banner, and they'd send pilot couples' usage to another company.
- A usage page in the app. The script is enough for 2 couples. Add a page if the pilot grows.
- Tracking signed-out pages (the landing page, `/about`, RSVP links) or clicks within a page.
- Email notifications or nudges based on usage (separate Sprint 6 item).

## Definition of done

- [x] Migration adds `usage_visits` and `record_visit`; types regenerated.
- [x] Opening the live site signed in adds a visit; moving between sections within 30 minutes
      updates that same visit (page count and sections), not a new one.
- [x] A signed-in user can't read or write `usage_visits` directly (checked in `npm run test:db`).
- [x] Page loads are no slower: the page doesn't wait for the write.
- [x] `npm run usage` shows visits (checked with `--all`: demo helper locally, builder's account
      on the live site).
- [x] Shipped before the first pilot couple signs up, so every pilot visit is counted. *(Live
      2026-11-30; first pilot couple signed up 2026-12-05 and their first visit is recorded.)*
- [ ] How we'll know it's used: the builder runs `npm run usage` at the end of each pilot day.

## Open questions

- Tell pilot couples up front that Together records when they visit and which sections they
  open (not what they type). One line when inviting them is probably enough.
