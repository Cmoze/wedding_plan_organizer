# Spec 010: Change the wedding date

**Status:** Shipped 2026-12-08 (`c4990e0`, `0b8dcc2`). Pilot couple 2 changed their own date
from Home to a future date on 2026-12-08.
**Date:** 2026-12-07

## Problem

A pilot couple (pilot couple 2) picked a wedding date on the "Start your wedding" form, and the
form took a date that had already passed. Once a wedding exists, nothing in Together lets anyone
change its date. So their Home page counts "days since your day," Piper and the Friday digest
work from the wrong date, and the only fix is a database edit by the builder. Dates move for
lots of couples (venues, guesses that firm up), so this isn't a one-off.

## What we're making

1. **No past dates on the start form.** The wedding date field on "Start your wedding" won't
   take a day before today (in the person's own time zone). The server checks too.
2. **Change the date from Home.** For the couple and planners, the date under the wedding
   name on Home gets a **Change date** button (or **Add date** when there's none). It opens a
   small form in place: a date picker, **Save**, and **Cancel**. Clearing the picker and saving
   removes the date ("Choose your wedding date when you're ready" comes back). A past date
   shows "Pick today or a later date." and isn't saved. After saving, Home, the header, the
   countdown, Calendar and Piper all use the new date.
3. Helpers see the date as before, with no button. The database already only lets the couple
   and planners update a wedding (RLS "editors can update").

## Out of scope

- Changing names, budget or guest count after sign-up (a wider "wedding settings" page).
- Notifying the team that the date changed.
- Moving task due dates when the wedding date moves.

## Acceptance criteria

- **AC1:** The start form's date field has `min` set to today in the viewer's zone, and
  `createWeddingAction` rejects a past date with "Pick today or a later date."
- **AC2:** On Home, a couple or planner sees **Change date** (or **Add date**); a helper doesn't.
- **AC3:** Saving a new date updates Home's date and countdown without a full page reload.
- **AC4:** Saving an empty date clears it; saving a past date shows the error and changes nothing.
- **AC5:** The form is keyboard-usable: the button and picker have labels, Escape or **Cancel**
  closes it, and errors are announced (`role="alert"`).
- **AC6:** Unit tests cover the date check; `./scripts/check.sh` passes.

## Definition of done

- [x] AC1–AC6 pass locally (2026-12-08: browser check on localhost as a helper and as an
      editor on the test wedding "Test Kim & Test Lee", date put back to 2027-01-30 after).
- [x] Shipped: live on https://togetherwed.com, and pilot couple 2's date is correct (they
      changed it themselves on 2026-12-08).
- [ ] Pilot couple 2 confirms they could change it (or that it's right now).
