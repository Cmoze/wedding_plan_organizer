# Spec 007: Password reset

**Status:** Live on https://togetherwed.com since 2026-12-02 (`04980b9`). One live check left:
a real reset email end to end; then Shipped.
**Date:** 2026-12-02

## Progress

- **2026-12-02, built (Option B):** added "Forgot password?" on `/login`, `/forgot-password`, `/auth/callback`, and `/reset-password`, using `createAdminClient().auth.admin.generateLink({ type: "recovery", email })` + Resend (`noreply@mail.togetherwed.com`) with per-email (3 / 15 min) and per-IP (10 / 15 min) rate limits.
- **Checked locally (`next build` + `next start -p 3005`):** `./scripts/check.sh` (34 test files / 263 tests passed, 2 DB/eval suites skipped) and `npm run build` (21/21 static/partial-prerender pages) pass. `curl` confirmed `/login` (200, "Forgot password?"), `/forgot-password` (200), `/reset-password` signed out (200, expired/missing link message), and `/auth/callback?type=recovery&next=%2Freset-password` (307 → `/reset-password?error=link`).
- **Checked end-to-end locally (2026-12-02, port 3005, builder):** requested a reset on `/forgot-password`, received the email, opened the link, saved a new password on `/reset-password`, and confirmed it worked.
- **Remaining:** push to `main` (asks human first) and confirm once on `https://togetherwed.com`.

## Problem

Sprint 6 puts pilot couples and their helpers into Together on their own (`sprints/sprint-6-plan.md`). Today `/login` has Email, Password, "Log in", and "Create an account", with no "Forgot password?" link and no way to reset a forgotten password. Anyone who forgets theirs is locked out unless the builder manually resets it in Supabase.

## What we're making

A simple "Forgot password?" flow matching the existing auth pages (`AuthLayout`, 48px tap targets, Show/Hide password toggle):

1. **"Forgot password?" link on `/login`:** placed next to/below the Password field in `LoginForm`, linking to `/forgot-password` (preserving `?invite=<token>` when present).
2. **`/forgot-password` page:** public page in `AuthLayout` ("Reset your password" / "Enter your email and we'll send you a link to pick a new password."). Submitting calls a server action that rate-limits by IP and email, generates a recovery token via `createAdminClient().auth.admin.generateLink({ type: "recovery", email })`, and sends a Together-voiced email via Resend from `noreply@<INBOUND_EMAIL_DOMAIN>`. Always shows the same neutral confirmation (`"If there's an account for <email>, we sent a link to reset your password."`) even when no account exists, so it never reveals registered emails. Includes a link back to `/login`.
3. **`/auth/callback` route handler:** public route (`app/auth/callback/route.ts`) that verifies `?token_hash=...&type=...` (`verifyOtp`) or exchanges `?code=...` (`exchangeCodeForSession`), validates that `next` is a safe relative path, and redirects to `/reset-password` (carrying `?invite=` if present). If the link is expired or invalid, it redirects to `/reset-password?error=link`.
4. **`/reset-password` page:** public page in `AuthLayout` (kept out of `AUTH_PAGES` in `proxy.ts` so a user holding a recovery session is not redirected away to `/` before setting a new password).
   - With a valid session: shows "Choose a new password" (`PasswordInput` with Show/Hide, at least 6 characters), calls `db.auth.updateUser({ password })`, clears cached pages, and sends the user to `/invite/<token>` (if present) or `/`.
   - With `?error=link` or no session: explains in plain words that the link has expired or isn't valid here, and links to `/forgot-password` to request a new one.

### Files planned

- `lib/db/auth.ts` & `lib/db/supabase/admin.ts`: `updatePassword` helper + note password-reset usage of `createAdminClient`.
- `lib/email/password-reset.ts` & `lib/email/send-password-reset.ts`: email builder, safe redirect path helper, rate limiting, and Resend send via `generateLink`.
- `app/actions.ts`: `requestPasswordResetAction` and `updatePasswordAction`.
- `components/wedding/auth-forms.tsx`: "Forgot password?" link on `LoginForm`, plus `ForgotPasswordForm` and `ResetPasswordForm`.
- `app/forgot-password/page.tsx`: page wrapping `ForgotPasswordForm`.
- `app/reset-password/page.tsx`: server check for session/error + `ResetPasswordForm` or expired-link message.
- `app/auth/callback/route.ts`: verifies `token_hash` (or exchanges `code`) and redirects safely.
- `proxy.ts`: add `/forgot-password`, `/reset-password`, and `/auth/callback` to `PUBLIC_PATHS`, and `/forgot-password` to `AUTH_PAGES`.

## Out of scope

- Changing a password while already signed in (an account/settings page).
- Passwordless / magic-link sign-in.
- Multi-factor authentication or password complexity rules beyond Supabase's 6-character minimum.
- Relying on Supabase's built-in emailer or Redirect URL allowlist (Option A; rejected 2026-12-02 in favor of Option B so links work across browsers/devices and send from `mail.togetherwed.com`).

## Definition of done

- [x] `/login` shows a "Forgot password?" link to `/forgot-password` (preserving `?invite=<token>` if present).
- [x] Submitting `/forgot-password` returns a neutral confirmation whether or not the email has an account.
- [x] Opening the reset link lands on `/reset-password`, updates the password (min 6 chars), and takes the user to `/` (or back to `/invite/<token>`). (Verified locally by builder 2026-12-02.)
- [ ] Logging in afterward works with the new password and fails with the old password.
- [x] An expired, reused, or broken link shows a clear message on `/reset-password` with a link to request a new one.
- [x] `./scripts/check.sh` and `npm run build` pass, with unit tests covering redirect sanitization and reset actions/helpers.
- [ ] Shipped: live on `https://togetherwed.com` and verified end-to-end with a real reset email on a test account.
- [ ] How we'll know it's used: pilot couples or helpers who forget a password can regain access on their own without asking the builder.

## Decision

- **2026-12-02 (Option B chosen by the human):** Generate recovery tokens with `createAdminClient().auth.admin.generateLink({ type: "recovery", email })` and send via Resend from `noreply@<INBOUND_EMAIL_DOMAIN>`, linking to `/auth/callback?token_hash=...&type=recovery&next=/reset-password`. Works across browsers/devices without touching Supabase Redirect URLs or its 2/hour built-in email limit; guarded by per-email and per-IP rate limiting.
