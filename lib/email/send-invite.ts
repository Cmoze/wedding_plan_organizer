import { weddingTitle } from "@/components/wedding/format";
import { getCurrentUser } from "@/lib/db/auth";
import {
  countSendsBySenderSince,
  countSendsSince,
  isAddressBounced,
  isSenderPaused,
  isSendingPaused,
  recordSend,
} from "@/lib/db/email-sends";
import { getInvite, inviteUrl } from "@/lib/db/invites";
import type { Db } from "@/lib/db/shared";
import { getMyMembership, getWedding } from "@/lib/db/weddings";
import type { InboxDomains } from "@/lib/email/domains";
import { fromHeader } from "@/lib/email/from-header";
import { inviteEmail } from "@/lib/email/invite-email";

/** A wedding, and a person across all their weddings, can send this many emails in any 24
 * hours (spec 004, AC20 and AC28). */
export const DAILY_CAP = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export type EmailSender = (email: {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}) => Promise<{ id: string }>;

export type SendInviteResult =
  | { ok: true; sentAt: string }
  | {
      ok: false;
      reason:
        | "notAllowed"
        | "noEmail"
        | "expired"
        | "paused"
        | "senderPaused"
        | "bounced"
        | "cap"
        | "failed";
    };

/**
 * Emails one saved invite from the wedding's address, under the couple's names, as the
 * signed-in member (`db` is their own client, so RLS applies throughout).
 *
 * Checks, in order, before anything is sent: the invite is visible to them (couple or planner
 * of its wedding), it has an address and is still open, sending isn't paused for the wedding
 * or for them (a spam report on anything they sent, AC29), the address hasn't bounced, and
 * both the wedding and they are under the cap (AC20, AC28). `sender` is injected so tests never reach
 * Resend.
 */
export async function sendInviteEmail(
  db: Db,
  inviteId: string,
  deps: {
    sender: EmailSender;
    origin: string;
    domains: InboxDomains;
    cap?: number;
    now?: Date;
  },
): Promise<SendInviteResult> {
  const now = deps.now ?? new Date();
  const user = await getCurrentUser(db);
  if (!user) return { ok: false, reason: "notAllowed" };
  // RLS shows invites only to the couple and planners of their wedding.
  const invite = await getInvite(db, inviteId);
  if (!invite) return { ok: false, reason: "notAllowed" };
  const me = await getMyMembership(db, invite.wedding_id);
  if (!me || (me.role !== "couple" && me.role !== "planner"))
    return { ok: false, reason: "notAllowed" };
  if (!invite.email) return { ok: false, reason: "noEmail" };
  if (invite.accepted_at || new Date(invite.expires_at) <= now)
    return { ok: false, reason: "expired" };
  if (!deps.domains.primary) return { ok: false, reason: "failed" };

  const weddingId = invite.wedding_id;
  // The wedding's pause is the broader one, so it wins when both apply (design 4.2).
  if (await isSendingPaused(db, weddingId))
    return { ok: false, reason: "paused" };
  if (await isSenderPaused(db, user.id))
    return { ok: false, reason: "senderPaused" };
  if (await isAddressBounced(db, weddingId, invite.email))
    return { ok: false, reason: "bounced" };
  const since = new Date(now.getTime() - DAY_MS);
  const cap = deps.cap ?? DAILY_CAP;
  const [byWedding, bySender] = await Promise.all([
    countSendsSince(db, weddingId, since),
    countSendsBySenderSince(db, user.id, since),
  ]);
  if (byWedding >= cap || bySender >= cap) return { ok: false, reason: "cap" };

  const wedding = await getWedding(db, weddingId);
  const title = weddingTitle(wedding);
  const email = inviteEmail({
    title,
    inviter: { name: me.display_name, role: me.role },
    role: invite.role,
    url: inviteUrl(deps.origin, invite.token),
    to: invite.email,
    expiresAt: invite.expires_at,
  });

  let providerId: string;
  try {
    ({ id: providerId } = await deps.sender({
      ...email,
      from: fromHeader(title, `${wedding.email_slug}@${deps.domains.primary}`),
      to: invite.email,
    }));
  } catch (e) {
    console.error("send-invite: the email didn't go out", e);
    return { ok: false, reason: "failed" };
  }

  try {
    await recordSend(db, {
      wedding_id: weddingId,
      invite_id: invite.id,
      to_address: invite.email,
      sent_by: user.id,
      provider_id: providerId,
    });
  } catch (e) {
    // The email went out; only the record is missing. Don't tell them it failed.
    console.error(`send-invite: sent ${providerId} but couldn't record it`, e);
  }
  return { ok: true, sentAt: now.toISOString() };
}
