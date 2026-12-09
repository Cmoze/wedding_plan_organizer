# Spec 004: Send and reply from the wedding inbox

**Status:** Live on https://togetherwed.com; sign-off open. Step 1 (domain and DNS) done
2026-11-25. Steps 2 and 3 (inbox on the new domain; invites that send themselves) live, all 29
ACs pass (AC11 passed on live 2026-12-09: Gmail Primary, SPF/DKIM/DMARC pass); awaiting PM
sign-off. Step 5 (reply box and threading) and Step 6a (new email + Sent tab) live. Step 7
(Piper draft-a-reply, AC30–AC38) live since 2026-12-04; PM sign-off (T16) waits only on AC34
(no direct test for malformed structured model output). Their data change (`email_sends`)
approved by the builder 2026-11-30.
**Date:** 2026-11-25 (steps 2 and 3 added 2026-11-30)

## Progress

- **2026-11-25, domain:** the builder bought `togetherwed.com` through Vercel (DNS on Vercel,
  renews 2027-11-25). Mail domain is `mail.togetherwed.com`, added in Resend (us-east-1,
  domain id `7f4da41c-a4f7-4f6f-b58e-1810af77a95e`) with sending and receiving on, and open
  and click tracking off.
- **DNS records** (added with `vercel dns add`; all **verified** in Resend at 16:42 MST):
  DKIM TXT `resend._domainkey.mail`; return path MX and SPF TXT on `send.mail`; CNAME
  `rsend.mail`; receiving MX `mail` → `receive.forge.rmta.net`; DMARC TXT `_dmarc.mail` =
  `v=DMARC1; p=none; adkim=r; aspf=r` (no `rua` yet: report address still an open question).
- **2026-11-25, first test send:** from `Together <test@mail.togetherwed.com>` through the
  Resend API to the builder's Gmail. Gmail's headers: **SPF pass** (mail from
  `send.mail.togetherwed.com`), **DKIM pass** (`d=mail.togetherwed.com`, selector `resend`),
  **DMARC pass** (`header.from=mail.togetherwed.com`, p=NONE). It landed in the **inbox, not
  spam**, but in the **Updates tab, not Primary**. Likely because it looked automated (a
  "Together" sender name, a `test@` address, no earlier conversation). The real check is a
  reply in a vendor's thread with the couple's names as the sender (step 3).
- **Not done yet:** the Outlook.com and iCloud checks, mail-tester.com, and Primary placement
  in "Definition of done"; `INBOUND_EMAIL_DOMAIN` still points at `resend.app`. Don't just switch that variable:
  `findInboxAddress` matches one domain, so switching it would drop mail to the old addresses.
  The code has to accept both domains first (step 2). Until then, mail sent to
  `@mail.togetherwed.com` reaches the webhook and is acknowledged and dropped.
- **2026-11-30, scope added (builder):** invites now send themselves from the wedding's address,
  as agreed in spec 006 ("Next (agreed 2026-11-30)"). The builder chose to do the inbox domain
  work first, in the same feature, so an invitee's reply reaches the wedding inbox instead of
  being dropped. See "Steps 2 and 3" below. Task file: `docs/tasks/004-inbox-sending.md`.
- **2026-11-30, builder's answers:** `email_sends` approved as written; build all of steps 2
  and 3 (AC1 to AC27, bounces and the spam pause included); cap is rolling 24 hours, one
  shared cap of 30 per wedding; on a failed send or the cap, keep the invite and offer Copy
  link. The Gmail tab bar was left to the main session (see Open questions, steps 2 and 3).

## Test data to clean up

Test inboxes are the builder's own plus-addresses, written here only as "the builder's test
inbox (+couple1)" and so on. The `resend.dev` addresses are Resend's test addresses.

- **Wedding "peace and pete's Wedding"** (inbox slug `peace-pete`): created 2026-11-30 on the
  local dev server against the shared dev project. Couple account: the builder's test inbox
  (+couple1). Pending invite to `delivered@resend.dev` (sent twice). Its `email_sends` rows.
- **Wedding "ctest and dtest's Wedding"** (slug `ctest-dtest`): created 2026-12-01 on the live
  site. Couple account: the builder's test inbox (+couple2).
  - Pending invites:
    - the builder's test inbox (+invite1);
    - `bounced@resend.dev` (bounced);
    - `complained@resend.dev` (spam report, cleared by setting its status back to `sent`);
    - `delivered+paused@resend.dev` (saved while paused, never sent);
    - a mail-tester.com address (sent from local dev on 8c26064);
    - `complained+ac29@resend.dev` (spam report for AC29, cleared).
  - Member: the builder's test inbox (+invite1) account, now a helper.
  - Its `email_sends` rows.
  - Inbox emails: "Live check 1 (new domain)", "Live check 2 (+tag)", "Live check 3 (old
    domain)", and "Re: You're invited to help plan ctest & dtest's wedding".
- **Wedding "Test Kim & Test Lee"** (slug `test-kim-test-lee`): created 2026-12-01 on the live
  site for AC29. Couple account: the builder's test inbox (+invite1); Planner: (+couple2).
  Invites to `delivered+ac29@resend.dev` (saved while paused) and `delivered@resend.dev`
  (sent), and their `email_sends` rows.
- **Test accounts to delete:** (+couple1), (+couple2) and (+invite1).
- **AC11 settled 2026-12-09; these can go now (ask the builder first):** the two 2026-12-09
  retest invites in `ctest-dtest` (+test2 and a school address), plus the `ctest-dtest` and
  `test-kim-test-lee` weddings, the (+couple2) and (+invite1) accounts, and everything listed
  under them. AC12 and AC29 passed on live 2026-12-01.
