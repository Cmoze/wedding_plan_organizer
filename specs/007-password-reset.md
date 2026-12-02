# Spec 007: Password reset

**Status:** Draft (awaiting confirmation before building)
**Date:** 2026-12-02

## Problem

Sprint 6 puts pilot couples and their helpers into Together on their own (`sprints/sprint-6-plan.md`). Today `/login` has Email, Password, "Log in", and "Create an account", with no "Forgot password?" link and no way to reset a forgotten password. Anyone who forgets theirs is locked out unless the builder manually resets it in Supabase.

## What we're making

A simple "Forgot password?" flow matching the existing auth pages (`AuthLayout`, 48px tap targets, Show/Hide password toggle):

1. **"Forgot password?" link on `/login`:** placed next to/below the Password field in `LoginForm`, linking to `/forgot-password` (preserving `?invite=<token>` when present).
2. **`/forgot-password` page:** public page in `AuthLayout` ("Reset your password" / "Enter your email and we'll send you a link to pick a new password."). Submitting calls a server action and always shows the same neutral confirmation (`"If there's an account for <email>, we sent a link to reset your password."`) so it never reveals whether an email is registered. Includes a link back to `/login`.
3. **`/auth/callback` route handler:** public route (`app/auth/callback/route.ts`) that exchanges `?code=...` (`exchangeCodeForSession`) or verifies `?token_hash=...&type=...` (`verifyOtp`), validates that `next` is a safe relative path, and redirects to `/reset-password` (carrying `?invite=` if present). If the link is expired, invalid, or opened in a different browser without the PKCE verifier, it redirects to `/reset-password?error=link`.
4. **`/reset-password` page:** public page in `AuthLayout` (kept out of `AUTH_PAGES` in `proxy.ts` so a user holding a recovery session is not redirected away to `/` before setting a new password).
   - With a valid session: shows "Choose a new password" (`PasswordInput` with Show/Hide, at least 6 characters), calls `db.auth.updateUser({ password })`, clears cached pages, and sends the user to `/invite/<token>` (if present) or `/`.
   - With `?error=link` or no session: explains in plain words that the link has expired or isn't valid here, and links to `/forgot-password` to request a new one.

### Files planned

- `lib/db/auth.ts`: `requestPasswordReset` and `updatePassword` helpers (plus safe `next` path helper + unit tests).
- `app/actions.ts`: `requestPasswordResetAction` and `updatePasswordAction`.
- `components/wedding/auth-forms.tsx`: "Forgot password?" link on `LoginForm`, plus `ForgotPasswordForm` and `ResetPasswordForm`.
- `app/forgot-password/page.tsx`: page wrapping `ForgotPasswordForm`.
- `app/reset-password/page.tsx`: server check for session/error + `ResetPasswordForm` or expired-link message.
- `app/auth/callback/route.ts`: exchanges `code` or verifies `token_hash` and redirects safely.
- `proxy.ts`: add `/forgot-password`, `/reset-password`, and `/auth/callback` to `PUBLIC_PATHS`, and `/forgot-password` to `AUTH_PAGES`.

## Out of scope

- Changing a password while already signed in (an account/settings page).
- Passwordless / magic-link sign-in.
- Multi-factor authentication or password complexity rules beyond Supabase's 6-character minimum.
- Sending reset emails from custom code unless Option B is chosen (see Open questions).

## Definition of done

- [ ] `/login` shows a "Forgot password?" link to `/forgot-password` (preserving `?invite=<token>` if present).
- [ ] Submitting `/forgot-password` returns a neutral confirmation whether or not the email has an account.
- [ ] Opening the reset link lands on `/reset-password`, updates the password (min 6 chars), and takes the user to `/` (or back to `/invite/<token>`).
- [ ] Logging in afterward works with the new password and fails with the old password.
- [ ] An expired, reused, or broken link shows a clear message on `/reset-password` with a link to request a new one.
- [ ] `./scripts/check.sh` and `npm run build` pass, with unit tests covering redirect sanitization and reset actions/helpers.
- [ ] Shipped: live on `https://togetherwed.com` and verified end-to-end with a real reset email on a test account.
- [ ] How we'll know it's used: pilot couples or helpers who forget a password can regain access on their own without asking the builder.

## Open questions (confirm before building)

1. **How should the reset email be sent?**
   - **Option A (`supabase.auth.resetPasswordForEmail` — recommended if Supabase emailer + allowlist are ready):** uses the standard anon client and `siteOrigin` (`<origin>/auth/callback?next=/reset-password`), keeping Supabase's built-in rate limits and zero service-role usage on a public form. Needs `/auth/callback` allowed in Supabase Dashboard → Authentication → URL Configuration → Redirect URLs (e.g. `https://togetherwed.com/**` and `http://localhost:*/**`). Note: if Supabase is still on its default built-in emailer (not custom SMTP), it caps at 2 emails/hour; and default PKCE requires opening the link in the same browser where it was requested unless the Recovery template uses `token_hash`.
   - **Option B (Resend via `mail.togetherwed.com` + `admin.auth.admin.generateLink`):** sends a Together-voiced email via Resend with `?token_hash=...&type=recovery` so it works across browsers/devices and avoids Supabase's 2/hr built-in email limit and Redirect URL allowlist, **but** adds a public caller of `createAdminClient()` (which `lib/db/supabase/admin.ts` asks to flag) and needs its own rate limiting.
2. **Supabase Redirect URLs:** If choosing Option A, can you confirm whether `https://togetherwed.com/**` (or `/auth/callback`) and `http://localhost:3001/auth/callback` (etc.) are in Supabase's Redirect URL allowlist, and whether custom SMTP (Resend) is enabled for Supabase Auth?
