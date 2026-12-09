# Tasks: 004-inbox-sending

Spec: `specs/004-inbox-sending.md`, section "Steps 2 and 3: inbox on the new domain, and
invites that send themselves" (AC1 to AC27). Design doc: `design/004-inbox-sending.md`. Test
plan: `docs/qa/004-inbox-sending.md`.

## Roster

| Role | Agent ID |
|------|----------|
| pm | /root/pm |
| designer | /root/designer |
| developer | /root/developer |
| reviewer | /root/reviewer |
| qa | /root/qa |

## Tasks

| ID | Type | Task | Owner | Status | Notes |
|----|------|------|-------|--------|-------|
| T1 | work | Design doc `design/004-inbox-sending.md`: Team invite form states (sending, sent, failed, cap, bad address, inbox address, paused), "Waiting to join" rows (last sent, Send again, Copy link, bounced), Team card copy, Invite lesson step 2 copy, Inbox address display, 375 px. Covers AC6, AC7, AC9, AC10 (email text), AC15 to AC26 | designer | done | Done 2026-11-30. Email text in section 4.5, all messages in 4.2. Lesson uses new `data-tour` values `invite-sent` / `invite-not-sent` (3.6). Two questions for the PM at the end of the doc |
| T2 | work | Test plan `docs/qa/004-inbox-sending.md` covering AC1 to AC29 (AC28, AC29 added 2026-11-30) | qa | done | Done 2026-11-30: 78 AC tests, 25 edge cases, 26 design-state checks. AC1-3, AC13, AC23, AC24 run on live right after landing (human chose option b) |
| T3 | work | Slice 1: inbox accepts both domains and shows the new address (`findInboxAddress`, inbound webhook, Inbox address, env var names). AC1 to AC6, AC27 (domain tests) | developer | done | Commits e06ef95..ef4e3c5. Env vars: `INBOUND_EMAIL_DOMAIN` (shown; set to mail.togetherwed.com) and new `INBOUND_EMAIL_OLD_DOMAINS` (comma-separated, set to the resend.app domain). AC5 copies matched by content (no Message-ID column yet) |
| T4 | work | Slice 2: server send for invites: `email_sends` migration, send through Resend from the couple's names at the wedding address, role check, 30-per-24h cap, bad-address and inbox-address checks, bounce/complaint webhook handling, spam pause, per-person cap and pause. AC8, AC10, AC11, AC13, AC14, AC18 to AC24, AC27, AC28, AC29 | developer | done | Commits f31f9bf (migration, NOT applied; also adds emails.message_id per the human) and 69dc17d..fb34ddb. test:db for AC8/AC20/AC23/AC24 written but not run: needs the migration applied, then `npm run db:types`. Form still opens mailto until T5. PM 2026-11-30: the human added AC28 (per-person cap, 30 in 24 h across weddings), AC29 (spam report pauses the sender everywhere) and the read rule `sent_by = auth.uid()` on `email_sends`, which goes into f31f9bf before it's applied (R5). test:db must cover AC28 |
| T5 | work | Slice 3: invite form and Team changes: Invite sends instead of mailto, sent confirmation, error messages, Send again and Copy link on "Waiting to join", last sent and bounced states, Team card copy, Invite lesson step 2 in `lib/getting-started.ts`, 375 px. AC7, AC9, AC12, AC15 to AC17, AC19 to AC26 (screens) | developer | done | Commits 305e010..5b2aed3. Not checked in a browser: Team reads email_sends, so it needs the migration applied first |
| T6 | work | Review slice 1 (T3) | reviewer | done | Approved at d84838c (74ddc10..d84838c), check.sh passes (143 tests). R1, R2 closed. d84838c reads and writes `emails.message_id`, so it can't go live or be tested end to end until migration f31f9bf is applied. The email_sends part of that migration is reviewed in T7 |
| T7 | work | Review slice 2 (T4) | reviewer | done | Approved at 75af7c6 (f31f9bf + 69dc17d..fb34ddb, R3/R4 fixes, AC28/AC29 in a0f7069, b59621a, 75af7c6); test-only follow-ups 42c5053 and d85897e approved at d85897e. check.sh passes; migration applied to dev 2026-11-30, `db:types` no diff, `npm run test:db` 42/42 on d85897e. All R rows closed |
| T8 | work | Review slice 3 (T5) | reviewer | done | Approved at c670984 (305e010, bbbb7a1, 5b2aed3), rechecked at 61b42c1; check.sh passes. R6 and R7 closed. Browser checks (375 px, the lesson run) are QA's, after the migration is applied |
| T9 | work | Test run against the test plan, every AC pass or fail, on the reviewed build | qa | doing | 28 of 29 ACs pass (live checks on cfa0803, incl. AC12 both paths and AC29). Open: **AC11** only (B1; E7b retest in a fresh Gmail inbox around 2026-12-08, or the human accepts) |
| T10 | work | PM sign-off | pm | blocked | Blocked on T9: every AC passes, tests green, no open R or B rows |
| T11 | work | Step 7 design doc: Draft with Piper flow, access, busy/error states, exact copy, keyboard and 375 px behavior (AC30–AC37) | designer | done | Step 7 design added in section 7 of `design/004-inbox-sending.md`; includes AC30–AC37 map |
| T12 | work | Step 7 test plan for every new criterion and email-content safety edge cases (AC30–AC38) | qa | done | Added P30–P38 criterion coverage plus X29–X33 untrusted/empty/stale/cross-thread/long-thread edge checks in `docs/qa/004-inbox-sending.md`; execution waits for reviewed build |
| T13 | work | Build Piper draft-a-reply in the existing Reply form; authorized thread context only; content-only model call; no send/save/action; unit tests (AC30–AC38) | developer | done | `b05034d`; route checks sign-in/editor access before thread load, drafts from received messages in the wedding-scoped thread, and never saves/sends/applies actions. UI fills only an empty field and preserves typing. `./scripts/check.sh`: 294 passed, 74 skipped. |
| T14 | work | Review the Step 7 build against spec/design and security boundaries | reviewer | done | Approved b05034d and follow-up 702315d against AC30–AC38; no review comments. Follow-up guard prevents duplicate requests and discards delayed output after any field edit; added coverage for unavailable AI, blank output, and HTML-only script stripping. Developer reports `./scripts/check.sh`: 301 passed, 74 skipped |
| T15 | work | Run Step 7 test plan against Reviewer-approved build and report pass/fail per AC | qa | done | Retested reviewer-approved `702315d`: `./scripts/check.sh` passed (301 passed, 74 skipped); outage/no-config, whitespace, HTML-only script stripping, duplicate-request, and delayed typed-then-cleared guard tests pass. P30/P31/P32/P34/P37 manual results recorded; P32 local test-wedding reply successfully sent to Resend's `delivered@resend.dev` sink and appeared in the same thread, with no plan data changed. P34 remains partial only for the malformed structured-response case; X30/X31 pass. No B row |
| T16 | work | PM sign-off for Step 7 | pm | blocked | P32 now passes, including the sent reply appearing in its thread. P34’s offline recovery UI also passed manually with fields preserved and no AI call or extra send; QA still marks AC34 partial because malformed structured output lacks a direct test. Step 7 sign-off remains blocked by that partial criterion and B1 (AC11), now closed 2026-12-09. Revisit after QA closes the AC34 evidence gap and all R/B rows are closed. |
| T17 | work | Close QA evidence gaps within AC34 (X30/X31): test null, whitespace-only, and unavailable model outcomes; HTML-only/script stripping through the draft path; and delayed responses when the field changes, including typed-then-cleared. Add an in-flight guard if needed | developer | done | `702315d`; added route/model tests for unconfigured and unavailable Piper, blank model output, and HTML-only script stripping. Added a `DraftRequestGuard` with duplicate-request prevention and a delayed typed-then-cleared test. `./scripts/check.sh`: 301 passed, 74 skipped. QA plan remains QA-owned. |
| R1 | review | Copy check ignores attachments: different emails with the same subject and body (often both empty) are dropped | developer | closed | Blocking. See R1 below. Still applies after slice 2 adds `message_id` (human, 2026-11-30): the content check stays as the fallback when Message-ID is missing. Fixed in c8e4f2d (fallback); d84838c matches Message-ID first. Closed 2026-11-30: rechecked, attachments compared by stored name, blank emails never copies, tests cover both |
| R2 | review | 10-minute copy window is wider than two deliveries of one message need | developer | closed | Non-blocking. See R2 below. Fixed in c8e4f2d (2 minutes). Closed 2026-11-30 |
| R3 | review | Invite links are built from the request's Host / X-Forwarded-Host, which the sender controls | developer | closed | Blocking. See R3 below. Fixed in e125d50: production uses VERCEL_PROJECT_PRODUCTION_URL, preview VERCEL_BRANCH_URL/VERCEL_URL, local only a localhost host; test with forged headers | Closed: rechecked, headers no longer used on Vercel |
| R4 | review | Signed-in editors can set `created_at` (and `provider_id`) when inserting into `email_sends` | developer | closed | Non-blocking. See R4 below. Fixed in 5490f81 (column-level insert grant: wedding_id, invite_id, to_address, sent_by, provider_id) + c670984 (test:db, future created_at refused) | Closed: rechecked; status and created_at can't be set either |
| R5 | review | Anyone can create weddings and send 30 invites a day from each, with names they type, from our signed domain | developer | closed | Non-blocking for code; scope question sent to the PM. With the human via the main session (PM recommends a per-user cap and pausing a user everywhere after a spam report). If chosen, the migration needs a read rule `sent_by = auth.uid()` so a user's own sends in other weddings are counted. See R5 below. Fixed (builder approved AC28, AC29): migration read rule sent_by = auth.uid(); per-person cap and pause in sendInviteEmail and Team; unit + test:db cases. Closed: rechecked a0f7069, b59621a, 75af7c6 (AC28 per-person cap, AC29 per-person pause, `sent_by` read rule) |
| R6 | review | Every form error except the two role errors marks the email box invalid and focuses it, including "couldn't reach Together" | developer | closed | Non-blocking. See R6 below. Fixed: isAddressError lists the four address errors, with tests (see latest commits) | Closed: rechecked 16f9e82 |
| R7 | review | In production with no VERCEL_PROJECT_PRODUCTION_URL, invite links now fall back to http://localhost:3000 instead of failing | developer | closed | Non-blocking. See R7 below. Fixed: siteOrigin throws in production without the URL; the action reports a failed send and keeps the invite; tests for both | Closed: rechecked 61b42c1 |
| B1 | bug | AC11: live invite email lands in Gmail spam | developer | closed | Closed 2026-12-09 by the main session for QA: live invite landed in Gmail Primary, SPF/DKIM/DMARC pass (see ### B1). Earlier: retested 2026-12-01 after 8c26064 (HTML as a complete document): mail-tester 9.5/10, only flag FROM_FMBLA_NEWDOM (domain under 7 days old); auth passes. Content and setup are clean; the cause is the new domain's reputation, which code can't fix. Left open: the human decides AC11 (wait and retest in Gmail as the domain ages, or accept). Details in ### B1 |

- **Retest 2026-12-09 (live, production build of `main`): pass.** Invite from "ctest & dtest" to the builder's test inbox (+test2) landed in Gmail **Primary**. Headers: spf=pass, dkim=pass (`mail.togetherwed.com`/`resend` and `amazonses.com`), dmarc=pass (p=NONE). Caveat: same Gmail mailbox as the 2026-12-01 Not-spam mark, so not a fully fresh inbox; the domain is now 14 days old. A second invite to a Microsoft 365 school address was delivered per Resend; placement not yet recorded. **Closed.**
### R1

- **Where:** `lib/email/duplicate.ts:24` (`isCopyOf`), `lib/db/emails.ts` (`findEmailCopy`), `app/api/inbound-email/route.ts:77-88`.
- **What's wrong:** a copy is matched on sender, subject and body only. Attachments aren't compared, so two *different* emails are treated as one when only their attachments differ. Real cases: a helper sends photos from their phone one email at a time with no subject and no text (sender, empty subject and empty body all match, so only the first email is kept and the rest of the photos are lost); a vendor sends "Contract" / "See attached." and then resends it a minute later with the right PDF (the corrected file is dropped). This is worse than the known limit the PM accepted (an *identical* email sent twice shows once): here content the couple needs is lost without any sign, and the webhook answers 200, so it can't be recovered.
- **What to do:** add the attachments to the match. The route already has `attachments` from `listReceivedAttachments` before the check. Build the list of file names that would be stored (non-inline, under the size limit, run through the same name cleaning `uploadEmailAttachment` uses), and in `findEmailCopy` select `attachments` too and require the stored row's names (the path with its `<weddingId>/<uuid>-` prefix removed) to equal that list. A shared helper for the safe name keeps the two in step. Names alone can still collide (iPhone Mail often names every photo `image0.jpeg`), so also never treat an email with an empty subject and empty body as a copy: saving a rare double is better than losing photos. Add a `duplicate.test.ts` case ("keeps a second email with the same empty subject and body but a different attachment") and a route test for the same.
- **Blocking:** yes.

### R2

- **Where:** `lib/email/duplicate.ts:10` (`COPY_WINDOW_MS`).
- **What's wrong:** two deliveries of one message (To the new address, CC the old one) reach Resend within seconds of each other, but the window is 10 minutes. The wider the window, the more real repeat emails (a vendor's "Confirmed" sent twice, an automated "Payment received" with the same text) are hidden under the accepted limit.
- **What to do:** narrow it to about 2 minutes, and update the "much later" test to sit just outside the new window. Mention the number in the comment's known limit.
- **Blocking:** no.