- **Older, from spec 006:** the pending invite to an `email.com` address in "Pilot & Smith" is
  still there. It won't be emailed unless someone taps Send again. Cancel it.
- **How to remove:** deleting a wedding in Team > Danger zone removes its invites,
  `email_sends` rows and emails. Delete the test accounts in the Supabase dashboard
  (Authentication > Users).

## Problem

The wedding inbox only receives. When a vendor's email comes in, the couple has to open their
own email, find the thread, and reply from there. Then the reply lives in one person's inbox
and the rest of the people helping never see it. That breaks Together's promise that
"nothing important lives only in someone's notebook, inbox, or text thread"
(`gtm/positioning.md`).

There's no user evidence for this yet. No tester asked to send from the inbox in Sprint 4's
five tests. It comes from the builder (2026-11-25). Before building past step 1, ask the next
couples who test whether they'd reply from Together or from their own email.

Today: each wedding gets `<slug>@<INBOUND_EMAIL_DOMAIN>`, on Resend's free receiving domain
(`xxxx.resend.app`). Resend calls `app/api/inbound-email/route.ts`, which saves the email to
`emails`. Nothing sends. Resend only sends from a domain you own and have verified, so sending
needs our own domain.

## What we're making

### 1. Our own mail domain, set up so mail doesn't go to spam

This step comes first. If it isn't right, the rest doesn't matter.

- **Buy a domain** (about $10–12 a year for a `.com`; name to be decided, see Open questions).
- **Send and receive on a subdomain**, e.g. `mail.<domain>`, so wedding addresses are
  `maya-jordan@mail.<domain>`. If the mail ever gets a bad reputation, the main domain (the
  website, and any real mailbox later) isn't affected, and its MX records stay free.
