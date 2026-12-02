import { escapeHtml, htmlDocument } from "@/lib/email/html";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const validInviteToken = (
  token: string | null | undefined,
): string | undefined => (token && UUID.test(token) ? token : undefined);

export type PasswordResetEmail = {
  subject: string;
  text: string;
  html: string;
};

/**
 * Ensures post-auth redirects stay on this site (relative path starting with a single `/`).
 */
export function safeRedirectPath(
  next: string | null | undefined,
  fallback = "/",
): string {
  if (!next) return fallback;
  const trimmed = next.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    /[\r\n]/.test(trimmed)
  ) {
    return fallback;
  }
  return trimmed;
}

/** Builds the `/auth/callback` verification link for a recovery `token_hash`. */
export function passwordResetUrl(
  origin: string,
  tokenHash: string,
  invite?: string | null,
): string {
  const validInvite = validInviteToken(invite);
  const next = validInvite
    ? `/reset-password?invite=${validInvite}`
    : "/reset-password";
  const params = new URLSearchParams({
    token_hash: tokenHash,
    type: "recovery",
    next,
  });
  return `${origin}/auth/callback?${params.toString()}`;
}

/** Plain, personal-looking email containing a one-time password reset link. */
export function passwordResetEmail(url: string): PasswordResetEmail {
  const subject = "Reset your Together password";
  const opening =
    "Someone asked to reset the password for your Together account.";
  const expiry = "This link works once and expires soon.";
  const closing =
    "Didn't ask for this? You can ignore this email—your password won't change.";

  const text = [
    "Hi,",
    opening,
    `Choose a new password here:\n${url}`,
    expiry,
    closing,
  ].join("\n\n");

  const p = (line: string) => `<p>${escapeHtml(line)}</p>`;
  const body = [
    p("Hi,"),
    p(opening),
    `<p>Choose a new password here:<br><a href="${escapeHtml(url)}">${escapeHtml(url)}</a></p>`,
    p(expiry),
    p(closing),
  ].join("\n");

  return { subject, text, html: htmlDocument(subject, body) };
}
