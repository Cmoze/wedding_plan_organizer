import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { createClient } from "@/lib/db/supabase/server";
import { safeRedirectPath, validInviteToken } from "@/lib/email/password-reset";

const EMAIL_OTP_TYPES = new Set<EmailOtpType>([
  "recovery",
  "signup",
  "invite",
  "magiclink",
  "email_change",
  "email",
]);

function linkErrorPath(nextPath: string, type: string | null): string {
  if (!nextPath.startsWith("/reset-password") && type !== "recovery")
    return "/login";
  const queryStart = nextPath.indexOf("?");
  const rawInvite =
    queryStart >= 0
      ? new URLSearchParams(nextPath.slice(queryStart + 1)).get("invite")
      : null;
  const invite = validInviteToken(rawInvite);
  return invite
    ? `/reset-password?error=link&invite=${invite}`
    : "/reset-password?error=link";
}

/**
 * Completes email verification links (`token_hash` + `type`) or PKCE OAuth/auth codes
 * (`code`) and forwards to the validated `next` path.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const code = searchParams.get("code");
  const nextPath = safeRedirectPath(searchParams.get("next"));

  const db = await createClient();
  let ok = false;

  if (tokenHash && type && EMAIL_OTP_TYPES.has(type as EmailOtpType)) {
    const { error } = await db.auth.verifyOtp({
      token_hash: tokenHash,
      type: type as EmailOtpType,
    });
    ok = !error;
  } else if (code) {
    const { error } = await db.auth.exchangeCodeForSession(code);
    ok = !error;
  }

  redirect(ok ? nextPath : linkErrorPath(nextPath, type));
}