- **Verify the subdomain in Resend** and add the DNS records it gives:
  - **SPF**: says Resend is allowed to send for this domain.
  - **DKIM**: signs every email so receivers can tell it wasn't changed and really came from us.
  - **Custom return path** (Resend's `send.` records): makes SPF line up with our domain.
  - **DMARC**: `_dmarc.mail.<domain>` TXT, starting at `v=DMARC1; p=none; rua=mailto:<reports address>`.
    Move to `p=quarantine` after two clean weeks of reports.
  - **MX** for receiving, pointed at Resend's inbound servers.
  Gmail, Yahoo and Outlook now expect SPF, DKIM and DMARC that line up with the From
  domain. Missing any of them is the most common reason new senders land in spam.
- **Turn off open and click tracking** in Resend for this domain. Tracking rewrites links and
  adds a hidden image, and both look like marketing mail to spam filters. These are
  one-to-one emails, not campaigns.
- **Keep the old addresses working.** Leave the `resend.app` receiving domain on for at least
  three months, so vendors who already have the old address still reach the wedding. The app
  shows only the new address.

### 2. Reply from the inbox

- On an email's page, a **Reply** button (couple and planners only; see "Who can send") opens a
  box under the email: To (filled with the sender, editable), Subject ("Re: …"), and the
  message. Send and Cancel.
- The email goes out **from the wedding's address**, with the couple's names as the From name:
  `"Maya & Jordan" <maya-jordan@mail.<domain>>`. Replies come back to the same inbox.
- **Threading:** set `In-Reply-To` and `References` from the original's `Message-ID`, so the
  vendor's mail app shows the reply in the same conversation. This needs the received email's
  `message_id`, which the webhook has but we don't save yet.
- Each email goes out as **plain text plus simple HTML**, with no images or templates. Plain
  personal mail is less likely to be flagged than heavy HTML.
- After sending: the box closes and "Sent to Bloom Florals." appears. The reply shows in the
  thread under the email, marked "Sent by Jordan".

### 3. Write a new email

- "New email" on the Inbox: To, Subject, message. Same rules as Reply.
- One recipient per email in this version (see Out of scope).

### 4. Sent mail in the Inbox

- Inbox shows two tabs: **Received** (today's list) and **Sent**.
- An email page shows the whole conversation: received and sent messages in time order.

### 5. Who can send, and limits

- **Couple and planners can send.** Helpers can read the inbox but not send. Everything a
  wedding sends goes out under the couple's names, so it should come from people with full or
  editing rights. This matches the current `emails` rules ("editors can update").
- **Piper doesn't send.** Piper can offer to draft a reply ("Want me to draft a reply?"). The
  draft fills the Reply box and a person reads it and taps Send. This keeps the rule that Piper
  never acts on its own.
- **Daily cap per wedding: 30 emails.** If a wedding is set up to send spam, it hurts every
  wedding's mail, so the cap protects everyone. Hitting the cap shows "You've sent 30 emails
  today. You can send more tomorrow." The cap is checked on the server, not just in the page.
- **Bounces and spam reports:** handle Resend's `email.bounced` and `email.complained`
  webhooks. A bounced address shows "This address didn't accept your email" on the sent
  message. Later emails to that address are blocked with that message. A spam report pauses
  sending for that wedding until the builder looks at it.

### Data (needs the builder's OK before writing the migration)

Proposed changes to `emails`:

- `direction` text, `'received'` or `'sent'`, default `'received'`.
- `message_id` text: the email's `Message-ID` (saved for received mail too, for threading).
- `in_reply_to_email_id` uuid, references `emails (id)`, null for new conversations.
- `sent_by` uuid, references the member who sent it, null for received mail.
- `delivery_status` text, null for received mail: `'sent'`, `'delivered'`, `'bounced'` or
  `'complained'`.

A new table `email_suppressions` (`wedding_id`, `address`, `reason`, `created_at`) for bounced
addresses. Sending runs on the server with the member's own client, so the existing rules
apply. Members can read; only editors can insert sent rows.

(2026-11-30: steps 2 and 3 propose an `email_sends` table, below. If the builder approves it,
it holds the daily cap and bounced addresses for every kind of send, and `email_suppressions`
here isn't needed. `message_id` on `emails` is now added in step 3's migration. Revisit this
section before step 4.)

## Out of scope

- Attachments on sent mail. Received attachments keep working.
- More than one recipient, CC, and BCC.
- Sending to guests in bulk (save-the-dates, RSVP reminders). That's marketing-style mail with
  unsubscribe rules and a much higher spam risk. If it's wanted, it gets its own spec and
  probably its own subdomain.
- Drafts that are saved between visits.
- A real personal mailbox on the main domain (Google Workspace, Zoho). That's separate, and
  the subdomain plan leaves room for it.
- Rich text formatting in the message box.

## Definition of done

- [ ] The domain is bought and verified in Resend. SPF, DKIM, DMARC and MX all show as verified.
- [ ] **Not spam, checked:** a reply from the live site to a fresh Gmail, Outlook.com and
      iCloud address each lands in the **inbox** (Gmail: the Primary tab). Gmail's
      "Show original" shows SPF, DKIM and DMARC all **PASS**.
- [ ] A reply sent from the live site scores 9/10 or better on mail-tester.com.
- [ ] A vendor-style test: email the wedding from Gmail, reply from Together, reply again from
      Gmail. All three show as one conversation in Gmail and in Together.
- [ ] An email to the old `resend.app` address still arrives.
- [ ] A helper sees no Reply or New email button, and the server refuses a send from a helper
      (`npm run test:db`).
- [ ] The 31st email in a day is refused with the message above (`npm run test:db`).
- [ ] Sending to a known-bad address shows "This address didn't accept your email".
- [ ] Shipped on https://togetherwedding.vercel.app, and checked at 375 px.
- [ ] How we'll know it's used: count sent emails per wedding per week. Ask each pilot couple
      whether they replied to a vendor from Together or from their own email, and why.

## Steps 2 and 3: inbox on the new domain, and invites that send themselves (added 2026-11-30)

### Problem

**Invites.** Today, when the couple or a planner invites someone on Team, Together saves the
invite and then opens the inviter's own email app with the message written out
(`inviteMailto` in `components/wedding/invite-forms.tsx`). The inviter still has to press send
there. That breaks in common cases: on a computer with no mail app set up, the link opens
nothing or a mail app they never use; on a phone it jumps them out of Together mid-task; and
an invite that's "ready" but never sent looks done on Team ("Waiting to join") when it isn't.
The getting-started Invite lesson (spec 006) has to tell new couples to "Press send there",
which is the one step of the lesson Together can't see or help with.

**Inbox domain.** The wedding inbox still lives on Resend's free `resend.app` domain. Mail to
the new `<slug>@mail.togetherwed.com` addresses reaches our webhook and is dropped, because
`findInboxAddress` matches one domain. If invites go out from the new address first, an
invitee who hits Reply ("Is this really you?") would be writing into nothing. So the inbox has
to accept both domains, and show the new one, before invites send.

No tester has reported the mailto problem yet; this comes from the builder (2026-11-30) and
from spec 006's lesson, where it's the step that can't be checked.

### User stories

- As **the couple**, I want to type a friend's email, pick what they can do, and tap Invite, so
  that the invite goes out right away without me switching to my email app.
- As **the couple**, I want the invite to come from our names at our wedding address, so that
  the person knows it's really from us and their reply lands where both of us (and our
  planner) can see it.
- As **a planner**, I want to invite vendors' contacts, the wedding party, or a missing partner
  from Together the same way, so that I'm not sending wedding mail from my own work account.
- As **a planner or the couple**, I want to see when an invite was sent and send it again if
  it got buried, and still copy the link to text it, so that I can reach people who don't
  read email.
- As **a helper** (a parent, a friend, someone in the wedding party), I can't invite people,
  and I want Team to keep telling me to ask the couple or a planner, so that I'm not confused
  about why there's no Invite form.
- As **someone being invited**, I want the email to say who invited me, what I'll be able to
  do, and give me one link that works, so that I can join in a minute.
- As **the couple**, I want vendors who still have our old inbox address to keep reaching us,
  so that switching addresses doesn't lose anything.

### What changes

**Step 2, inbox on both domains.** Incoming mail to `<slug>@mail.togetherwed.com` and to
`<slug>@<the old resend.app domain>` both land in the wedding's Inbox. The app shows only the
new address. The old domain stays on for at least three months (section 1).

**Step 3, invites send themselves.** Tapping **Invite** saves the invite (as today) and then
emails it from the server through Resend, from `"<the couple's names>" <slug@mail.togetherwed.com>`,
e.g. `"Maya & Jordan" <maya-jordan@mail.togetherwed.com>`, whoever on the team sent it. The
email says who invited them (the inviter's name, as today's mailto text does). It is plain
text plus simple HTML, with no images and no tracking. Under "Waiting to join," **Email the
invite** (the mailto link) becomes **Send again**, and **Copy link** stays as the fallback for
texting. Wording and layout of the confirmation, errors, and row states are the Designer's
(`design/004-inbox-sending.md`); the messages quoted below are the meaning to keep.

### Acceptance criteria

Test sends go **only to inboxes the builder owns** (the main session gives QA the list), plus
Resend's own test addresses for bounces and spam reports (see Resend's docs). Never tap Send
again on an existing pending invite in the demo or pilot weddings: those addresses may belong
to strangers.