### R3

- **Where:** `lib/site-origin.ts:9-17`, used by `emailInvite` in `app/actions.ts`.
- **What's wrong:** the link in the invite email is `<proto>://<host>` taken from `X-Forwarded-Host` / `Host` / `X-Forwarded-Proto`. The comment says Server Actions' Origin check makes the host the site's own, but that check only stops cross-site requests (CSRF). A signed-in couple or planner sending the request themselves (curl, a proxy) sets Origin and Host to match whatever they like. On Vercel the platform probably overwrites these headers, but that is platform behavior we don't control or test. If it ever leaks through (another host, a proxy, self-hosting), anyone who creates a wedding can send a DKIM-signed email from `mail.togetherwed.com` with a link to their own site. That is a phishing kit with our name on it.
- **What to do:** don't build email links from request headers. Use a fixed origin: `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` in production (a Vercel system variable, so no new env var), `VERCEL_BRANCH_URL` or `VERCEL_URL` in preview, and `http://localhost:3000` when neither is set. Or keep the header but only accept it if it's on a short allowlist, falling back to the production URL. Add tests showing that a forged host gives the production origin.
- **Blocking:** yes.

### R4

- **Where:** `supabase/migrations/20261130180000_email_sends.sql`, the "editors record their own sends" policy and the table grants.
- **What's wrong:** the insert policy checks wedding, `sent_by`, `status` and `invite_id`, but a couple or planner calling PostgREST directly can still choose `created_at` and `provider_id`. A row dated far in the future counts toward the cap forever (`created_at >= now - 24h`), so a planner could block the couple's sending until someone deletes it in the dashboard. Rows with made-up `provider_id`s could also claim ids before the real send records them. The app itself never does either; this is only reachable by calling the API directly.
- **What to do:** in the migration, `revoke insert` from authenticated and `grant insert (wedding_id, invite_id, to_address, sent_by, provider_id)` instead, so `created_at` and `status` always take their defaults. Or add `created_at <= now()` and `created_at > now() - interval '1 minute'` to the policy's check. Add a test:db case.
- **Blocking:** no, but it's one line now and a second migration later.

