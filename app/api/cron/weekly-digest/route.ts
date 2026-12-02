import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/db/supabase/admin";
import { getInboxDomains } from "@/lib/email/domains";
import { unsubscribeSecret } from "@/lib/email/notifications";
import { sendEmail } from "@/lib/email/resend";
import { sendWeeklyDigests } from "@/lib/email/send-notifications";
import { siteOrigin } from "@/lib/site-origin";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isAuthorized(header: string | null, secret: string): boolean {
  const expected = `Bearer ${secret}`;
  if (!header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Vercel Cron endpoint (Fridays 15:00 UTC): sends the couple-only weekly summary email
 * for weddings that have unread Inbox mail or overdue/upcoming to-dos (spec 008).
 */
export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    console.error("weekly-digest: CRON_SECRET is not set");
    return Response.json({ error: "Not configured" }, { status: 500 });
  }
  if (!isAuthorized(request.headers.get("authorization"), cronSecret)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let origin: string;
  try {
    origin = siteOrigin(request.headers);
  } catch (e) {
    console.error("weekly-digest: can't resolve site origin", e);
    return Response.json({ error: "Not configured" }, { status: 500 });
  }

  const rawWeddingId = new URL(request.url).searchParams.get("weddingId");
  const weddingId =
    rawWeddingId && UUID.test(rawWeddingId) ? rawWeddingId : undefined;

  const result = await sendWeeklyDigests(
    {
      adminDb: createAdminClient(),
      sender: sendEmail,
      origin,
      domains: getInboxDomains(),
      unsubscribeSecret: unsubscribeSecret(),
    },
    { weddingId },
  );

  return Response.json(result);
}
