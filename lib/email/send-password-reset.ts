import { takeRateLimit } from "@/lib/ai/rate-limit";
import type { InboxDomains } from "@/lib/email/domains";
import { fromHeader } from "@/lib/email/from-header";
import { checkInviteAddress } from "@/lib/email/invite-address";
import {
  passwordResetEmail,
  passwordResetUrl,
} from "@/lib/email/password-reset";
import type { EmailSender } from "@/lib/email/send-invite";

export const RESET_EMAIL_LIMIT = { max: 3, windowMs: 15 * 60_000 };
export const RESET_IP_LIMIT = { max: 10, windowMs: 15 * 60_000 };

export type RecoveryLinkResult =
  | { ok: true; hashedToken: string }
  | { ok: false; notFound: boolean; error?: unknown };

export type RecoveryLinkGenerator = (
  email: string,
) => Promise<RecoveryLinkResult>;

export type SendPasswordResetResult =
  | { ok: true; sent: boolean }
  | {
      ok: false;
      reason: "empty" | "invalid" | "inbox" | "rateLimited" | "failed";
    };

/**
 * Sends a password-reset email from `noreply@<primary>` via Resend using a Supabase-generated
 * `token_hash` so links work across browsers/devices. Unknown email addresses return `{ ok: true,
 * sent: false }` so callers always show the same neutral confirmation without leaking accounts.
 */
export async function sendPasswordResetEmail(
  rawEmail: string | null | undefined,
  deps: {
    generateLink: RecoveryLinkGenerator;
    sender: EmailSender;
    origin: string;
    domains: InboxDomains;
    invite?: string | null;
    ip?: string | null;
    now?: number;
  },
): Promise<SendPasswordResetResult> {
  const checked = checkInviteAddress(rawEmail, deps.domains.all);
  if ("error" in checked) return { ok: false, reason: checked.error };
  const email = checked.address;

  const now = deps.now ?? Date.now();
  if (deps.ip && !takeRateLimit(`reset:ip:${deps.ip}`, now, RESET_IP_LIMIT)) {
    return { ok: false, reason: "rateLimited" };
  }
  if (!takeRateLimit(`reset:email:${email}`, now, RESET_EMAIL_LIMIT)) {
    return { ok: false, reason: "rateLimited" };
  }

  if (!deps.domains.primary) return { ok: false, reason: "failed" };

  const link = await deps.generateLink(email);
  if (!link.ok) {
    if (link.notFound) return { ok: true, sent: false };
    console.error("password-reset: couldn't create recovery link", link.error);
    return { ok: false, reason: "failed" };
  }

  const url = passwordResetUrl(deps.origin, link.hashedToken, deps.invite);
  const message = passwordResetEmail(url);

  try {
    await deps.sender({
      ...message,
      from: fromHeader("Together", `noreply@${deps.domains.primary}`),
      to: email,
    });
  } catch (e) {
    console.error("password-reset: the email didn't go out", e);
    return { ok: false, reason: "failed" };
  }

  return { ok: true, sent: true };
}