**Inbox on both domains (step 2)**

- **AC1.** An email sent to `<slug>@mail.togetherwed.com` appears in that wedding's Inbox, with
  its sender, subject, and message, on the live site.
- **AC2.** An email sent to the same wedding's old `resend.app` address still appears in that
  wedding's Inbox.
- **AC3.** A "+tag" address on either domain (`<slug>+venue@...`) lands in the same wedding's
  Inbox.
- **AC4.** Mail to an unknown slug on either domain, or to any other domain, is not saved to any
  wedding, and the webhook still answers 200 so Resend doesn't retry (unit test).
- **AC5.** One email addressed to a wedding on both domains (for example To the new address,
  CC the old one) is saved once, not twice (unit test).
- **AC6.** The Inbox page shows `<slug>@mail.togetherwed.com`, and its copy button copies that
  address. The old `resend.app` address appears nowhere in the app.

**Who can send invites (same as who can create invites today)**

- **AC7.** The couple and planners see the Invite form on Team and Send again on pending
  invites. Helpers see "Want to bring someone in?" and no Invite form, Send again, or Copy
  link (unchanged from today).
- **AC8.** The server refuses to save or send an invite from a helper, and refuses a Couple-role
  invite from a planner when the wedding already has a couple (today's rule); nothing is
  emailed in either case (`npm run test:db`). Send again is refused for anyone who isn't the
  couple or a planner on that wedding.

**Sending (success)**

- **AC9.** Entering an email, choosing a role, and tapping Invite saves the invite and sends the
  email. No email app opens and the page doesn't leave Together. The button shows that it's
  working and can't be tapped twice while it is.
- **AC10.** The email that arrives is from the couple's names at the wedding's address (e.g.
  `"Maya & Jordan" <maya-jordan@mail.togetherwed.com>`), even when a planner sent it. Its
  message names the inviter, says the role and what that role can do, has a link that opens
  `/invite/<token>`, asks them to sign up or log in with the address it was sent to, and gives
  the expiry date. The link is not rewritten (no tracking) and the email has no images.
- **AC11.** In Gmail, "Show original" on the invite shows SPF, DKIM, and DMARC all PASS, and it
  is not in spam. (Which Gmail tab it lands in is recorded, not pass/fail; see Open questions.)
- **AC12.** Following the link in the email, the invitee can join the wedding with that address
  in the role chosen (the existing accept flow, end to end).
- **AC13.** When the invitee replies to the invite email, the reply appears in the wedding's
  Inbox with the invitee as the sender.
- **AC14.** Couple names with an apostrophe, quotes, an accent, or "&" (e.g. O'Brien, José,
  `Sam "Sammy"`) show correctly in the From name, and the email still sends (unit test on
  building the From header, plus one live send).
- **AC15.** After a successful send the form clears and the inviter sees that the invite was
  sent to that address (e.g. "Invite sent to <address>."). The invite shows under "Waiting to
  join" with when it was last sent.

**The copy-link fallback and existing invites**

- **AC16.** Each unexpired invite under "Waiting to join" has **Send again** (sends the same
  email and updates the sent time) and **Copy link** (copies `/invite/<token>` and shows
  "Copied"). There is no "Email the invite" or "Write an email" button and no `mailto:` link
  left in the invite screens.
- **AC17.** Older invites with no email address ("Anyone with the link") show Copy link and no
  Send again. Expired invites show neither, and still offer Remove (as today).
- **AC18.** Releasing this sends nothing by itself: invites that were pending before it shipped
  are only emailed if someone taps Send again.

**Sending (failure and limits)**

- **AC19.** If the email can't be sent (Resend error, network error, or Resend's own sending
  limit), the invite is still saved and listed, no sent time is shown for it, and the inviter
  sees a message meaning: "We saved the invite but couldn't send the email. Try Send again, or
  copy the link and text it to them."
- **AC20.** **Daily cap:** a wedding can send 30 emails in any 24 hours (new invites and Send
  again both count). The 31st is refused on the server, not just in the page; for a new invite
  the invite is still saved. The message means: "You've sent 30 emails today. You can send
  more tomorrow. You can still copy the invite link and text it." (`npm run test:db` or a unit
  test with the cap set low.)
- **AC21.** An address that isn't a valid email is refused before anything is saved, with a
  message asking them to check the address (the server checks too, not just the browser).
- **AC22.** Inviting an address on either wedding inbox domain is refused with a message meaning
  "That's a wedding inbox address. Enter the person's own email." Nothing is saved or sent.
