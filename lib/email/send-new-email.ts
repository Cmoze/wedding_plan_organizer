import { weddingTitle } from "@/components/wedding/format";
import { getCurrentUser } from "@/lib/db/auth";
import { getEmail, getEmailThread, saveSentEmail } from "@/lib/db/emails";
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
import { replyHeaders } from "@/lib/email/threading";

export type SendNewEmailResult =
  | { ok: true; to: string; emailId: string | null }
  | {
      ok: false;
      reason: "notAllowed" | NewEmailFieldError | GateReason | "failed";
    };

export type SendEmailDeps = {
  sender: EmailSender;
  domains: InboxDomains;
  getMessageId?: (providerId: string) => Promise<string | null>;
  cap?: number;
  now?: Date;
};

async function deliverWeddingEmail(
  db: Db,
  weddingId: string,
  form: Partial<NewEmailForm>,
  deps: SendEmailDeps,
  thread?: {
    inReplyToEmailId: string;
    threadId: string;
    headers?: Record<string, string>;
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
      headers: thread?.headers,
    }));
  } catch (e) {
    console.error("send-email: the email didn't go out", e);
    return { ok: false, reason: "failed" };
  }

  // The email went out. From here on a failure to save is logged, never reported as a failed
  // send, so nobody sends it twice.
  const messageId = deps.getMessageId
    ? await deps.getMessageId(providerId).catch(() => null)
    : null;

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
      in_reply_to_email_id: thread?.inReplyToEmailId ?? null,
      thread_id: thread?.threadId ?? null,
      message_id: messageId,
    });
  } catch (e) {
    console.error(`send-email: sent ${providerId} but couldn't save it`, e);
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
    console.error(`send-email: sent ${providerId} but couldn't record it`, e);
  }
  return { ok: true, to, emailId };
}

/**
 * Spec 004, step 6a: sends one new email from the wedding's address under the couple's names,
 * as the signed-in member (`db` is their own client, so RLS applies throughout), then saves it
 * in the Inbox as sent and records the send for the caps and bounces.
 */
export function sendNewEmail(
  db: Db,
  weddingId: string,
  form: Partial<NewEmailForm>,
  deps: SendEmailDeps,
): Promise<SendNewEmailResult> {
  return deliverWeddingEmail(db, weddingId, form, deps);
}

/**
 * Spec 004, step 5: sends one reply in `emailId`'s conversation with `In-Reply-To` and
 * `References` headers when available, saves it on the same `thread_id`, and records the send.
 */
export async function sendReplyEmail(
  db: Db,
  weddingId: string,
  emailId: string,
  form: Partial<NewEmailForm>,
  deps: SendEmailDeps,
): Promise<SendNewEmailResult> {
  const target = await getEmail(db, emailId).catch(() => null);
  if (!target || target.wedding_id !== weddingId)
    return { ok: false, reason: "notAllowed" };
  const thread = await getEmailThread(db, weddingId, target);
  const rootId = target.thread_id ?? target.id;
  return deliverWeddingEmail(db, weddingId, form, deps, {
    inReplyToEmailId: target.id,
    threadId: rootId,
    headers: replyHeaders(thread),
  });
}
