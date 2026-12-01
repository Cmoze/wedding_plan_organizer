# Test plan: 004 inbox sending (steps 2 and 3)

**Spec:** `specs/004-inbox-sending.md`, "Steps 2 and 3" (AC1 to AC27).
**Design doc:** `design/004-inbox-sending.md` (T1 done 2026-11-30; folded in below under
"Design states", with section numbers).
**Task file:** `docs/tasks/004-inbox-sending.md` (T2 writes this plan, T9 runs it).
**Owner:** QA. **Status:** written 2026-11-30. Slice 1 (d84838c) and slices 2 and 3 (c670984)
have their automated tests run: all pass (see the Result column). Not run yet, and why:
- `npm run test:db` (D1 to D11, C2): the `email_sends` migration isn't applied yet.
- Browser checks (M, DS): Team queries `email_sends`, so the page errors until the
  migration is applied; they also need the builder to sign in.
- Real-email checks (E): need the migration and the Vercel variables. AC1 to AC3, AC13, AC23
  and AC24 also wait for landing.
- Review comment R6 (after an offline error the email box is marked invalid and gets focus):
  the Developer fixed it in 16f9e82 and the Reviewer is rechecking it. Not filed as a bug. DS11 and
  X16 check it once a build with the fix is approved.

## Rules for this test run

These come from the spec and the main session. Every tester follows them.

1. **Real sends go to two places only:** the builder's test inbox (the main session gives
   the exact addresses at test time; they are never written into this file or any other
   file), and Resend's test addresses: `delivered@resend.dev`, `bounced@resend.dev`,
   `complained@resend.dev`.
2. **Never tap Send again on an invite that was pending before this run**, in any wedding.
   In the demo wedding (Maya & Jordan) and pilot weddings, don't tap Send again or Invite at
   all: those addresses may belong to strangers.
3. **Never write a real person's email address into any file.** Bug reports say "the
   builder's test inbox" instead.
4. **Live sends only in the test wedding** ("Test Alex & Test Riley"). Check the header's
   wedding name before every send; the browser pane is shared.
5. **Agents never type passwords.** Ask the builder to sign in (as the couple, as a planner,
   as a helper, and as the invitee for AC12).
6. **Automated tests never call the real Resend API.** Unit tests and `npm run test:db` use a
   fake sender. A `test:db` run in the demo wedding that reached Resend would email whatever
   address an invite holds. Before T9, QA checks the code for this (search the test files for
   the real send function, and run `test:db` with `RESEND_API_KEY` unset to prove nothing
   needs it).
7. **Watch Resend's free limit** (100 sends a day across all weddings). The whole live run
   should need about 15 real sends. The daily cap (AC20) is never tested with real sends.
8. **Spam pause (AC24) is tested last**, in the test wedding only, and the builder clears it
   in the Supabase dashboard afterwards.
9. **Leftovers:** every invite, member, and `email_sends` row the run creates is listed in
   the spec's "Test data to clean up" section (via the PM) if it can't be removed.

## When each test can run

- **Unit tests (U) and `test:db` (D):** once the Developer's slice is approved (T6, T7, T8).
  Run with `./scripts/check.sh` and `npm run db:seed -- --reset && npm run test:db`.
- **Browser checks (M):** on the reviewed commit, on a local server in the worktree
  (`npm run dev -- -p 3001`), in the test wedding. Local uses the shared dev database.
- **Real-inbox checks (E):** need a deployment where Resend's webhooks reach the new code.
  Resend's receiving and bounce/complaint webhooks point at the live site, so **AC1, AC2,
  AC3, AC13, AC23 and AC24's end-to-end checks can't run on a local server**. Outbound
  sends (AC10, AC11, AC12, AC14) can run locally, since sending doesn't need a webhook.
  **Decided by the human 2026-11-30 (option b; spec, Open questions for steps 2 and 3):**
  1. QA passes the other 21 ACs on the reviewed build, and the Reviewer approves every slice.
  2. With the human's OK, the main session lands the work.
  3. QA runs AC1, AC2, AC3, AC13, AC23 and AC24 on the live site straight away (the tests
     marked "after land": E1, E2, E3, E10, E12, E13, plus the E4 and X25 live checks).
  4. The PM signs off once, only after all 27 pass. A failure there is a `B` row, and its fix
     goes back through the Reviewer before it lands again.

## Test data

- **Test wedding:** "Test Alex & Test Riley" (account "Test Parent (QA)", builder signs in).
  Its `email_slug` is read from the Inbox page at test time.