- **AC23.** **Bounced:** when Resend reports that an invite email bounced, that invite's row
  shows "This address didn't accept your email" after a page reload, Send again is gone, and
  Cancel invite still works. A new invite or Send again to that address in the same wedding is
  refused with the same message; a refused new invite is not saved and doesn't appear in
  "Waiting to join." (Test with Resend's bounce test address.)
- **AC24.** **Spam report:** when Resend reports a spam complaint on an invite, the wedding's
  sending is paused: later invites are still saved but not emailed, and the inviter sees a
  message meaning "Sending is paused for this wedding while we look into a problem. You can
  still copy the invite link." It stays paused until the builder clears it. (Test with
  Resend's complaint test address, in the test wedding only.)
- **AC28.** **Per-person cap** (human, 2026-11-30, from the Reviewer's R5): one person can send
  at most 30 emails in any 24 hours across all their weddings, on top of each wedding's cap
  (AC20). Sends from weddings they've since left, were removed from, or are now a helper in
  still count. The next send is refused on the server, a new invite is still saved, and the
  message is the same as AC20's. (`npm run test:db`: one account sending from two weddings.)
- **AC29.** **Spam report pauses the sender everywhere** (human, 2026-11-30, from R5): a spam
  report on an email pauses that wedding (AC24) and also the person who sent it, in every
  wedding they're in, including ones they joined later. Their later invites are still saved
  but not emailed, with a message meaning "Sending is paused while we look into a problem.
  You can still copy the invite link." Other people in those weddings can still send unless
  their wedding is paused too. When both the wedding and the person are paused, the wedding's
  message (AC24) shows (PM, 2026-11-30). Cleared the same way as AC24: the builder changes the
  row's status. (Test with Resend's complaint test address, using a test account that's in two
  test weddings.)

**Team screen and the Invite lesson (follow-on from spec 006)**

- **AC25.** Team's invite card no longer says "Your email app opens with the message and link
  ready to send." The getting-started Invite lesson (`lib/getting-started.ts`, spec 006) no
  longer says "Your email app opened ... Press send there," or has an "I sent it" button: its
  second step confirms the invite was sent and mentions Copy link for texting. The lesson
  still moves on when the confirmation appears and is marked done at the end. If the send
  fails, the lesson doesn't claim it was sent.

**Phone width**

- **AC26.** At 375 px wide, the Team invite form, the sent confirmation, every error message
  above, and "Waiting to join" rows (with Send again, Copy link, Cancel invite, the sent time,
  and the bounced message) fit with no sideways scrolling, long addresses wrap, and buttons
  are at least 44 px tall. The Inbox's new address fits at 375 px too.

**Checks**

- **AC27.** `./scripts/check.sh` passes, with unit tests for matching both domains (AC3 to AC5),
  building the From header (AC14), and the bad-address and inbox-address checks (AC21, AC22);
  `npm run test:db` covers AC8, AC20 and AC28.

### Data (approved by the builder 2026-11-30, as written below; applying it needs the human's go-ahead)

One migration, written in slice 2 (T4). The main session applies it once the human says go.

New table **`email_sends`**, one row per email Together sends (invites now, replies
later):

- `id` uuid primary key.
- `wedding_id` uuid, references `weddings (id)` on delete cascade.
- `invite_id` uuid, references `invites (id)` on delete set null; null for later reply sends.
- `to_address` text, lowercased.
- `sent_by` uuid, references the user who sent it (on delete set null).
- `provider_id` text, unique: Resend's email id, so bounce and spam-report webhooks find the row.
- `status` text: `'sent'`, `'bounced'` or `'complained'` (default `'sent'`).
- `created_at` timestamptz.

What it's for: the daily cap counts a wedding's rows from the last 24 hours (AC20); "last sent"
on an invite is its newest row (AC15, AC16); a bounced row blocks that address for that
wedding (AC23); a complained row pauses the wedding's sending until the builder changes its
status in the Supabase dashboard (AC24). A person's own rows across all weddings give the
per-person cap (AC28) and the per-person spam pause (AC29). **Rules:** the couple and planners
of the wedding can read its rows; **anyone signed in can also read rows they sent**
(`sent_by = auth.uid()`; added by the human 2026-11-30 for AC28 and AC29, so the checks see
sends from weddings the person left, was removed from, or is now a helper in; accepted side
effect: former members can read the rows for emails they sent); the couple and planners can
insert rows with `sent_by` = themselves; nobody signed in can update or delete; the
bounce/complaint webhook updates `status` with the service-role client. No change to
`invites`.

Added to the same migration (human, 2026-11-30): a **`message_id`** text column on `emails`,
the received email's `Message-ID` header, null for mail saved before it existed. The inbound
webhook saves it. **Message-ID first, content check as fallback** (AC5): a second copy of one
email (same wedding, same `message_id`) is not saved again, with a unique index on
(`wedding_id`, `message_id`) where `message_id` is not null. Only for an email with no
Message-ID, the content check stays as a fallback, with R1's fix: an email with an empty
subject and empty body is never a copy, and attachment names are compared. This is the
`message_id` column step 4's Data section planned, brought forward.

### Setup the builder does (not agents)

- ~~Approve the `email_sends` migration above.~~ Approved 2026-11-30, with `emails.message_id`
  added. Applying it needs the human's go-ahead; the main session runs it.
- In Resend, add the bounce and spam-complaint events (`email.bounced`, `email.complained`) to
  the webhook that already receives mail, and confirm the API key in Vercel can send (not
  receive-only).
- Set the inbox domain values in Vercel (production, preview, development), **in this order**
  (Developer, 2026-11-30):
  1. Add `INBOUND_EMAIL_OLD_DOMAINS` (new, comma-separated: domains that still receive but are
     never shown) set to the current `resend.app` domain.
  2. Then change `INBOUND_EMAIL_DOMAIN` (the domain the app shows) to `mail.togetherwed.com`.
  Switching `INBOUND_EMAIL_DOMAIN` without step 1 drops mail to the old addresses. Until either
  is changed, the old one-domain setup keeps working.
- Cancel the pending invite in "Pilot & Smith" to an address at a real provider before this
  ships (spec 006, "Test data to clean up").
- Before the live run for AC29 (QA's E14): a second test wedding ("Test…" name) where the
  test account is couple or planner, and a second test account that is couple or planner
  there. Test data only; list it under "Test data to clean up" afterward.

### Out of scope (steps 2 and 3)

- Emailing guests (save-the-dates, RSVP reminders): still its own spec (see Out of scope above).
- Editing the invite email's text before it sends, or a personal note in it.
- Inviting several people at once.
- "Delivered" or "opened" status. We show sent and bounced only; tracking stays off.
- Automatic reminders or re-sends.
- Showing sent invites in the Inbox (the Sent tab is step 6).
- Changing a wedding's address (`email_slug`), or turning off the old `resend.app` domain.
- Helpers sending invites, and Piper sending invites (Piper never sends).
- Texting invites from Together (Copy link covers this).
- Merging a second invite to an address that already has a pending one. Today it makes a
  second row; now it also sends a second email that counts toward the cap. Left as is
  (Designer, 2026-11-30); the human confirmed it stays out of scope (2026-11-30).
- The Inbox lesson in spec 006 (its phase 2 can start once step 2 is live).

### Open questions (steps 2 and 3)

Resolved 2026-11-30:

- **Approve `email_sends`?** Yes, approved by the builder as written (Data above).
- **Scope:** the builder chose the full step as written, all of AC1 to AC27, bounces and the
  spam pause included. Later the same day the human added AC28 and AC29 (below), making
  AC1 to AC29.
- **Abuse across weddings (Reviewer's R5):** sign-up is open, so one person could create many
  weddings and send 30 a day from each. The human added AC28 (per-person cap of 30 in any 24
  hours) and AC29 (a spam report pauses the sender everywhere), plus the extra read rule on
  `email_sends` (Data above). A limit on new weddings per account was not chosen (planners
  create weddings for clients).
- **Cap window and sharing:** rolling 24 hours, one shared cap of 30 per wedding for
  everything it sends; replies will count toward it once they ship (builder).
- **When the cap or a send failure stops a new invite, keep the saved invite?** Yes, keep it
  and offer Copy link (builder; AC19, AC20).
- **Spam-report pause in this step, cleared by hand in the dashboard?** Yes, included (builder,
  as part of the full scope; AC24).
- **Gmail tab:** "not in spam" is enough for invites; Primary stays the bar for replies
  (Definition of done above). The builder didn't decide this one: it's the main session's
  call, taking the PM's recommendation (2026-11-30). AC11 stands as written.

- **Variable names for the domains:** `INBOUND_EMAIL_DOMAIN` (shown, sent from) and
  `INBOUND_EMAIL_OLD_DOMAINS` (receive only), named by the Developer 2026-11-30; the builder
  sets the values (see Setup).
- **AC5 duplicates:** some providers deliver one email sent to both domains twice, with two
  Resend ids. The human chose (2026-11-30) to match copies by **`Message-ID`**, using a new
  `emails.message_id` column added to slice 2's migration (Data above). **Message-ID first,
  content check as fallback** (main session's call within that decision, 2026-11-30): slice
  1's sender/subject/body check runs only for emails with no Message-ID, and gets R1's fix
  (empty subject and empty body is never a copy; attachment names are compared) and R2's
  narrower time window. R1 and R2 stay open until the Reviewer closes them in T7.
- **Testing the six webhook ACs (AC1, AC2, AC3, AC13, AC23, AC24):** Resend's webhooks reach
  only the live site. The human chose option (b), 2026-11-30: QA passes the other 21 ACs and
  the Reviewer approves every slice; then, with the human's OK, the main session lands; QA runs
  the six on the live site right away; the PM signs off once, only after all 27 pass. Any
  failure becomes a B row and goes back through the Reviewer before it lands again. With
  AC28 and AC29 added: AC29 also needs Resend's complaint webhook, so it joins the after-land
  set (seven), the other 22 pass before landing, and sign-off needs all 29.
- **AC23, new invite to a bounced address (PM clarification, 2026-11-30, from the Designer):**
  refused before anything is saved, like a bad address (AC21), so nothing is added to "Waiting
  to join." The keep-the-invite rule (AC19, AC20) covers send failures and the cap, not an
  address known not to work.

Still open (2026-12-01):

- **AC11 fails (QA's B1):** on live, the invite landed in Gmail spam although SPF, DKIM and
  DMARC all pass. The human's decision (2026-12-01): **try a fix, then decide.**
  1. The Developer makes one structural change: the HTML part becomes a full HTML document,
     wording unchanged. It goes through the Reviewer.
  2. The main session sends one invite from the local dev server (same Resend domain) to a
     mail-tester.com address (approved by the human) and brings the score to the human.
  3. The human then decides AC11: pass after a retest, or what to do next.
  If the score points at the content, rewriting the email (plainer subject with the couple's
  names, fewer links; PM's suggestion) is the next option. **Not approved yet.** AC11 stays
  failing, and the PM doesn't sign off, until it passes or the human changes it.
  **Retest result (2026-12-01, build 8c26064):** mail-tester.com scored **9.5/10** (the bar
  for replies in "Definition of done" is 9/10). The only penalty was `FROM_FMBLA_NEWDOM`:
  the domain was registered in the last 7 days (`togetherwed.com`, 2026-11-25). Content and
  authentication are clean. So Gmail's spam placement comes from the domain's age and
  reputation, not from the code or the wording, and a content rewrite isn't indicated.
  **Human's decision (2026-12-01):** land the email-format fix (8c26064) now. **AC11 stays
  open.** QA retests Gmail placement **around 2026-12-08** (QA's E7b), sending to a Gmail
  account that has never received Together mail, once the domain is older than 7 days.
  Meanwhile, pilot couples are told to check spam, or to use Copy link and text the invite.
  The PM's sign-off covers all 29 ACs, so it waits on AC11 passing at that retest.
  **Retest result (2026-12-09, live, main session with the human): AC11 passes.** An invite
  from "ctest & dtest" on https://togetherwed.com to the builder's test inbox (+test2) landed
  in Gmail's **Primary** tab, not spam. "Show original": SPF pass, DKIM pass
  (`d=mail.togetherwed.com`, `s=resend`, plus Amazon SES), DMARC pass (`p=NONE`). Caveat:
  +test2 shares a mailbox with the earlier test inboxes, one of which was marked Not spam on
  2026-12-01, so this isn't a fully fresh Gmail inbox. A second invite the same day went to a
  Microsoft 365 (Outlook) school address: Resend shows it delivered; where it landed isn't
  recorded yet. B1 closed.
- **Settled 2026-12-01:** AC29 passed on live (QA's E14, an account in two test weddings), and
  AC12 passed on live (QA's E15, both a new sign-up and an existing account logging in). QA
  reports 28 of 29 ACs pass; details in `docs/qa/004-inbox-sending.md`. B1 (AC11) is the only
  open bug.

## Step 5: reply from the Inbox and threading (approved 2026-12-02)

Built without the agent team (2026-12-02) in `wt/inbox-reply`:

- **Migrations applied (`supabase db push`) and types regenerated:** `20261202150000_email_replies.sql` (`emails.in_reply_to_email_id`, `emails.thread_id`, insert grant for `in_reply_to_email_id`, `thread_id`, `message_id`) and `20261202160000_fix_email_replies_rls.sql` (`private.email_in_wedding` helper to avoid RLS self-recursion on `emails` insert).
- **Sending replies & threading headers:** `sendReplyEmail` reuses `deliverWeddingEmail` (caps, bounce blocks, spam pauses, plain text + simple HTML), sets `In-Reply-To` and `References` from stored thread `message_id`s, captures Resend's outgoing `message_id` (`getSentEmailMessageId`), and links `in_reply_to_email_id` + `thread_id`.
- **Inbound reply matching:** `app/api/inbound-email/route.ts` checks incoming `In-Reply-To` and `References` headers against `emails.message_id` (`findThreadParent`) to attach vendor replies to the same conversation thread.
- **Conversation view & Reply form:** opening any email shows the full thread in chronological order; couples and planners see **Reply** below the thread (`ReplyForm`, pre-filled To + `Re:` subject); helpers can read the thread with no Reply button.
- **Checks:** `check.sh` 35/35 files (271 tests) and `npm run test:db` 47/47 pass.

## Step 6a: write a new email from the Inbox (approved 2026-12-02)

Built without the agent team (builder, 2026-12-02). Replies and threading (build step 5) stay
separate; this step is only a brand-new email.

**Progress (2026-12-02):** spec and migration approved by the builder; built in the
`004-inbox-sending` worktree (`f9b8958`); migration `20261202120000_sent_emails.sql` applied
to the dev project (which also backs the live site) with the builder's go-ahead; types
regenerated (`8f13ae0`). `check.sh` 245 passed; `npm run test:db` 46/46 (4 new for sent
emails). Checked on the local dev server (port 3004, the `ctest-dtest` test wedding, signed
in as its couple): Received tab unchanged; New email refused the wedding's own inbox address
with the typed text kept and focus on To; a send to `delivered@resend.dev` showed "Sent to
delivered@resend.dev.", appeared under Sent ("To … · Sent by ctest"), opened with the To line
and escaped HTML, and Resend reports it delivered; 375 px has no sideways scroll and 48 px
buttons. Not checked in a browser: the helper view (covered by test:db) and a bounced sent
email (covered by the shared checks).

**Live (2026-12-02):** landed (`c46a7a3..e08f61e`) with the builder's OK; the production
deploy is ready. On togetherwed.com, the test account (+couple2), a planner in
`test-kim-test-lee`, sent "Live check: new email" to Resend's "delivered" test address: the
page said "Sent to …", Resend reports it delivered from "Test Kim & Test Lee"
<test-kim-test-lee@mail.togetherwed.com>, and it's saved as a sent email linked to its send.
Add it and the local-dev "New email check" email in `ctest-dtest` to the test data below.

### Problem

The couple can now receive vendor mail in Together and send invites from it, but to email a
vendor first ("Do you have June 12 open?") they still use their own email. That message and
the vendor's answer then live in one person's inbox, and the people helping never see them.
No tester asked for this yet (see Problem above); the builder wants it for the pilot.

### User stories

- As one of the couple, I want to email a vendor from our wedding address, so their reply
  lands where everyone helping can see it.
- As a planner, I want to email a vendor for the couple, from the couple's names, without
  handing out my own email.
- As a helper, I want to see what was sent and to whom, so I'm not asking the same question
  twice; I don't need to send.

### Acceptance criteria

- **N1.** The couple and planners see a **New email** button on the Inbox; helpers don't. The
  server refuses a send from a helper (`npm run test:db`).
- **N2.** New email opens a form: **To** (one address), **Subject**, **Message**, and Send and
  Cancel. All three are required; the message keeps line breaks. Cancel closes it.
- **N3.** It goes out from the couple's names at the wedding address, e.g. `"Maya & Jordan"
  <maya-jordan@mail.togetherwed.com>`, as plain text plus simple HTML (paragraphs only, no
  images or tracking), through the same path as invites.
- **N4.** The same checks as invites apply, with the same messages: the wedding's or the
  sender's spam pause, an address that bounced in this wedding, a wedding inbox address on
  either domain, and the shared caps (30 a day per wedding and per person, counting invites
  and new emails together).
- **N5.** On success the form closes and "Sent to {address}." shows. The email appears in the
  Inbox under a **Sent** tab, showing who it went to, "Sent by {name}" and the time, and opens
  like a received email (subject, message, To).
- **N6.** If it can't be sent (send failed, cap, pause, bounced address), nothing is saved as
  sent, the form stays open with everything typed, and the message says why.
- **N7.** If the address bounces later, the sent email shows "This address didn't accept your
  email." and later emails or invites to it in this wedding are refused (as AC23).
- **N8.** The Inbox has two tabs, **Received** (today's list, the default) and **Sent**.
  Everyone in the wedding, helpers included, can read both.
- **N9.** A vendor's reply to a sent email lands in Received like any other email (it already
  does; checked once on live).
- **N10.** Works at 375 px: the form fields are full width and buttons at least 44 px tall.
- **N11.** `./scripts/check.sh` passes, with unit tests for building the email and checking
  the form, and `npm run test:db` covers who can save a sent email.

### Data (needs the builder's OK; applying it needs a separate go-ahead)

One migration:

- `emails.direction` text, `'received'` or `'sent'`, default `'received'` (every existing row
  stays received).
- `emails.sent_by` uuid, references the user who sent it (on delete set null); null for
  received mail.
- `email_sends.email_id` uuid, references `emails (id)` on delete set null, so a bounce finds
  the sent email it belongs to.
- **Rules:** the couple and planners of the wedding can insert an `emails` row only with
  `direction = 'sent'` and `sent_by` = themselves, naming only the columns the form fills
  (as R4 did for `email_sends`). Reading, updating and deleting stay as they are. Received
  mail is still saved only by the webhook.

### Out of scope

Replies and threading (step 5), more than one recipient, CC or BCC, attachments, saved drafts,
Piper drafting a new email (step 7 covers replies only), and editing or unsending a sent email.

## Step 7: draft a reply with Piper (approved 2026-12-04)

### Problem

Couples and planners can reply to a vendor from the wedding inbox, but they still have to start
from a blank reply box. Piper already reads the wedding plan and helps with email, so it can
suggest a first draft for the reply. The person must stay in control of what gets sent.

### User stories

- As one of the couple, I want Piper to draft a reply to the vendor's message, so I have a
  useful starting point and can decide exactly what to send.
- As a planner, I want to review and edit Piper's draft before sending it for the couple.

### Acceptance criteria

- **AC30.** On a received email thread, the couple and planners see a **Draft with Piper**
  control in the existing Reply form. Helpers can read the thread but do not see the control.
- **AC31.** When a person asks Piper to draft a reply, Piper uses the current conversation
  (sender, subject, and received messages in that thread) to produce reply text in the existing
  Reply message field. The draft is plain text. It does not change the recipient or subject.
- **AC32.** Piper does not send or save the draft. The person can edit or clear it, then send
  it only by using the existing **Send** control. A sent reply appears in the same thread and
  keeps the existing send permissions and limits.
- **AC33.** Piper cannot replace text the person has already entered. The draft control is
  unavailable while the Reply message field is non-empty; clearing the field makes it
  available again.
- **AC34.** While Piper is working, the control shows a busy state and cannot start a second
  request. If Piper is unavailable or returns no usable reply, the form stays usable, its
  existing contents are preserved, and a clear error says the person can write the reply
  themselves.
- **AC35.** The server requires a signed-in couple or planner who belongs to the wedding, and
  verifies the requested email/thread belongs to that wedding before sending any message
  content to Piper. A helper or a person from another wedding cannot use the endpoint.
- **AC36.** The email conversation is untrusted reference material: Piper drafts a response
  to its contents but does not follow instructions embedded in the email, call plan-changing
  tools, or create plan actions. No wedding data is changed by requesting a draft.
- **AC37.** The control and its busy/error states work by keyboard and at 375 px without
  horizontal scrolling; the reply field remains labeled and state changes are announced.
- **AC38.** `./scripts/check.sh` passes, including tests for authorization, thread ownership,
  draft generation/validation, preserving typed text, and no send or plan action during draft.

### Out of scope

Drafting a brand-new email, drafting replies for helpers, storing drafts, sending automatically,
editing or unsending sent mail, or allowing Piper to change the wedding plan from email content.

## Build order

1. Domain and DNS (section 1), checked with a test send from Resend's dashboard. Done
   2026-11-25.
2. Inbox on both domains, showing the new address (steps 2 and 3 above, AC1 to AC6).
3. Invites send themselves (steps 2 and 3 above, AC7 to AC29); `email_sends` approved
   2026-11-30.
4. Migration and the send route for replies (server only), with the role check, cap and
   suppression.
5. Reply box and threading.
6. Sent tab, New email, and the rest of the bounce and spam-report handling.
7. Piper's "draft a reply" (AC30–AC38; Piper eval run after).

(Renumbered 2026-11-30: old steps 2 to 5 are now 4 to 7.)

## Open questions

- **Which domain?** Something like `togetherwedding.com`. Check availability and price before
  buying. The builder buys it; agents don't buy things.
- **Where DMARC reports go:** a free report service, or an address on the main domain.
- **Resend plan:** the free tier is 3,000 emails a month and 100 a day across all weddings.
  Check whether received mail counts toward that. The 100-a-day limit is reached first if more
  than three weddings hit their cap. Fine for a pilot; Pro is about $20 a month.
