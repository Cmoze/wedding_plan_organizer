# Design 004: Inbox on the new domain, and invites that send themselves

**Spec:** `specs/004-inbox-sending.md`, section "Steps 2 and 3" (AC1 to AC29; AC28 and AC29
added 2026-11-30).
**Task:** T1 in `docs/tasks/004-inbox-sending.md`.
**Date:** 2026-11-30. **Owner:** Designer (the only editor of this file).

Covers the screens and copy for AC6, AC7, AC9, AC10 (the email's text), and AC15 to AC26.
AC1 to AC5, AC8, AC11 to AC14 and AC27 are server behavior with no new screen; the AC map at
the end says where each one shows up, if anywhere.

Examples use the demo wedding, Maya & Jordan (slug `maya-jordan`), and made-up addresses at
`example.com`. Wherever this doc shows "Maya & Jordan", the code uses `weddingTitle(wedding)`;
for a wedding with one partner name that is just "Maya".

## What exists today, and what's reused

Nothing new is needed. Everything below is built from what's already in `components/wedding/`:

| Piece | Where it is | Used for |
|---|---|---|
| `Card`, `CardTitle`, `Field`, `Badge`, `FormMessage` | `ui.tsx` | Team cards, the form, row badges, error and status messages |
| `inputClass`, `primaryButtonClass`, `secondaryButtonClass`, `quietButtonClass` | `ui.tsx` | Same styles as today; all are 44 px or taller |
| `InviteForm` | `invite-forms.tsx` | Kept; the mailto effect goes, the result panel changes |
| `InviteLinkActions` | `invite-forms.tsx` | Kept for **Copy link**; the mailto link becomes **Send again** |
| `TeamSection` | `sections/team.tsx` | Card copy changes; each "Waiting to join" row gains a sent line and states |
| `LocalDateTime` / `formatDateTimeInZone` | `inbox-client.tsx`, `lib/time-zone.ts` | "Sent Dec 1, 2026, 3:42 PM" in the viewer's time zone |
| `ForwardingCard`, `CopyButton` | `sections/inbox.tsx`, `inbox-client.tsx` | The Inbox address; only the domain and one line of copy change |
| The lesson coach and `INVITE` lesson | `getting-started.tsx`, `lib/getting-started.ts` | Step 1 now waits for either result panel; step 2 has two versions |
| Lucide icons `Send`, `Copy`, `Check`, `CircleAlert` | already a dependency | Send again, Copy link, Copied, bounced |

`inviteMailto` and the `Mail` icon import are deleted (AC16). Its text moves to the server,
rewritten below under "The invite email".

## 1. User flow

### A. The couple or a planner invites someone (Team)

1. They open **Team**. The first card is "Invite someone" (or "Invite the couple" when no
   partner has joined).
2. They type an email in **Their email** and pick **What they can do**.
3. They tap **Invite**. The button reads "Sending..." and can't be tapped again. The page stays
   put; no email app opens.
4. One of these happens:
   - **Sent.** The form clears. A panel under the form says "Invite sent to
     aunt.linda@example.com." with a **Copy link** button for texting it too. The invite shows
     under **Waiting to join** with "Sent Dec 1, 2026, 3:42 PM". Done.
   - **Saved but not sent** (send failed, daily cap, or sending paused). The form clears, the
     invite is listed under Waiting to join with no sent time, and a panel explains what
     happened, with **Copy link** (and **Send again** when trying again could work). They can
     text the link, try again, or leave it for later.
   - **Refused, nothing saved** (not an email address, a wedding inbox address, an address
     that bounced before, or a role they can't give). The form keeps what they typed, an error
     says what to fix, and focus goes back to the email box. They fix it and tap Invite again,
     or leave.
5. Ways out at any point: leave Team (nothing is saved unless Invite was tapped), or **Cancel
   invite** on the row afterwards.

### B. Following up on a pending invite (Waiting to join)

1. They find the person under **Waiting to join**. Each row shows the address, the role, when
   it was last sent (if it was), and how long the link works.
2. They tap **Send again**: the button reads "Sending...", then the row shows "Invite sent
   again." and the sent time updates. Or a message explains why not (same messages as A4).
3. Or they tap **Copy link**, see "Copied", and paste the link into a text.
4. If the address bounced, the row says so, Send again is gone, and they can **Copy link** or
   **Cancel invite** and invite a corrected address.
5. Expired invites only offer **Remove** (unchanged).

### C. A helper on Team

Unchanged: they see "Want to bring someone in?" and no form, no Waiting to join, no Send
again or Copy link. They leave by any other menu item.

### D. The person being invited

1. An email arrives from "Maya & Jordan" <maya-jordan@mail.togetherwed.com>.
2. They tap the link, which opens `/invite/<token>`, and sign up or log in with that address
   (the existing accept flow, unchanged).
3. Or they hit Reply ("Is this really you?"), and the reply lands in the wedding's Inbox.
4. Or they ignore it; the link stops working on the date in the email.

### E. The Inbox address

The couple, a planner, or a helper opens **Inbox** and sees the wedding's address on the new
domain, with **Copy address**. Nothing else in the flow changes.

### F. The Getting started Invite lesson

1. Step 1 lights up the Invite form: "Bring in your people".
2. They tap Invite. A refused address keeps them on step 1 (the result panel never appears).
3. Step 2 lights up the result panel: "Your invite is on its way" if it sent, or "Text them
   the link instead" if it was saved but not sent. They tap **Got it**.
4. The lesson is done: "You've invited your first person. You'll see them on Team as soon as
   they join."
5. Ways out: **Stop** (top of the coach card) at any step, **Skip this step** on step 1.

## 2. Screens

### 2.1 Team: the invite card (couple and planners)

```
┌─ Card ─────────────────────────────────────────────────────────┐
│ Invite someone                                   (CardTitle)   │
│ Add their email and choose what they can do. We'll email the   │
│ invite for you, from Maya & Jordan.                            │
│ [paused notice, only when sending is paused — see 3.1]         │
│                                                                │
│ Their email              What they can do                      │
│ [aunt.linda@example.com] [Helper        v]  [ Invite ]         │
│   (stacks to one column under 640 px; Invite is full width)    │
│                                                                │
│ Helper: Adds ideas and photos, comments, and updates tasks...  │
│ Planner: Can add and change everything: tasks, budget, ...     │
│                                                                │
│ [error message (FormMessage error), when refused]              │
│ [result panel, after Invite: sent / saved-not-sent]            │
└────────────────────────────────────────────────────────────────┘
```

- Main action: **Invite** (`primaryButtonClass`).
- Order is today's order: description, form, role list, then the error or result panel.
- Placeholder changes from `aunt.linda@gmail.com` to `aunt.linda@example.com`, so the
  example can't be someone's real address.
- The wrapper keeps `data-tour="invite-form"`. The old `data-tour="invite-ready"` panel is
  replaced by two panels: `data-tour="invite-sent"` and `data-tour="invite-not-sent"` (see 2.5).

### 2.2 Team: "Waiting to join" (couple and planners)

Same card and list as today. Each row:

```
┌ row ───────────────────────────────────────────────────────────┐
│ aunt.linda@example.com                     (lg, semibold,      │
│                                             wraps anywhere)    │
│ [Helper]  Sent Dec 1, 2026, 3:42 PM · Link works until         │
│           Mon, Dec 14, 2026                                    │
│ [bounced line, when it bounced — see 3.3]                      │
│                                                                │
│ [ ➤ Send again ] [ ⧉ Copy link ]  Cancel invite                │
│ [row message: "Invite sent again." or an error — see 3.3]      │
└────────────────────────────────────────────────────────────────┘
```

- Address on the first line; badges and times on the second; actions after. On wide
  screens (`lg`) the actions sit to the right, as today.
- **Send again** and **Copy link** use `secondaryButtonClass` with icons `Send` and `Copy`.
  **Cancel invite** / **Remove** stay `quietButtonClass` (44 px).
- The sent part ("Sent ...") and the expiry part are separate `<span>`s in the existing
  `flex flex-wrap` line, so they wrap as whole phrases on a phone. The " · " is not needed
  between wrapped spans; use `gap-x-3` and no separator character.
- The sent time is the newest `email_sends` row for the invite whose send went through,
  shown with `LocalDateTime` (viewer's time zone, `ctx.timeZone`).

### 2.3 Team: helpers

Unchanged:

```
┌─ Card ─────────────────────────────────────────────────────────┐
│ Want to bring someone in?                                      │
│ Ask Maya & Jordan or a planner to send them an invite.         │
└────────────────────────────────────────────────────────────────┘
```

No Waiting to join card, no Send again, no Copy link (AC7).

### 2.4 Inbox: the address card

`ForwardingCard`, same layout. The address shown is `maya-jordan@mail.togetherwed.com`
(from `INBOUND_EMAIL_DOMAIN`); the old `resend.app` address isn't shown anywhere (AC6).

```
┌─ Card (bg #f6f7f1) ────────────────────────────────────────────┐
│ Your wedding email address                                     │
│ Forward any vendor email here, or give it to vendors directly. │
│ Forward registry "someone bought you a gift" emails too, and   │
│ Piper can add them to your gift list. Everyone on your wedding │
│ team will see them in this inbox.                              │
│ When someone replies to an invite you sent from Team, their    │
│ reply shows up here too.                                       │
│                                                                │
│ [ maya-jordan@mail.togetherwed.com ]  [ ⧉ Copy address ]       │
│                                                                │
│ 1. Open the email from your vendor.                            │
│ 2. Choose Forward.                                             │
│ 3. Paste this address in the "To" box and send.                │
└────────────────────────────────────────────────────────────────┘
```

- One new sentence (bolded above as its own line, but it's the same paragraph's last
  sentence, not a new element). Show it only to the couple and planners (`ctx.canEdit`), since
  helpers can't invite.
- Wrapping: replace `break-all` on the `<code>` with a `<wbr>` right before the "@"
  (`maya-jordan<wbr>@mail.togetherwed.com`) plus `overflow-wrap:anywhere` as the fallback.
  At 375 px it reads as two clean lines, "maya-jordan" and "@mail.togetherwed.com", instead
  of breaking mid-word. `CopyButton` still copies the address with no `<wbr>`.

### 2.5 Result panels under the invite form

Two panels, both full width under the form, replacing today's "Invite ready" box:

- **Sent panel** (`data-tour="invite-sent"`, `role="status"`, tone like today's box:
  `bg-[#f4e7eb] text-[#6f1d37]`):
  ```
  ✓ Invite sent to aunt.linda@example.com.
    If they reply, you'll see it in your Inbox. Want to text it too?
    [ ⧉ Copy link ]
  ```
- **Saved-but-not-sent panel** (`data-tour="invite-not-sent"`, `role="alert"`, warn tone:
  `bg-[#f8e7dc] text-[#8a3f1d]`, `CircleAlert` icon):
  ```
  ⚠ We saved the invite but couldn't send the email.
    Try Send again, or copy the link and text it to them.
    [ ➤ Send again ] [ ⧉ Copy link ]
  ```
  The words and buttons change with the reason (3.1). The panel's **Send again** retries this
  same invite; on success the panel turns into the Sent panel.

Both panels stay until the next Invite tap or until the person leaves Team.

### 2.6 The Invite lesson coach (Getting started)

The coach card is unchanged in look (bottom sheet on phones, beside or under the lit-up spot
on wider screens). Only the steps' words and conditions change (copy in 4.6).

## 3. States

### 3.1 Invite form

| State | What shows | Form values | Button | Announced |
|---|---|---|---|---|
| **Ready** (empty) | Card, form, role list | Empty email, default role | "Invite", enabled | — |
| **Sending** | Same, nothing else changes | Kept | "Sending...", disabled, `aria-busy="true"` on the form | Nothing until the result (avoids double announcements) |
| **Sent** | Sent panel (2.5) | Cleared, role back to default | "Invite" | "Invite sent to aunt.linda@example.com." (`role="status"`) |
| **Saved, send failed** (Resend error, network error between our server and Resend, Resend's own limit) | Saved-not-sent panel, failure copy, **Send again** + **Copy link** | Cleared (the invite is saved; re-submitting would make a second one) | "Invite" | Panel text (`role="alert"`) |
| **Saved, daily cap reached** | Saved-not-sent panel, cap copy, **Copy link** only | Cleared | "Invite" | Panel text |
| **Saved, sending paused** | Saved-not-sent panel, paused copy, **Copy link** only | Cleared | "Invite" | Panel text |
| **Refused: empty email** | `FormMessage` error under the role list | Kept | "Invite" | Error (`role="alert"`); focus to email box |
| **Refused: not an email** | `FormMessage` error | Kept | "Invite" | Error; focus to email box, `aria-invalid="true"` |
| **Refused: wedding inbox address** (either domain) | `FormMessage` error | Kept | "Invite" | Same |
| **Refused: address bounced before** in this wedding | `FormMessage` error | Kept | "Invite" | Same |
| **Refused: role not allowed** (planner picks Couple when a couple exists; a helper on a stale page) | `FormMessage` error | Kept | "Invite" | Error; focus stays on the button |
| **Couldn't reach Together** (the browser's request itself failed, e.g. offline) | `FormMessage` error | Kept | "Invite" | Error |
| **Paused, known on load** | A notice under the card description (below), then the form as usual | — | "Invite" | Read in page order, not announced |

Notes for the Developer:

- "Kept" means the typed email and role are still there after the action returns. React
  resets a form after its action runs (AGENTS.md, Lessons learned), so return the submitted
  values in the state and use them as `defaultValue`, keyed so the input remounts with them.
- Browser validation (`type="email"`, `required`) stays as the first check; the server checks
  again (AC21). The server's message is the one in 4.2 either way.
- **Paused, known on load:** when the wedding has a complained send, show this above the form
  (warn tone, `CircleAlert` icon, not a live region): the paused notice in 4.1. In that state
  hide **Send again** on every row and in the panel; Invite still saves, and the result is the
  paused panel. If the page can't cheaply know it's paused, skip the notice: the panel after
  Invite and the row messages still cover AC24.
- **You're paused (AC29):** the person viewing has a complained send from any wedding. Same
  states and same rule as the wedding pause (saved-not-sent panel with Copy link only; the
  notice on load if cheap to know; Send again hidden), but **only for that person** and with
  the "you" copy in 4.1 and 4.2. Others on the team see nothing unusual. If both the wedding
  and the person are paused, show the wedding version: it's the broader one.
- **Per-person cap (AC28):** looks and reads exactly like the wedding cap (AC20): same panel,
  same row message, same text. The person doesn't need to know which cap they hit.
- The result panel shows only for the newest Invite tap. A new tap clears the old panel
  first.

### 3.2 Result panel's own buttons

| Button | Pending | Success | Failure |
|---|---|---|---|
| **Send again** (failure panel only) | "Sending...", disabled | Panel becomes the Sent panel; Waiting to join row shows the sent time after refresh | Panel copy updates to the new reason (failure, cap, paused, bounced) |
| **Copy link** | — | Label "Copied" with `Check` icon for 2 s (today's behavior) | Clipboard refused: the button stays "Copy link" and the link appears under it as selectable text, with "Couldn't copy. Press and hold the link to copy it." |

### 3.3 A "Waiting to join" row

Which buttons each kind of invite gets:

| Invite | Second line | Extra line | Buttons |
|---|---|---|---|
| Has an email, last send went through | `[Role]` "Sent Dec 1, 2026, 3:42 PM" "Link works until Mon, Dec 14, 2026" | — | Send again, Copy link, Cancel invite |
| Has an email, never sent from Together (made before this shipped, or its send failed, hit the cap, or was paused) | `[Role]` "Link works until ..." (no sent time, AC19) | — | Send again, Copy link, Cancel invite |
| Has an email, newest send **bounced** | `[Role]` "Link works until ..." | `CircleAlert` + "This address didn't accept your email." then, smaller: "Check the address with them, or copy the link and text it." | Copy link, Cancel invite (no Send again) |
| No email ("Anyone with the link", older invites) | `[Role]` "Link works until ..." | — | Copy link, Cancel invite (no Send again) |
| **Expired** (any of the above) | `[Role]` `[Expired]` badge | — | Remove only |
| Sending paused (known on load) | as above | — | Send again hidden; Copy link, Cancel invite |

Row actions and their states:

| Action | Pending | Success | Failure |
|---|---|---|---|
| **Send again** | "Sending...", disabled; other buttons in the row stay usable | Under the buttons: "Invite sent again." (`role="status"`); the sent time updates when the page refreshes | Under the buttons (`role="alert"`, warn tone): the failure, cap, paused, bounced, or not-allowed message from 4.2. The row keeps its buttons, except a bounced reply removes Send again |
| **Copy link** | — | "Copied" for 2 s | As in 3.2 |
| **Cancel invite / Remove** | Unchanged from today | Row disappears | Unchanged from today |

- **Empty:** no invites, so no Waiting to join card (unchanged).
- **Loading:** Team is server-rendered; no new loading state.
- **Bounced shows after a reload** (AC23): there's no live update. That's fine; say nothing
  about it in the UI.

### 3.4 Team for each role

| Who | Invite card | Waiting to join | Send again | Copy link |
|---|---|---|---|---|
| Couple | Yes; roles Helper, Planner, Couple | Yes | Yes (per 3.3) | Yes |
| Planner, wedding has a couple | Yes; roles Helper, Planner | Yes | Yes | Yes |
| Planner, no couple yet | "Invite the couple"; roles Helper, Planner, Couple (Couple selected) | Yes | Yes | Yes |
| Helper | "Want to bring someone in?" | No | No | No |

### 3.5 Inbox address card

| State | Shows |
|---|---|
| `INBOUND_EMAIL_DOMAIN` set | The new address, Copy address, the steps (2.4) |
| Not set | "The wedding inbox isn't set up yet." (unchanged) |
| Copy address pressed | "Copied" for 2 s (unchanged) |

The email list, empty state ("No emails yet"), and email pages don't change.

### 3.6 Invite lesson

| State | Coach shows |
|---|---|
| Step 1, before Invite | "Bring in your people" lighting up the form |
| Step 1, Invite refused | Still step 1; the error shows in the lit-up form |
| Step 2, sent | "Your invite is on its way", lighting up the Sent panel, **Got it** |
| Step 2, saved but not sent | "Text them the link instead", lighting up the not-sent panel, **Got it** |
| Done | The finished card with the lesson's done line |

Implementation in `lib/getting-started.ts` (data only):

- Step 1: `until: { appear: '[data-tour="invite-sent"], [data-tour="invite-not-sent"]' }`
  (a selector list; `document.querySelector` matches either).
- Step 2a: `target` and `onlyIf` `'[data-tour="invite-sent"]'`, `button: "Got it"`.
- Step 2b: `target` and `onlyIf` `'[data-tour="invite-not-sent"]'`, `button: "Got it"`.
- Only one of 2a or 2b applies, and the coach already numbers skipped steps away, so either
  one shows as "Step 2".
- If they tap the not-sent panel's Send again during step 2b and it works, step 2b's target
  disappears; the coach keeps the card up with no lit spot, and **Got it** still finishes.
  Acceptable; no extra step needed.

## 4. UI copy

Exact text. `{title}` is `weddingTitle(wedding)` ("Maya & Jordan"), `{address}` the invited
address as saved (lowercased), `{time}` from `formatDateTimeInZone`, `{date}` from
`formatDate`.

### 4.1 Team: invite card

| Where | Text |
|---|---|
| Title, wedding has a couple | Invite someone |
| Title, no couple yet | Invite the couple |
| Description, has a couple (replaces "Add their email and we'll write the invite for you. Your email app opens with the message and link ready to send.") | Add their email and choose what they can do. We'll email the invite for you, from {title}. |
| Description, no couple yet | Neither partner has joined yet. Invite them as Couple and they'll have full control once they join. We'll email the invite for you, from {title}. |
| Paused notice (known on load) | Sending is paused for this wedding while we look into a problem. Invites are still saved, and you can copy the link and text it. |
| Paused notice, you're paused (AC29) | Sending is paused for you while we look into a problem. Your invites are still saved, and you can copy the link and text it. |
| Email label | Their email |
| Email placeholder | aunt.linda@example.com |
| Role label | What they can do |
| Role options and list | Unchanged (`ROLE_INFO`) |
| Button | Invite |
| Button, pending | Sending... |

### 4.2 Invite results and errors

Used in the result panel, in a row's message, or as the form's error, as noted.

| Case | Where | Text |
|---|---|---|
| Sent | Sent panel, line 1 | Invite sent to {address}. |
| Sent | Sent panel, line 2 | If they reply, you'll see it in your Inbox. Want to text it too? |
| Sent again | Row message | Invite sent again. |
| Send failed (invite saved) | Panel line 1 / row message | We saved the invite but couldn't send the email. |
| Send failed | Panel line 2 / row message, second sentence | Try Send again, or copy the link and text it to them. |
| Daily cap (invite saved) | Panel / row message | You've sent 30 emails today. You can send more tomorrow. You can still copy the invite link and text it. |
| Sending paused (invite saved) | Panel / row message | Sending is paused for this wedding while we look into a problem. You can still copy the invite link and text it. |
| You're paused (AC29, invite saved) | Panel / row message | Sending is paused for you while we look into a problem. You can still copy the invite link and text it. |
| Per-person cap (AC28, invite saved) | Panel / row message | Same as Daily cap, word for word. |
| Empty email | Form error | Enter the email address to invite. (unchanged) |
| Not an email | Form error | That email address doesn't look right. Check it and try again. |
| Wedding inbox address | Form error | That's a wedding inbox address. Enter the person's own email. |
| Bounced before (new invite) | Form error | This address didn't accept your email. Check it with them, or invite a different address. |
| Bounced (Send again) | Row message | This address didn't accept your email. Check it with them, or copy the link and text it. |
| Planner picks Couple when a couple exists | Form error | Only the couple can invite another partner. Choose Helper or Planner. |
| Not allowed (a helper on a stale page, or Send again by someone who can't) | Form error / row message | Only the couple or a planner can send invites. |
| Couldn't reach Together | Form error / row message | We couldn't reach Together. Check your connection and try again. |
| Copy link | Button | Copy link → Copied |
| Copy link failed | Under the button | Couldn't copy. Press and hold the link to copy it. |

On the cap message's "today" and "tomorrow": the cap is a rolling 24 hours (builder,
2026-11-30), so "tomorrow" is approximate. It's the spec's wording and it's what people
expect to read; keep it.

### 4.3 Waiting to join rows

| Where | Text |
|---|---|
| Card title | Waiting to join (unchanged) |
| No email | Anyone with the link (unchanged) |
| Sent line | Sent {time} (e.g. "Sent Dec 1, 2026, 3:42 PM") |
| Expiry | Link works until {date} (unchanged) |
| Expired badge | Expired (unchanged) |
| Bounced, line 1 | This address didn't accept your email. |
| Bounced, line 2 | Check the address with them, or copy the link and text it. |
| Buttons | Send again · Sending... · Copy link · Copied · Cancel invite · Remove |

### 4.4 Inbox

| Where | Text |
|---|---|
| Title | Your wedding email address (unchanged) |
| Description (couple and planners) | Forward any vendor email here, or give it to vendors directly. Forward registry "someone bought you a gift" emails too, and Piper can add them to your gift list. Everyone on your wedding team will see them in this inbox. When someone replies to an invite you sent from Team, their reply shows up here too. |
| Description (helpers) | Today's text, without the last sentence. |
| Address | maya-jordan@mail.togetherwed.com |
| Button | Copy address → Copied (unchanged) |

### 4.5 The invite email

Sent from the server (AC10). Plain text plus simple HTML with the same words; no images, no
tracking, no button graphics.

- **From:** `"{title}" <{slug}@mail.togetherwed.com>`, e.g.
  `"Maya & Jordan" <maya-jordan@mail.togetherwed.com>`, whoever sent it (AC10, AC14).
- **Reply-To:** none needed; replies go to the From address, which is the wedding inbox.
- **To:** `{address}`.

**Subject**

- Helper or Planner invite: `You're invited to help plan Maya & Jordan's wedding`
- Couple invite: `Your wedding plan for Maya & Jordan is ready on Together`

**Who invited them (`{inviter}`)** — the first sentence names a real person:

| Sent by | `{inviter}` |
|---|---|
| A member of the couple with a name | Their display name, e.g. "Jordan" |
| A planner with a name, Helper or Planner invite | "Priya, Maya & Jordan's planner" |
| A planner with a name, Couple invite | "Priya, your planner" |
| Anyone with no display name | "Maya & Jordan" (couple) / "Your planner" (planner, Couple invite) / "Maya & Jordan's planner" (planner, other invites) |

**What they can do (`{can}`)**

- Helper: `As a helper, you can add ideas and photos, comment, and update tasks assigned to you.`
- Planner: `As a planner, you can add and change everything: tasks, budget, calendar, ideas and invites.`
- Couple: `You'll have full control, including who is on the team.`

(Helper and Planner come from `ROLE_INFO[role].youCan`.)

**Plain-text body, Helper or Planner invite**

```
Hi,

{inviter} invited you to help plan Maya & Jordan's wedding on Together, a wedding planning app.

{can}

Join here:
https://togetherwedding.vercel.app/invite/<token>

Sign up or log in with aunt.linda@example.com, the address this email came to, so the invite works.

The link works until Mon, Dec 14, 2026.

Not expecting this? You can ignore it, or reply to this email to ask Maya & Jordan.
```

**Plain-text body, Couple invite**

```
Hi,

{inviter} set up your wedding plan for Maya & Jordan on Together, a wedding planning app, and invited you to join.

{can}

Join here:
https://togetherwedding.vercel.app/invite/<token>

Sign up or log in with aunt.linda@example.com, the address this email came to, so the invite works.

The link works until Mon, Dec 14, 2026.

Not expecting this? You can ignore it, or reply to this email to ask about it.
```

Example, filled in (Jordan invites a helper):

```
Subject: You're invited to help plan Maya & Jordan's wedding

Hi,

Jordan invited you to help plan Maya & Jordan's wedding on Together, a wedding planning app.

As a helper, you can add ideas and photos, comment, and update tasks assigned to you.

Join here:
https://togetherwedding.vercel.app/invite/3f6c...

Sign up or log in with aunt.linda@example.com, the address this email came to, so the invite works.

The link works until Mon, Dec 14, 2026.

Not expecting this? You can ignore it, or reply to this email to ask Maya & Jordan.
```

Changes from today's `inviteMailto` text and why:

- "Together, our wedding planning app" becomes "Together, a wedding planning app": the email
  now comes from the couple, and Together isn't theirs.
- The link is on its own line and shown in full, so the person can see where it goes.
- "Create your account (or log in) with this email address" becomes "Sign up or log in with
  {address}, the address this email came to", matching the buttons on the invite page.
- New last line: the invite comes from an address they may not know, so it tells them a
  reply reaches the couple (AC13), and that ignoring it is fine.
- The site origin is the live site's (`https://togetherwedding.vercel.app` in production,
  the deploy's own URL in preview), set on the server; it can't come from `window`.

**HTML version:** each paragraph above in a `<p>`; the link as `<a href="{url}">{url}</a>`
(the full URL as its text, no button styling); no `<img>`, no inline images, no colors or
fonts beyond the mail app's default. Escape every name and address.

### 4.6 Getting started: Invite lesson (`lib/getting-started.ts`)

| Field | Text |
|---|---|
| Lesson name | Invite someone helping you (unchanged) |
| Sub line | A parent, a friend, or a planner, with their own sign-in (unchanged) |
| Step 1 title | Bring in your people |
| Step 1 body | Type the email of someone helping you, like a parent, a friend, or your planner, and choose what they can do. Then tap Invite, and we'll email it for you. |
| Step 2a title (sent) | Your invite is on its way |
| Step 2a body | We emailed it from your wedding address, so if they reply, it lands in your Inbox. Want to text it too? Tap Copy link. |
| Step 2a button | Got it |
| Step 2b title (saved, not sent) | Text them the link instead |
| Step 2b body | Your invite is saved, but the email didn't go out. Tap Copy link and text it to them. You can try Send again later, under Waiting to join. |
| Step 2b button | Got it |
| Done line (replaces "Your invite is on its way. ...") | You've invited your first person. You'll see them on Team as soon as they join. |

Removed: "Send it from your email", "Your email app opened with the invite written for you.
Press send there.", and the "I sent it" button (AC25). The done line no longer says "on its
way", so it's true whether or not the email went out.

## 5. Accessibility

**Keyboard order and focus**

- Team invite card: email box → role select → Invite → (error, not focusable) → result
  panel's Send again → Copy link. Then Waiting to join, row by row: Send again → Copy link →
  Cancel invite.
- On a refused address, focus moves to the email box (it has the error), with
  `aria-invalid="true"` and `aria-describedby` pointing at the error's `id`. Cleared on the
  next submit.
- On sent or saved-not-sent, focus stays where it was (on Invite). The panel is announced, and
  it's the next thing in tab order.
- Send again on a row: focus stays on the button while it reads "Sending..."; if Send again
  disappears (bounced reply), move focus to that row's Copy link so it isn't lost.
- Getting started coach: unchanged. It's a labeled dialog ("Getting started") with
  `aria-live="polite"`, so the new step titles are read as they appear.

**Labels**

- Rows repeat the same button names, so each gets an `aria-label` with the address:
  - Send again: `Send the invite to aunt.linda@example.com again`
  - Copy link: `Copy the invite link for aunt.linda@example.com` (no email:
    `Copy the invite link`)
  - Cancel invite: `Cancel the invite to aunt.linda@example.com`; Remove:
    `Remove the expired invite to aunt.linda@example.com`
- In the result panel the address is already in the text above, so the buttons keep their
  visible names.
- Icons (`Send`, `Copy`, `Check`, `CircleAlert`) are `aria-hidden="true"`. The bounced state
  is in words, never color or icon alone.
- The sent time is a `<time dateTime="...">` (from `LocalDateTime`).

**Announcements**

| Change | Announced as |
|---|---|
| Invite sent | "Invite sent to aunt.linda@example.com." (`role="status"`, polite) |
| Saved but not sent (failure, cap, paused) | The panel text (`role="alert"`) |
| Refused | The error (`role="alert"`, via `FormMessage`) |
| Send again sent | "Invite sent again." (`role="status"`) |
| Send again failed | The row message (`role="alert"`) |
| Copied | "Copied" (wrap the label in `aria-live="polite"`, as `CopyButton` already does; add the same to `InviteLinkActions`) |

The "Sending..." label is not separately announced; the result follows within a second or two.

**Contrast** (all existing pairs, WCAG AA for normal text):

- Body `#695b60` and secondary `#806c74` on white: about 6:1 and 4.9:1.
- Warn `#8a3f1d` on `#f8e7dc` (error, not-sent panel, bounced line): about 6.2:1.
- Status `#6f1d37` on `#f4e7eb` (sent panel): about 10:1.
- Don't put the bounced line in a lighter warn color; use `#8a3f1d` on white (about 7.5:1).

**Touch targets:** Invite, Send again, Copy link are 48 px tall (`primaryButtonClass`,
`secondaryButtonClass`); Cancel invite and Remove are 44 px (`quietButtonClass`). Rows keep at
least 8 px between buttons (`gap-2`).

**Phone width (375 px)** (AC26)

- Invite form: one column (the grid only splits at `sm`); Invite is full width.
- Long addresses: in rows, in the sent panel, and in every message, use
  `overflow-wrap:anywhere` (Tailwind `wrap-anywhere` or `break-words` plus `min-w-0` on
  flex children), so `jonathan.featherstonehaugh.family@example.com` wraps instead of pushing
  the page sideways. Rows already use `break-all`; that's acceptable for rows.
- Row second line: role badge, "Sent ..." and "Link works until ..." wrap as whole phrases.
- Row buttons: Send again and Copy link fit side by side (about 260 px of 295 px usable);
  Cancel invite wraps under them. No horizontal scrolling.
- Result panel buttons wrap the same way (`flex flex-wrap gap-2`).
- Inbox address: wraps at the "@" (2.4); Copy address goes under it.
- Lesson coach: the existing bottom (or top) sheet; step 2's target is the panel, which is
  under the form, so the sheet usually sits at the top.

## 6. AC map

| AC | Where in this design |
|---|---|
| AC1–AC5 | Server only (inbound matching). No screen change beyond AC6. |
| AC6 | 2.4, 3.5, 4.4: Inbox shows `<slug>@mail.togetherwed.com`, Copy address copies it, the old address shows nowhere. |
| AC7 | 2.3, 3.4: helpers see "Want to bring someone in?" and nothing else; couple and planners see the form, Send again, Copy link. |
| AC8 | Server. UI side: the "not allowed" and "Only the couple can invite another partner" messages in 4.2, and nothing in the panel claims a send. |
| AC9 | Flow A3, 3.1 "Sending": no email app, the page stays, "Sending..." and disabled. |
| AC10 | 4.5: From, subject, body naming the inviter, role and what it can do, the `/invite/<token>` link, sign up or log in with the address, expiry date; no images or tracking. |
| AC11 | Server and deliverability. Design side: 4.5 keeps the email plain (no images, no tracking, full URL as link text). |
| AC12 | Flow D: the existing accept flow, unchanged. |
| AC13 | Flow D3; the email's last line invites a reply; 2.4's new sentence says where replies show. |
| AC14 | 4.5: From uses `{title}` as is; "Escape every name and address" in the HTML. |
| AC15 | 2.5, 3.1 "Sent": form clears, "Invite sent to {address}.", row shows "Sent {time}". |
| AC16 | 2.2, 3.3, 4.3: Send again and Copy link (with "Copied"); mailto, "Email the invite" and "Write an email" removed. |
| AC17 | 3.3: no-email invites get Copy link only; expired get Remove only. |
| AC18 | 3.3: older invites show no sent time and send only on Send again. Nothing sends on load. |
| AC19 | 3.1 "Saved, send failed", 4.2: invite listed, no sent time, the message. |
| AC20 | 3.1 "Saved, daily cap", 3.3 row message, 4.2 cap text. |
| AC21 | 3.1 "Refused: not an email", 4.2: values kept, focus to the box. |
| AC22 | 3.1 "Refused: wedding inbox address", 4.2. |
| AC23 | 3.3 bounced row (message, no Send again, Cancel invite works); 4.2 refusal for a new invite or Send again. |
| AC24 | 3.1 "Saved, sending paused" and the paused notice on load; 4.2 paused text; Send again hidden while paused. |
| AC25 | 4.1 new card copy; 3.6 and 4.6 the lesson: no "Press send there" or "I sent it", step 2 confirms and mentions Copy link, step 2b if not sent, done line true either way. |
| AC26 | Section 5, "Phone width (375 px)". |
| AC27 | Checks (Developer and QA). |
| AC28 | 3.1 note "Per-person cap": same states and text as AC20 (4.2). |
| AC29 | 3.1 note "You're paused", 4.1 notice and 4.2 message ("paused for you"); only the paused person sees it; the wedding version wins if both apply. |

## Questions for the PM (answered 2026-11-30)

1. **A new invite to an address that bounced before (AC23):** refused before saving, like a
   bad address, so nothing is left in Waiting to join. **PM: yes**, now written into AC23. The
   keep-the-invite rule covers failed sends and the cap, not an address we know doesn't work.

## 7. Draft a reply with Piper

This section covers Step 7 (AC30–AC37). It adds a drafting control to the existing Reply
composer on a received email thread. It does not change the thread, recipient, subject, send
flow, or plan.

### 7.1 User flow

1. A couple member or planner opens a received email thread and taps **Reply**. The existing
   reply composer opens with its current recipient and subject.
2. With the **Message** field empty, they tap **Draft with Piper**. The button changes to
   **Piper is drafting...** while the request runs. The message field remains editable.
3. If Piper returns a usable reply and the field is still empty, Piper's plain-text draft
   appears in **Message**. The recipient and subject stay as they were. The person reviews,
   edits, or clears it, then chooses **Send** themselves.
4. If the person starts typing while Piper works, their text stays in the field and Piper's
   response is discarded. The person can finish their own reply or clear the field and ask
   again.
5. If Piper is unavailable or returns no usable text, the field stays as it was and a message
   says they can write the reply themselves. They can keep typing or retry while the field is
   empty.
6. A helper can read the same thread but does not see **Draft with Piper**. The existing
   reply permissions stay in effect.

### 7.2 Screen layout

Reuse `ReplyForm` and the existing `EmailComposer` in `components/wedding/new-email-form.tsx`.
Keep the existing order and controls:

```text
Reply
It goes out from Maya & Jordan at your wedding address, so their reply lands here for everyone helping you.

To             [vendor@example.com]
Subject        [Re: Menu tasting]
Message        [label]
               [✨ Draft with Piper]  (couple / planner; only while Message is empty)
               [reply text area]
               [error or status message]
               [Send] [Cancel]
```

Place the draft button between the **Message** label and text area, so it clearly acts on that
field. Keep **Send** and **Cancel** in their current location and preserve the current form's
submit behavior. The button uses the existing `secondaryButtonClass`; use the installed
Lucide `Sparkles` icon with `aria-hidden="true"`. Do not introduce a new panel or a second
composer.

### 7.3 States

| State | Appearance and behavior |
|---|---|
| Empty message | Show **Draft with Piper**. The message field remains available for typing. |
| User text present | Keep the draft button visible but disabled. Show the helper copy “Clear your reply to ask Piper for a draft.” Piper cannot replace any text. Clearing the field makes the button available again. |
| Drafting | Button reads **Piper is drafting...**, is disabled, and exposes `aria-busy="true"`. Keep the message field editable. Do not start another request. |
| Draft ready | Put the plain-text reply in the message field only if it is still empty. Keep To, Subject, Send, and Cancel unchanged. Announce “Draft added to your reply.” |
| User typed while drafting | Preserve their text and discard Piper's response. Announce “Your reply stayed as you wrote it.” The draft button remains unavailable while text is present. |
| Error or empty response | Keep the field's current contents, keep the form usable, and show “Piper couldn't draft a reply. You can write it yourself.” If the field is empty, allow another attempt. |
| Cancel or close | Keep the existing composer cancel behavior. No draft is sent or saved. |
| Helper view | No draft control or Piper-specific error/status; read-only thread behavior stays as is. |

### 7.4 Exact copy

| Element | Text |
|---|---|
| Draft control | **Draft with Piper** |
| Busy label | **Piper is drafting...** |
| Typed-text helper | Clear your reply to ask Piper for a draft. |
| Successful draft announcement | Draft added to your reply. |
| Text-preserved announcement | Your reply stayed as you wrote it. |
| Failure, including no usable reply | Piper couldn't draft a reply. You can write it yourself. |

Do not add copy suggesting the draft has been sent, saved, or added to the wedding plan.

### 7.5 Accessibility and phone width

- Keep the existing **To**, **Subject**, and **Message** labels associated with their fields.
- The draft button is a native `type="button"`; its accessible name is **Draft with Piper** or
  its visible busy label. The icon is decorative. It never submits the form.
- Place the control in natural keyboard order immediately before the message text area. When
  drafting completes, keep focus where the person left it; announce the result through a
  polite live region. Put failure copy in an alert region. Do not move focus into the text area
  or away from typed text.
- Use the existing 48 px secondary button target. Preserve visible focus styling. Busy state
  is conveyed by the text and disabled state, not color alone.
- At 375 px, the button can use the full line and wrap naturally above the text area. Keep
  `min-w-0` on flex children and allow text to wrap; no horizontal scrolling. The textarea
  remains the full available width.

### 7.6 AC map

| AC | Where in this design |
|---|---|
| AC30 | 7.1 and 7.2: editor sees the control in the existing Reply form; helper does not. |
| AC31 | 7.1 and 7.2: draft goes into Message only; To and Subject remain unchanged. |
| AC32 | 7.1 and 7.3: person edits or clears the text and uses the existing Send button; draft is never sent or saved by Piper. |
| AC33 | 7.1, 7.3 and 7.4: control is unavailable for non-empty text; clearing makes it available. |
| AC34 | 7.3 and 7.4: busy state prevents another request; errors preserve content and let the person write. |
| AC35 | Server-side authorization and thread ownership are covered by the spec and QA plan. |
| AC36 | The server treats the email as untrusted context and does not call plan actions; covered by the spec and QA plan. |
| AC37 | 7.5: keyboard order, live announcements, labels, focus and 375 px behavior. |
| AC38 | Automated checks are in the QA test plan; this design does not alter sending or plan data. |
2. **Inviting an address that already has a pending invite:** today that makes a second row,
   and now a second email that counts toward the cap. **PM: leave it as it is**; it's in the
   spec's Out of scope for steps 2 and 3, and flagged to the main session as a possible later
   change.