- **Roles needed in the test wedding:** couple, planner, helper. If it has no planner or
  helper member, the builder invites one of the builder's test inbox addresses with that
  role first (this run's own invite, so Send again on it is allowed).
- **Couple names for AC14:** temporarily rename the test wedding's partners to
  `Test O'Brien`, `Test José`, and `Test Sam "Sammy"`, one at a time, then restore them.
- **Addresses used in typed input:** `delivered@resend.dev`, `bounced@resend.dev`,
  `complained@resend.dev`, the builder's test inbox, and made-up invalid strings below. No
  other real addresses.
- **Invalid addresses (AC21):** `not-an-email`, `a@b`, `@example.test`, `a b@example.test`,
  `a@@example.test`, an empty string, a 255-character address.

## Tests by acceptance criterion

Legend: **U** unit test (Vitest, runs in `check.sh`), **D** `npm run test:db`, **M** manual
in the browser, **E** a real email to or from a real inbox. Result column is filled in at T9.

### Step 2: inbox on both domains

| ID | AC | Type | Steps and data | Expected | Result |
|----|----|------|----------------|----------|--------|
| U1 | AC1 | U | `findInboxAddress(["test-slug@mail.togetherwed.com"], <both domains>)` | `{ slug: "test-slug", address: "test-slug@mail.togetherwed.com" }` |Pass, d84838c (address.test "matches the new domain"; route test "saves mail sent to the new domain") |
| U2 | AC2 | U | Same with `test-slug@<old>.resend.app` | Slug `test-slug`, address on the old domain |Pass, d84838c ("still matches the old domain"; route "…old domain") |
| U3 | AC3 | U | `test-slug+venue@` on each domain; also `"Name" <Test-Slug+Venue@MAIL.TogetherWed.com>` | Slug `test-slug` both times; case doesn't matter |Pass, d84838c (+tag on either domain; `Maya-Jordan@Mail.TogetherWed.com`) |
| U4 | AC4 | U | Recipients only on `other.test`; on `evil-mail.togetherwed.com`; on `mail.togetherwed.com.attacker.test`; on `togetherwed.com` (no `mail.`); empty list | `null` each time |Pass, d84838c ("ignores other domains, including look-alikes", empty list) |
| U5 | AC4 | U | Route test: signed `email.received` event to an unknown slug on each domain, and to another domain (DB and Resend mocked) | Status 200, nothing saved, `getReceivedEmail` not called |Pass, d84838c (route: unknown slug on each domain and another domain answer 200, `getReceivedEmail` and save not called) |
| U6 | AC5 | U | One event with To the new address and CC the old address of the same wedding | Saved once |Pass, d84838c ("saves once when one delivery lists the wedding on both domains") |
| U7 | AC5 | U | **Two** events with different Resend `email_id`s but the same `Message-ID`, one per domain (Resend may fire one event per receiving domain) | Saved once; `emails.message_id` holds the Message-ID (slice 2's migration) |Pass, d84838c, mocked DB ("drops a second delivery … to the other domain", "saves the Message-ID and finds a second delivery by it", clash on the index counts as a duplicate). Real column waits on the migration |
| U7b | AC5 | U | Two events with different Message-IDs but the same sender, subject and body, a minute apart, same wedding | **Both** saved (spec change 2026-11-30: matching is by Message-ID only, not content) |Pass, d84838c ("keeps the same text sent again as a new email (different Message-ID)") |
| U7c | AC5 | U | Same Message-ID arriving for two different weddings | Saved once in each wedding |Pass, d84838c (the Message-ID lookup filters on `wedding_id`) |
| U7d | AC5 | U | Fallback, no Message-ID: two events, same wedding, same sender, subject, body and attachment names, 1 minute apart | Second one skipped as a copy |Pass, d84838c ("finds a stored copy with the same content and attachments") |
| U7e | AC5 | U | Fallback: two no-Message-ID emails with **empty subject and empty body** (phone photos), same sender, seconds apart, with the same and with different attachments | Both kept every time (R1's fix: an empty email is never a copy) |Pass, d84838c ("never treats an email with no subject and no text as a copy, even with the same file name") |
| U7f | AC5 | U | Fallback: same sender, subject and body, no Message-ID, but different attachment names (or one with an attachment, one without) | Both kept |Pass, d84838c ("keeps a resend with a different attachment", "keeps an email whose attachment differs") |
| U7g | AC5 | U | Fallback: same as U7d but about 3 minutes apart (just outside the ~2-minute window); also right at the window's edge | Outside: both kept. Edge: record which side the code puts it on |Pass, d84838c. Edge: exactly 2:00 apart counts as a copy, 2:01 is kept |
| U7h | AC5 | U | One email with a Message-ID, one without, same text | Content fallback isn't applied across them unless the code says so; record and check with the Developer |Pass, d84838c: with a Message-ID, content isn't compared, so both are kept |
| U8 | AC4 | U | Route with the domain variable(s) unset | 500 "Not configured" (Resend retries), logged; same as today |Pass, d84838c ("answers 500 when no inbox domain is set"; also "keeps working with only the old single-domain setup") |
| E1 | AC1 | E, after land | From the builder's test inbox, email `<slug>@mail.togetherwed.com` with subject `QA AC1 <time>` and a two-line body | Shows in the test wedding's Inbox on the live site within a minute, with the sender, subject and body | |
| E2 | AC2 | E, after land | Same to `<slug>@<old resend.app domain>`, subject `QA AC2 <time>` | Shows in the same Inbox | |
| E3 | AC3 | E, after land | Send to `<slug>+venue@` on each domain | Both show in the same Inbox | |
| E4 | AC5 | E, after land (extra; AC5 passes on U6 to U7c before landing) | One email To the new address, CC the old one | One row in the Inbox, not two | |
| M1 | AC6 | M | Open Inbox in the test wedding | Shows `<slug>@mail.togetherwed.com`. Copy button: paste into the Team email field (don't submit) shows the same address | |
| M2 | AC6 | M | Search the built pages and code: `grep -rn "resend.app" app components lib` and view Home, Inbox, Team, Settings, `/about`, getting-started lessons, Piper's inbox replies ("what's our inbox address?") | No `resend.app` shown anywhere a user sees; only env/config and tests mention it |Code part passes, d84838c: the only place the address is shown (`components/wedding/sections/inbox.tsx`) uses `weddingInboxAddress`, which uses the shown domain only; `resend.app` appears only in a comment in `lib/email/domains.ts`. Page views not run yet |

### Who can send invites

| ID | AC | Type | Steps and data | Expected | Result |
|----|----|------|----------------|----------|--------|
| M3 | AC7 | M | Signed in as the couple, then a planner, open Team | Invite form shows; pending invites created in this run show Send again and Copy link | |
| M4 | AC7 | M | Signed in as a helper, open Team | "Want to bring someone in?" card; no Invite form, Send again or Copy link anywhere on the page | |
| D1 | AC8 | D | Helper calls the create-and-send path for a helper invite (fake sender) | Refused; no `invites` row, no `email_sends` row, fake sender not called | |
| D2 | AC8 | D | Planner calls it with role `couple` in the demo wedding (which has a couple) | Refused; nothing saved; fake sender not called | |
| D3 | AC8 | D | Send again on a demo-wedding invite created by this test, called as helper, as outsider, and as a planner of a **different** wedding (invite id from another wedding) | Refused each time; no `email_sends` row; fake sender not called | |
| D4 | AC8 | D | Couple and planner call Send again on this test's own invite (fake sender) | Allowed; one `email_sends` row each with `sent_by` = the caller | |
| D5 | AC8, data rules | D | Direct table access: helper and outsider `select` from `email_sends`; couple and planner insert a row with `sent_by` = someone else; couple and planner `update` and `delete` a row | Helper/outsider read nothing; all those writes refused | |
| D6 | AC8 | D | Signed-out (anon) client calls the send path and reads `email_sends` | Refused, reads nothing | |
| M5 | AC8 | M | As a helper, post the invite form's action directly (copy the request from a couple session in devtools, or a small script with the helper's session) | Server refuses with an error; nothing appears on Team | |

### Sending (success)

| ID | AC | Type | Steps and data | Expected | Result |
|----|----|------|----------------|----------|--------|
| M6 | AC9 | M | Couple, Team: email `delivered@resend.dev`, role Helper, tap Invite | Button shows a working state and is disabled; no email app opens, URL stays on Team; then the sent confirmation | |
| M7 | AC9 | M | Same, but double-click Invite fast, and press Enter twice fast; devtools "Slow 3G" | One invite row and one `email_sends` row, not two | |
| U9 | AC10 | U | Build the invite email for inviter "Test Planner", role planner, token `tok123`, expiry 2026-12-14, origin `https://togetherwedding.vercel.app` | From is `"<couple names>" <slug@mail.togetherwed.com>` regardless of inviter; text and HTML name the inviter, the role label and its `youCan`, contain `https://togetherwedding.vercel.app/invite/tok123` as-is, the invited address, the expiry date; HTML has no `<img>` and no tracking pixel |Pass, c670984 (invite-email.test: helper invite word for word from the design, planner, couple; HTML has the full link as its text and no images; send-invite.test: From is the couple's names at the wedding address) |
| U10 | AC10 | U | Inviter name `<b>Test</b><script>x</script>` and wedding names with `<`/`&` | HTML escapes them (no live tags in the HTML part); text part shows them as typed |Pass, c670984 ("escapes names in the HTML") |
| E5 | AC10 | E | Couple invites the builder's test inbox as Helper | Arrives from `"Test Alex & Test Riley" <slug@mail.togetherwed.com>` (or the wedding's couple names); body matches U9; link opens `/invite/<token>` on the site, not a `resend` redirect (hover or "Show original"); no images | |
| E6 | AC10 | E | A planner of the test wedding invites the builder's test inbox (second address, or after canceling E5's invite) | From is still the couple's names, body names the planner as the inviter | |
| E7 | AC11 | E | On E5's email in Gmail, "Show original" | SPF, DKIM, DMARC all PASS; not in spam. Record which tab (Primary, Updates, other); the tab is not pass/fail | |
| E8 | AC12 | E, M | Builder opens E5's link signed out, signs up (or logs in) with the invited address | Joins the test wedding as Helper; Team shows them as a member; the invite leaves "Waiting to join" | |
| E9 | AC12 | E, M | Open the same link again after joining, and from a different signed-in account | Existing behavior: "already joined" / "only the invited email can accept" | |
| E10 | AC13 | E, after land | From the builder's test inbox, hit Reply on E5's email, subject unchanged, body `QA AC13 reply` | Appears in the test wedding's Inbox with the builder's test inbox as the sender | |
| U11 | AC14 | U | From header for names `Test O'Brien & Test Riley`, `Test José & Test Riley`, `Test Sam "Sammy" & Test Riley`, a name with a backslash, a name with `\r\n Bcc: x@example.test`, an empty name | Valid header each time: quotes and backslashes escaped, non-ASCII kept (or RFC 2047 encoded), CR/LF removed so no header injection, empty name falls back to a sensible default (e.g. the wedding title or "Together") |Pass, c670984 (from-header.test: quotes, apostrophes and accents kept, quotes and backslashes escaped, line breaks removed, falls back to the bare address with no name) |
| E11 | AC14 | E | Rename the test wedding's partners per "Test data" (one at a time), invite `delivered@resend.dev`, then once to the builder's test inbox with `Test José` and `Test O'Brien` | Each send succeeds (Resend dashboard shows delivered); in the test inbox the From name shows the apostrophe and accent correctly. Restore the names after | |
| M8 | AC15 | M | After M6 | Form clears (email empty, role back to its default); "Invite sent to delivered@resend.dev." (design's wording); the invite is under "Waiting to join" with a last-sent time in the viewer's time zone | |

### Copy-link fallback and existing invites

| ID | AC | Type | Steps and data | Expected | Result |
|----|----|------|----------------|----------|--------|
| M9 | AC16 | M | On M6's invite, tap Send again | Sends (Resend dashboard shows a second email to `delivered@resend.dev`), the last-sent time updates, confirmation shows | |
| M10 | AC16 | M | Tap Copy link, paste into the address bar (don't open in the signed-in session) | Shows "Copied"; pasted text is `<origin>/invite/<token>` | |
| M11 | AC16 | M | Search: `grep -rn "mailto:\|Email the invite\|Write an email" app components lib` and view Team's invite screens | No matches in invite screens and no `mailto:` link in the DOM (devtools search) |Code part passes, c670984 (invite-state.test "invite screens (AC16) have no mailto links or email-app buttons left"). DOM check not run |
| M12 | AC17 | M | In the test wedding, an invite with no email ("Anyone with the link"). If none exists, ask the developer or builder how to make one, since the form now requires an email | Copy link shown, no Send again | |
| M13 | AC17 | M | An expired invite in the test wedding (if none, the admin client sets one of this run's invites' `expires_at` to yesterday) | Neither Send again nor Copy link; Remove works | |
| M14 | AC18 | M, D | Before landing, note the pending invites in every wedding (count only, via admin client). After the deploy, without tapping anything, count `email_sends` rows for those invites | Zero. Also check the migration and code have no backfill, cron or "send pending" job | |

### Sending (failure and limits)

| ID | AC | Type | Steps and data | Expected | Result |
|----|----|------|----------------|----------|--------|
| U12 | AC19 | U | Send path with the fake sender throwing a network error, returning Resend 500, returning Resend 429 (rate limit), returning 422 (validation) | Invite saved and returned; no `email_sends` row (so no sent time); result carries the "We saved the invite but couldn't send the email…" message |Pass, c670984 ("reports a failed send and records nothing"; `sendEmail` throws on any non-2xx, including 429, and times out after 15 s; invite-actions.test: "keeps the invite when the send is failed") |
| M15 | AC19 | M | Local server on 3001 with `RESEND_API_KEY` set to an invalid value in the worktree `.env` (restore after); couple invites `delivered@resend.dev` | Invite listed with no sent time; message meaning "We saved the invite but couldn't send the email. Try Send again, or copy the link and text it to them." | |
| M16 | AC19 | M | Same broken key, tap Send again on an existing invite | Error message; last-sent time unchanged | |
| M17 | AC19 | M | Devtools offline, tap Invite | A clear error (not a stuck button); after going back online, the page shows the real state | |
| U13 | AC20 | U | Cap function with the cap set to 2: two sends pass, third refused; rows 24 h + 1 min old don't count, rows 23 h 59 min old do | As stated |Pass, c670984 ("stops at the cap, counting the last 24 hours", with cap 2 and the default 30; the window is `created_at >= now - 24 h`, so a row exactly 24 h old still counts) |
| D7 | AC20 | D | Admin inserts 30 `email_sends` rows for the demo wedding dated within 24 h (sent_by = couple). Couple creates a new invite through the send path (fake sender); planner taps Send again on this test's invite | Both refused on the server with the cap message; the new invite **is** saved; fake sender not called. Then admin deletes the 30 rows and the test's invites | |
| D8 | AC20 | D | Same with 29 rows: one send allowed, the next refused | 30th allowed, 31st refused | |
| D9 | AC20 | D | Admin backdates the 30 rows to 25 h ago | Next send allowed (rolling 24 h, the builder's choice 2026-11-30) | |
| M18 | AC20 | M | Admin inserts 30 rows for the **test** wedding; in the browser try Invite and Send again; then admin deletes them | Message meaning "You've sent 30 emails today. You can send more tomorrow. You can still copy the invite link and text it."; new invite listed with Copy link | |
| U14 | AC21 | U | Email validation on the server with the "Invalid addresses" list, plus valid ones: `o'brien@example.test`, `first.last+tag@example.test`, `UPPER@Example.Test`, ` padded@example.test ` | Invalid refused, valid accepted (trimmed, lowercased) |Pass, c670984 (invite-address.test for empty, `linda`, `linda@`, `@example.com`, `linda@example`, `a b@example.com`, trim and lowercase; by reading the pattern, `o'brien@`, `+tag`, `a@@` refused, and 254 vs 255 characters behave as expected) |
| M19 | AC21 | M | Type `a@b` and `not-an-email` in the form | Browser or app message asking to check the address; nothing saved | |
| M20 | AC21 | M | Bypass the browser check (devtools: change the input's `type` to `text`, remove `required`), submit `not-an-email` and an empty value | Server refuses with the same message; nothing on Team | |
| U15 | AC22 | U | Inbox-address check: `slug@mail.togetherwed.com`, `slug@<old domain>`, `Slug+x@MAIL.TOGETHERWED.COM`, another wedding's slug, a slug that doesn't exist | All refused as wedding inbox addresses (any slug on those domains, not just this wedding's) |Pass, c670984 ("refuses a wedding inbox address on either domain", "allows the main domain and look-alikes"; any slug on those domains is refused; invite-actions.test refuses both domains before saving) |
| M21 | AC22 | M | Paste the test wedding's own Inbox address into Invite; then the old-domain form of it | Message meaning "That's a wedding inbox address. Enter the person's own email."; nothing saved or sent | |
| U16 | AC23 | U | Webhook: signed `email.bounced` with a known `provider_id` | Row status becomes `bounced`, 200 |Pass, c670984 (route.test "marks the send on email.bounced") |
| U17 | AC23 | U | Unsigned/bad-signature bounce event; unknown `provider_id`; same bounce twice; `email.delivered` and `email.opened` events | 401; 200 and nothing changed; idempotent; ignored with 200 |Pass, c670984 ("answers 200 to a bounce for an email it didn't send"; by reading the route: the signature is checked before the event type, so a bad signature gets 401; other event types answer 200 and are ignored; a repeat bounce sets the same status) |
| D10 | AC23 | D | With a `bounced` row for `qa-bounce@example.test` in the demo wedding (admin insert), couple creates an invite to that address and taps Send again on an invite to it (fake sender); also try `QA-Bounce@Example.Test` | Refused with "This address didn't accept your email"; the new invite is **not saved** (spec AC23 clarified 2026-11-30); fake sender not called; case doesn't matter. The same address in another wedding is **not** blocked | |
| E12 | AC23 | E, after land | Test wedding: invite `bounced@resend.dev`. Wait for Resend's bounce event, reload Team | Row shows "This address didn't accept your email"; no Send again; Cancel invite works. A new invite to `bounced@resend.dev` is refused with the same message and nothing new appears under "Waiting to join" | |
| U18 | AC24 | U | Webhook: signed `email.complained` on a known row | Status `complained`, 200 |Pass, c670984 ("marks the send on email.complained") |
| D11 | AC24 | D | With a `complained` row in the demo wedding (admin insert), couple creates an invite and taps Send again (fake sender) | Invite saved, not sent, pause message; fake sender not called. Another wedding still sends. Admin removes the row after | |
| E13 | AC24 | E, after land, last | Test wedding: invite `complained@resend.dev`; after the complaint event, invite `delivered@resend.dev` and tap Send again on an earlier invite | Both saved, not emailed; message meaning "Sending is paused for this wedding while we look into a problem. You can still copy the invite link."; Copy link still works. Builder clears the status in the dashboard; then a send works again | |

### Team screen and Invite lesson

| ID | AC | Type | Steps and data | Expected | Result |
|----|----|------|----------------|----------|--------|
| U19 | AC25 | U | `lib/getting-started.test.ts`: the invite lesson's steps (design 3.6, 4.6) | No "Your email app", "Press send there", "Send it from your email", or `button: "I sent it"`. Step 1 waits for `[data-tour="invite-sent"], [data-tour="invite-not-sent"]`. Step 2a (`onlyIf` invite-sent) and 2b (`onlyIf` invite-not-sent) both have `button: "Got it"` and mention Copy link. Done line is "You've invited your first person. ..." and doesn't say "on its way" |Pass, c670984 ("has the invite lesson confirm the send, never ask them to press send (spec 004, AC25)"; "only points at data-tour hooks, and every step can finish") |
| M22 | AC25 | M | Team as the couple | Card copy no longer says "Your email app opens with the message and link ready to send." | |
| M23 | AC25 | M | Couple with the Invite lesson not done: start it, invite `delivered@resend.dev` | Step 1 moves on when the Sent panel appears; step 2 is "Your invite is on its way" lighting up the Sent panel, mentions Copy link; Got it shows the done line and marks the lesson done on Home | |
| M24 | AC25 | M | Same lesson, with the broken key from M15 (and with the cap from M18) | Step 2 is "Text them the link instead" lighting up the not-sent panel; "Your invite is on its way" never shows; Got it finishes with the done line. Also: a refused address (M19) keeps the lesson on step 1 | |

### Phone width

| ID | AC | Type | Steps and data | Expected | Result |
|----|----|------|----------------|----------|--------|
| M25 | AC26 | M | Window 375 px wide (devtools device mode). Team: the form, the sent confirmation, each error (failed send, cap, bad address, inbox address, bounced, paused), and "Waiting to join" rows with an invite to a 60+ character address: `delivered+a-very-long-label-for-wrapping-checks-0123456789@resend.dev` (Resend's test addresses take a `+label`; check its docs first, and if they don't, type a long made-up address on a bad path only and never send to it) | No sideways scroll (`document.documentElement.scrollWidth <= 375`); long addresses wrap; every button at least 44 px tall (devtools computed height) | |
| M26 | AC26 | M | Inbox at 375 px | The new address fits or wraps, copy button reachable | |

### Checks

| ID | AC | Type | Steps and data | Expected | Result |
|----|----|------|----------------|----------|--------|
| C1 | AC27 | U | `./scripts/check.sh` on the reviewed commit | Passes; includes U1 to U4, U6, U7, U11, U14, U15 at least |Pass, c670984: check.sh passes, 211 tests, including every unit test AC27 names (domains, From header, bad address, inbox address) |
| C2 | AC27 | D | `npm run db:seed -- --reset && npm run test:db` with `RESEND_API_KEY` unset | Passes; includes D1 to D3 (AC8) and D7/D8 (AC20); leaves no `email_sends` rows or test invites in the demo wedding | |

## Edge cases

| ID | Area | Type | Steps and data | Expected | Result |
|----|------|------|----------------|----------|--------|
| X1 | Duplicates | M | Invite `delivered@resend.dev` twice in a row | A second row and a second email, both counted toward the cap. Expected, out of scope (PM, 2026-11-30): **don't file a bug**. Only check that the cap counts both | |
| X2 | Duplicates | M | Invite the address of someone already on the team (the builder's test inbox after E8) | Refused or warned before sending; no email | |
| X3 | Self | M | Couple invites their own sign-in address | Refused or harmless; note behavior | |
| X4 | Send again race | M | Tap Send again twice fast | One email and one `email_sends` row | |
| X5 | Stale row | M | Open Team in two tabs; cancel an invite in one; tap Send again in the other | Refused with a clear message; nothing sent | |
| X6 | Expiry race | M | Admin sets an invite's `expires_at` to a minute from now; wait; tap Send again without reloading | Refused (server checks expiry); no email | |
| X7 | Cap boundary race | D | With 29 rows, fire two sends at once | At most one succeeds (note if both do: a race, file as edge-case bug, low severity) | |
| X8 | Case | U, D | Invite `Delivered@Resend.dev`; bounce suppression stored lowercase | `to_address` lowercased; suppression matches any case (D10) |Partial, c670984: addresses are lowercased before saving (U14); a bounced address is blocked whatever its case in test:db ("any case (AC23)"), which isn't run yet |
| X9 | Whitespace | M | `  delivered@resend.dev  ` | Trimmed, accepted | |
| X10 | Long input | M | 254-character valid address (typed, not sent: cancel before or use a bad-path state) and a 255-character one | 254 accepted by validation; 255 refused | |
| X11 | Special characters | U | Wedding title or inviter name with emoji, `&`, `<`, quotes, RTL text | Subject and body render; HTML escaped (U10) |Pass, c670984 (U10) |
| X12 | Header injection | U | Names with `\r\n` | Stripped (U11) |Pass, c670984 (U11) |
| X13 | Webhook spoofing | U | Bounce/complaint event with a bad signature or from the inbound route's secret only | 401; no status change (U17) |Pass, c670984 (U17) |
| X14 | Other events | U | `email.delivered`, `email.sent`, `email.delivery_delayed` on the same webhook | 200, ignored, inbound mail still saved |Pass, c670984 (by reading: non-`received`, non-bounce events answer 200 and are ignored) |
| X15 | Pause scope | D | Complaint in wedding A | Wedding B still sends (D11) | |
| X16 | Keyboard only | M | Tab through Team; Enter submits; Space/Enter activate row buttons | Order (design 5): email → role → Invite → panel's Send again → Copy link → each row's Send again → Copy link → Cancel invite. Visible focus ring. On a refused address, focus moves to the email box with `aria-invalid="true"` and `aria-describedby` on the error. On sent or not-sent, focus stays on Invite. When Send again disappears after a bounced reply, focus moves to that row's Copy link | |
| X17 | Screen reader text | M | VoiceOver on Team after each result | Read once each: sent (`role="status"`), not-sent panels and refusals (`role="alert"`), "Invite sent again." (status), row failures (alert), "Copied" (polite). "Sending..." not announced. Row buttons have `aria-label`s with the address ("Send the invite to ... again", "Copy the invite link for ...", "Cancel the invite to ...", "Remove the expired invite to ..."); icons `aria-hidden`; the sent time is a `<time dateTime>` | |
| X18 | Slow network | M | Devtools Slow 3G, Invite | Working state stays until done; no double send (M7) | |
| X19 | Time zone | M | Last-sent time viewed by the couple and a planner in different browser time zones | Each sees their own local time (viewer time zones, Sprint 5) | |
| X20 | Invitee with plus address | E | Invite the builder's test inbox with `+qa` added (if the provider supports it) | Sends; the accept flow requires that exact address (existing rule) | |
| X21 | Old invites | M | Invites made before release still show Copy link; their Send again works only when tapped (test wedding only, and only on invites this run created) | As AC16/AC18 | |
| X22 | Signed out | M | Signed-out visit to Team | Redirect to sign in, as today | |
| X23 | Inbound unchanged | U | Existing `lib/email/address.test.ts` cases still pass with the new signature | Yes |Pass, d84838c |
| X24 | Piper | M | Ask Piper "Can you invite my mom?" | Piper doesn't send; it points to Team (Piper never sends) | |
| X25 | AC5 copy matching | E, after land | Send the same email twice on purpose, 2 minutes apart, to the new address only; send two phone photos with no subject or text; and one email to two **different** weddings' addresses | Same wedding: **both** show (real mail has its own Message-ID). Photos: both show. Different weddings: each gets its copy. Any dropped is an AC5 bug | |

## Design states

From `design/004-inbox-sending.md` (section numbers in brackets). Check each on desktop and at
375 px, signed in as the role shown, in the test wedding. Copy must match section 4 word for
word; `{address}` is shown lowercased. Most are reached by the AC tests above (noted); the
rest are extra checks here.

| ID | Design | Type | How to reach it | Expected | Result |
|----|--------|------|-----------------|----------|--------|
| DS1 | Ready [3.1, 4.1] | M | Team as the couple, wedding with a couple | Title "Invite someone"; description "Add their email and choose what they can do. We'll email the invite for you, from {title}."; placeholder `aunt.linda@example.com`; button "Invite" | |
| DS2 | Ready, no couple yet [3.4, 4.1] | M | Planner in a wedding with no couple (a planner-created test wedding, if one exists; else skip and say so) | Title "Invite the couple"; Couple preselected; description "Neither partner has joined yet. ..." | |
| DS3 | Sending [3.1] | M | M6/M7 | "Sending...", disabled, `aria-busy="true"` on the form; nothing announced | |
| DS4 | Sent [3.1, 2.5, 4.2] | M | M6 | Panel "Invite sent to {address}." then "If they reply, you'll see it in your Inbox. Want to text it too?"; Copy link in the panel; form cleared, role back to default; `data-tour="invite-sent"` | |
| DS5 | Saved, send failed [3.1, 4.2] | M | M15 | Panel "We saved the invite but couldn't send the email." / "Try Send again, or copy the link and text it to them."; Send again + Copy link; form **cleared**; `data-tour="invite-not-sent"` | |
| DS6 | Panel's Send again [3.2] | M | From DS5, restore the key, tap the panel's Send again | "Sending..." then the panel becomes the Sent panel; row shows the sent time after refresh. With the key still broken: panel copy updates | |
| DS7 | Saved, cap [3.1, 4.2] | M | M18 | Panel with the cap text from 4.2, Copy link only, form cleared | |
| DS8 | Saved, paused [3.1, 4.2] | M, E | E13 or D11-style admin insert in the test wedding | Panel with the paused text, Copy link only, form cleared | |
| DS9 | Paused notice on load [3.1, 4.1] | M | Reload Team while paused | Notice "Sending is paused for this wedding while we look into a problem. Invites are still saved, and you can copy the link and text it." above the form, warn tone, not a live region; Send again hidden on every row and in the panel. (The design allows skipping the notice if it's costly; then record "not built" rather than fail, the panel still covers AC24) | |
| DS10 | Refused, values kept [3.1, 4.2] | M | Empty (with `required` removed), `not-an-email`, the wedding's inbox address, a bounced address, planner picks Couple | Messages exactly as 4.2 ("Enter the email address to invite.", "That email address doesn't look right. Check it and try again.", "That's a wedding inbox address. Enter the person's own email.", "This address didn't accept your email. Check it with them, or invite a different address.", "Only the couple can invite another partner. Choose Helper or Planner."). **Typed email and role are still there** afterwards; nothing saved | |
| DS11 | Couldn't reach Together [3.1, 4.2] | M | M17 (offline) | "We couldn't reach Together. Check your connection and try again."; values kept | |
| DS12 | Not allowed, stale page [3.1, 4.2] | M | Open Team as a planner, have the builder change that member to helper in another session, then tap Invite and Send again | "Only the couple or a planner can send invites."; nothing sent | |
| DS13 | New tap clears old panel [3.1] | M | After DS4, invite again with a bad address | Old Sent panel gone; only the error shows | |
| DS14 | Row, sent [3.3, 4.3] | M | M8 | Second line: role, "Sent {time}" (e.g. "Sent Dec 1, 2026, 3:42 PM"), "Link works until {date}"; Send again, Copy link, Cancel invite | |
| DS15 | Row, never sent [3.3] | M | DS5's invite | No "Sent" line; Send again, Copy link, Cancel invite | |
| DS16 | Row Send again [3.3, 4.2] | M | M9; and with the broken key | "Invite sent again." under the buttons; failure shows the 4.2 message under the buttons in warn tone, other buttons still usable | |
| DS17 | Row, bounced [3.3, 4.3] | E | E12 | `CircleAlert` + "This address didn't accept your email." then "Check the address with them, or copy the link and text it."; Copy link, Cancel invite, no Send again; bounced line `#8a3f1d` on white | |
| DS18 | Row, no email / expired [3.3] | M | M12, M13 | "Anyone with the link": Copy link + Cancel invite; Expired badge: Remove only | |
| DS19 | Copy link refused [3.2] | M | Block clipboard permission for the site in browser settings, tap Copy link | Button stays "Copy link"; link shown as selectable text with "Couldn't copy. Press and hold the link to copy it." | |
| DS20 | Helper's Team [3.4] | M | M4 | "Want to bring someone in?"; no Waiting to join card at all | |
| DS21 | Inbox card [3.5, 4.4] | M | M1, as couple and as helper | Address `<slug>@mail.togetherwed.com`; couple/planner description ends "When someone replies to an invite you sent from Team, their reply shows up here too."; helper's text lacks that sentence; at 375 px the address wraps at the "@" with Copy address under it | |
| DS22 | Invite email, helper/planner [4.5] | U, E | U9, E5 | Subject "You're invited to help plan {title}'s wedding"; body matches 4.5 line for line: "{inviter} invited you to help plan ... on Together, a wedding planning app.", `{can}`, "Join here:" with the full URL on its own line, "Sign up or log in with {address}, the address this email came to, so the invite works.", "The link works until {date}.", "Not expecting this? ..."; HTML: `<p>` per paragraph, `<a href="{url}">{url}</a>`, no `<img>`, no colors; no Reply-To |Unit part passes, c670984 ("writes the helper invite from the design word for word"). Live part not run |
| DS23 | Invite email, couple invite [4.5] | U, E | U9 variant; live only if a planner-created test wedding exists | Subject "Your wedding plan for {title} is ready on Together"; "{inviter} set up your wedding plan ..."; `{can}` "You'll have full control, including who is on the team." | |
| DS24 | `{inviter}` variants [4.5] | U | Couple member with a name; planner with a name (helper and couple invite); anyone with no display name | "Jordan"; "Priya, Maya & Jordan's planner" / "Priya, your planner"; "Maya & Jordan" / "Your planner" / "Maya & Jordan's planner" (test names only) |Pass, c670984 ("inviterLabel follows the design's table") |
| DS25 | Invite link origin [4.5] | U, E | Send from local (3001) and from live | The link uses the server's site origin (live URL in production, the deploy's own URL in preview), never `localhost` in a live email, never from `window` |Unit part passes, c670984 (site-origin.test: production URL in production whatever the headers say; branch then deployment URL in preview; localhost locally). Live link not checked yet |
| DS26 | Touch targets and wrapping [5] | M | M25 | Invite, Send again, Copy link 48 px; Cancel invite, Remove 44 px; at least 8 px between row buttons; Send again and Copy link side by side, Cancel invite wraps under; long addresses wrap in rows, panel and messages | |

Design questions the PM answered (2026-11-30): a new invite to a bounced address is refused
**before saving** (DS10, D10, E12 check nothing is saved); a second invite to the same pending
address makes a second row and a second email, out of scope, not a bug (X1).

## Risks and questions raised by this plan

1. **Webhook checks need a deployment.** Resolved: the human chose to land first and test
   those six on live before the one sign-off (see "When each test can run").
2. **AC5 copies.** Settled 2026-11-30: Message-ID first, within a wedding (new
   `emails.message_id` column in slice 2's migration). For emails with no Message-ID only, a
   content check stays as a fallback: same sender, subject, body and attachment names within
   about 2 minutes, and an email with empty subject and body is never a copy (R1's fix).
   U7 to U7h cover it; the Message-ID tests can only pass once slice 2 is in.
3. **AC8 "nothing is emailed" isn't visible to `test:db`** unless the send path accepts a
   fake sender. The Developer should make the sender injectable (or check the role before
   the send function is reached and expose that check for tests).
4. **AC20 by `test:db`** needs the admin client to insert and later delete `email_sends`
   rows, because no signed-in role can delete them. Otherwise test rows block the demo
   wedding from sending for 24 hours.
5. **AC17 "Anyone with the link" invites** can't be made from the form any more. Testing
   needs an existing one in the test wedding or an admin insert.
6. **AC12 and E8** need the builder to sign up or log in as the invitee (no passwords typed by
   agents).
7. **AC14** needs the test wedding's partner names changed temporarily, then restored.
