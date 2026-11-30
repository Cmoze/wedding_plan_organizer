# Tasks: 004-inbox-sending

Spec: `specs/004-inbox-sending.md`, section "Steps 2 and 3: inbox on the new domain, and
invites that send themselves" (AC1 to AC27). Design doc: `design/004-inbox-sending.md`. Test
plan: `docs/qa/004-inbox-sending.md`.

## Roster

| Role | Agent ID |
|------|----------|
| pm | |
| designer | |
| developer | |
| reviewer | |
| qa | |

## Tasks

| ID | Type | Task | Owner | Status | Notes |
|----|------|------|-------|--------|-------|
| T1 | work | Design doc `design/004-inbox-sending.md`: Team invite form states (sending, sent, failed, cap, bad address, inbox address, paused), "Waiting to join" rows (last sent, Send again, Copy link, bounced), Team card copy, Invite lesson step 2 copy, Inbox address display, 375 px. Covers AC6, AC7, AC9, AC10 (email text), AC15 to AC26 | designer | todo | Can start now |
| T2 | work | Test plan `docs/qa/004-inbox-sending.md` covering AC1 to AC27 | qa | todo | Can start now. Test sends only to the builder's test inboxes (from the main session) and Resend's test addresses |
| T3 | work | Slice 1: inbox accepts both domains and shows the new address (`findInboxAddress`, inbound webhook, Inbox address, env var names). AC1 to AC6, AC27 (domain tests) | developer | todo | Can start now; AC6 is display only. Tell the PM the env var names so the builder can set them in Vercel |
| T4 | work | Slice 2: server send for invites: `email_sends` migration, send through Resend from the couple's names at the wedding address, role check, 30-per-24h cap, bad-address and inbox-address checks, bounce/complaint webhook handling, spam pause. AC8, AC10, AC11, AC13, AC14, AC18 to AC24, AC27 | developer | blocked | Blocked on the builder's OK for the `email_sends` migration (spec, steps 2 and 3, Data) and on T3 (replies must land, AC13) |
| T5 | work | Slice 3: invite form and Team changes: Invite sends instead of mailto, sent confirmation, error messages, Send again and Copy link on "Waiting to join", last sent and bounced states, Team card copy, Invite lesson step 2 in `lib/getting-started.ts`, 375 px. AC7, AC9, AC12, AC15 to AC17, AC19 to AC26 (screens) | developer | blocked | Blocked on T1 and T4 |
| T6 | work | Review slice 1 (T3) | reviewer | blocked | Blocked on T3 |
| T7 | work | Review slice 2 (T4) | reviewer | blocked | Blocked on T4 |
| T8 | work | Review slice 3 (T5) | reviewer | blocked | Blocked on T5 |
| T9 | work | Test run against the test plan, every AC pass or fail, on the reviewed build | qa | blocked | Blocked on T2, T6, T7, T8 |
| T10 | work | PM sign-off | pm | blocked | Blocked on T9: every AC passes, tests green, no open R or B rows |
