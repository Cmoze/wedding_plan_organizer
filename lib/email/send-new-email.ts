import { weddingTitle } from "@/components/wedding/format";
import { getCurrentUser } from "@/lib/db/auth";
import { saveSentEmail } from "@/lib/db/emails";
import { recordSend } from "@/lib/db/email-sends";
import type { Db } from "@/lib/db/shared";
import { getMyMembership, getWedding } from "@/lib/db/weddings";
import type { InboxDomains } from "@/lib/email/domains";
import { fromHeader } from "@/lib/email/from-header";
import {
  checkNewEmail,
  newEmail,
  type NewEmailFieldError,
  type NewEmailForm,
} from "@/lib/email/new-email";
import type { EmailSender } from "@/lib/email/send-invite";
import { checkCanSend, type GateReason } from "@/lib/email/send-gate";

export type SendNewEmailResult =
  | { ok: true; to: string; emailId: string | null }
  | {
      ok: false;
      reason: "notAllowed" | NewEmailFieldError | GateReason | "failed";
    };

/**
 * Spec 004, step 6a: sends one new email from the wedding's address under the couple's names,
 * as the signed-in member (`db` is their own client, so RLS applies throughout), then saves it
 * in the Inbox as sent and records the send for the caps and bounces.
 *
 * Only the couple and planners may send (N1). The form is checked first (N2), then the same
 * checks as invites (N4). Nothing is saved as sent unless the email went out (N6). `sender` is
 * injected so tests never reach Resend.
 */
export async function sendNewEmail(
  db: Db,
  weddingId: string,
  form: Partial<NewEmailForm>,
  deps: {
    sender: EmailSender;
    domains: InboxDomains;
    cap?: number;
    now?: Date;
  },
): Promise<SendNewEmailResult> {
  const user = await getCurrentUser(db);
  if (!user) return { ok: false, reason: "notAllowed" };
  const me = await getMyMembership(db, weddingId);
  if (!me || (me.role !== "couple" && me.role !== "planner"))
    return { ok: false, reason: "notAllowed" };
  if (!deps.domains.primary) return { ok: false, reason: "failed" };

  const checked = checkNewEmail(form, deps.domains.all);
  if ("error" in checked) return { ok: false, reason: checked.error };
  const { to, subject, message } = checked.email;

  const blocked = await checkCanSend(db, {
    weddingId,
    userId: user.id,
    to,
    cap: deps.cap,
    now: deps.now,
  });
  if (blocked) return { ok: false, reason: blocked };

  const wedding = await getWedding(db, weddingId);
  const title = weddingTitle(wedding);
  const fromAddress = `${wedding.email_slug}@${deps.domains.primary}`;
  const email = newEmail({ subject, message });

  let providerId: string;
  try {
    ({ id: providerId } = await deps.sender({
      ...email,
      from: fromHeader(title, fromAddress),
      to,
    }));
  } catch (e) {
    console.error("send-new-email: the email didn't go out", e);
    return { ok: false, reason: "failed" };
  }

  // The email went out. From here on a failure to save is logged, never reported as a failed
  // send, so nobody sends it twice.
  let emailId: string | null = null;
  try {
    emailId = await saveSentEmail(db, {
      wedding_id: weddingId,
      from_address: fromAddress,
      from_name: title,
      to_address: to,
      subject: email.subject,
      body_text: email.text,
      body_html: email.html,
      sent_by: user.id,
    });
  } catch (e) {
    console.error(`send-new-email: sent ${providerId} but couldn't save it`, e);
  }
  try {
    await recordSend(db, {
      wedding_id: weddingId,
      invite_id: null,
      email_id: emailId,
      to_address: to,
      sent_by: user.id,
      provider_id: providerId,
    });
  } catch (e) {
    console.error(
      `send-new-email: sent ${providerId} but couldn't record it`,
      e,
    );
  }
  return { ok: true, to, emailId };
}