### R5

- **Where:** spec 004 AC20 (cap per wedding), `lib/email/send-invite.ts:81-86`, and `lib/email/invite-email.ts` (title and inviter name go in From, Subject and body).
- **What's wrong:** sign-up is open and anyone can create a wedding, so the per-wedding cap doesn't cap a person: five weddings give 150 emails a day to any address. The wedding title and display name, both typed freely, go into the From name, the subject and the first sentence, e.g. a "couple" named "Your account is locked, visit example.com". Mail clients turn that text into links. Spam reports on these hurt every wedding's mail on the shared domain, and the spam pause only stops the one wedding.
- **What to do:** for the PM and builder to decide. Options: a per-user cap across weddings (count `email_sends` by `sent_by`), a limit on new weddings per account, and having one spam report pause the user's sending everywhere. In code, the per-user cap is a second `count` next to the existing one.
- **Blocking:** not for this review; it's a scope question.

### R6

- **Where:** `components/wedding/invite-forms.tsx`, `ROLE_ERRORS` and `addressError` in `InviteForm`.
- **What's wrong:** `addressError` is any error that isn't one of the two role errors. So the offline message ("We couldn't reach Together...") and any `friendly(e)` database error also set `aria-invalid` on the email box and move focus there. A screen reader then says the address is invalid when it isn't.
- **What to do:** list the address errors instead (`empty`, `invalid`, `inbox`, `bouncedNew`) and set `addressError` only for those.
- **Blocking:** no.

