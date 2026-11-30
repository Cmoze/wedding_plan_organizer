# Decision 003: First sign-in teaches by doing, in short guided lessons

**Date:** 2026-11-30
**Status:** Active

## Context

Sprint 6 puts 2 pilot couples and their helpers into Together with nobody next to them, and the
sprint goal is that they come back. After setup or an invite, everyone lands on Home with
nothing saying what to do first. In Sprint 4's tests, 3 of 3 helpers couldn't find their own
tasks (005, 006, 007), and a couple stalled on "how do I add a family?" (001).

## Options considered

Three were mocked up in `design/mockups/` and clicked through by the builder on 2026-11-30.

1. **"Getting started" checklist card on Home** (spec 006's first draft): 4–5 linked steps
   that tick themselves off. Pros: small to build, never in the way. Cons: easy to ignore; it
   points at pages but doesn't show how to do anything there.
2. **Feature tour on first sign-in** (`006-first-sign-in-tour.html`): 9–11 screens, each
   lighting up a menu item with a picture of the feature. Pros: shows everything; quick to
   build. Cons: people click Next without reading; knowing where Inbox is doesn't mean
   knowing how to use it; nothing gets set up.
3. **Guided lessons** (`006-guided-lessons.html`): 2–3 short lessons that take you onto the
   real page and wait while you do one real thing (give out a to-do, invite someone, link a
   vendor email). Unfinished lessons stay on Home. Pros: the wedding is actually set up at the
   end; teaches the exact thing helpers failed at in testing. Cons: the most work to build
   (hooks into real screens); covers fewer features.

## Decision

Option 3, guided lessons. Deciding reason: a couple who has invited someone and handed them a
to-do has a reason to come back, and so does the person they invited. That is the Sprint 6
goal. A tour or a card explains the app; lessons get the wedding started.

It keeps option 1's best part: lessons not yet done stay as a "Getting started" card on Home.

## What would change our mind

In the pilot's usage report, if most people stop the first lesson partway or skip it, or if
pilot couples say it felt slow, cut lessons to one step each or fall back to the card.