### R7

- **Where:** `lib/site-origin.ts:20-23` (since 88a08c0).
- **What's wrong:** only `VERCEL_ENV=preview` counts as Vercel now. If `VERCEL_ENV=production` but `VERCEL_PROJECT_PRODUCTION_URL` is missing (for example, if "Automatically expose System Environment Variables" is turned off in the Vercel project), the code falls through to the local path. Every real invite then goes out with a link to `http://localhost:3000`, and nothing reports it. Before 88a08c0 this case at least used the branch URL or threw an error.
- **What to do:** when `VERCEL_ENV === "production"` and the variable is missing, throw (as preview does). `sendInviteEmail` then reports "failed" and the invite isn't emailed with a broken link. Add a test for it.
- **Blocking:** no. Vercel sets the variable by default.

### B1

- **AC:** AC11 (invite not in spam, SPF/DKIM/DMARC pass in Gmail's "Show original").
- **Build:** cfa0803, deployed to production 2026-11-30/12-01.
- **Repro steps:**
  1. On https://togetherwed.com, signed in as the couple of the live test wedding "ctest and dtest's Wedding" (couple account created on live).
  2. Team → Invite: the builder's test inbox (a `+invite1` form of it), role Helper, tap Invite.
  3. Check Resend's dashboard for the send, then the builder's Gmail.
- **Expected:** the invite lands in the Gmail inbox (any tab), not spam; "Show original" shows SPF, DKIM and DMARC PASS.
- **Actual:** Resend shows last_event "delivered", From `"ctest & dtest" <ctest-dtest@mail.togetherwed.com>`. Gmail put it in **Spam** (confirmed by the human). Headers ("Show original") not checked yet, so whether SPF, DKIM and DMARC pass on this send is unknown.
- **Likely causes (not confirmed):** deliverability as much as content: `mail.togetherwed.com` is 6 days old with almost no sending history, these are among its first sends, DMARC is `p=none`, and the From name is new to the recipient. Content may add to it (a link to a domain Gmail hasn't seen, "invited you" wording, no prior conversation). The 2026-11-25 test send from the same domain reached the inbox (Updates tab).
- **Next checks:** read Gmail's "Show original" on this message (SPF/DKIM/DMARC and any spam reason); send one more to a second provider (Outlook.com or iCloud) and run mail-tester.com, to tell reputation from content. Marking "Not spam" in the test inbox would skew later results, so record before doing it.
- **Headers (read 2026-12-01, after the human marked it Not spam):** dkim=pass (d=mail.togetherwed.com, s=resend), spf=pass (send.mail.togetherwed.com), dmarc=pass (p=NONE). After Not spam it sits in Inbox, Updates tab. Body matches design 4.5; link is `https://togetherwed.com/invite/<token>`. **So authentication is fine; the spam placement is reputation or content.** The Not spam mark trains this Gmail account, so a later retest to the same inbox isn't a clean check: use a fresh address at another provider, or mail-tester.com with the human's OK.
- **Other live results from the same run (pass):** AC6 (Inbox shows `ctest-dtest@mail.togetherwed.com`), AC9 and AC10 send (sent panel and row as designed).
- **Retest 2026-12-01 (8c26064, HTML sent as a complete document):** with the human's OK, an invite from the local dev server (same Resend account and sending domain as production) to a mail-tester.com address scored **9.5/10** ("Perfect, you can send"). SpamAssassin -0.5; the only negative rule is FROM_FMBLA_NEWDOM (-0.559, "From domain was registered in last 7 days"). DKIM_VALID and DKIM_VALID_AU pass, authenticated, not blocklisted, no broken links. **Conclusion:** content and setup are clean; Gmail's spam placement comes from the domain's age and reputation, which no code change fixes. Gmail placement wasn't retested with a fresh Gmail address. Left `open` for the human's decision on AC11: wait for the domain to age and retest in a fresh Gmail inbox, or accept AC11 as it stands.
