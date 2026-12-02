import { createAdminClient } from "@/lib/db/supabase/admin";
import { setSendStatus } from "@/lib/db/email-sends";
import {
  deleteEmailAttachments,
  findEmailCopy,
  findThreadParent,
  saveInboundEmail,
  uploadEmailAttachment,
} from "@/lib/db/emails";
import { getWeddingByEmailSlug } from "@/lib/db/weddings";
import { findInboxAddress, parseAddress } from "@/lib/email/address";
import { getInboxDomains } from "@/lib/email/domains";
import {
  normalizeMessageId,
  storedAttachmentName,
} from "@/lib/email/duplicate";
import {
  downloadAttachment,
  getReceivedEmail,
  listReceivedAttachments,
  type ReceivedEmailEvent,
} from "@/lib/email/resend";
import { candidateParentIds } from "@/lib/email/threading";
import { verifyWebhook } from "@/lib/email/verify-webhook";

/** Matches the `email-attachments` bucket's file size limit. */
const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;

/**
 * Resend webhook: `email.received` saves the email to the wedding's Inbox; `email.bounced` and
 * `email.complained` mark the matching email_sends row (a bounce blocks that address for the
 * wedding, a spam report pauses its sending). Uses the service-role client (bypasses RLS).
 * Any non-2xx response makes Resend retry, so we only return errors for problems a
 * retry could fix; mail for an unknown inbox is acknowledged and dropped.
 */
export async function POST(request: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  const inboundDomains = getInboxDomains().all;
  if (!secret || inboundDomains.length === 0) {
    console.error(
      "inbound-email: RESEND_WEBHOOK_SECRET or INBOUND_EMAIL_DOMAIN is not set",
    );
    return Response.json({ error: "Not configured" }, { status: 500 });
  }

  const rawBody = await request.text();
  const verified = verifyWebhook(
    secret,
    {
      id: request.headers.get("svix-id"),
      timestamp: request.headers.get("svix-timestamp"),
      signature: request.headers.get("svix-signature"),
    },
    rawBody,
  );
  if (!verified) {
    return Response.json({ error: "Invalid signature" }, { status: 401 });
  }

  const event = JSON.parse(rawBody) as ReceivedEmailEvent;
  if (event.type === "email.bounced" || event.type === "email.complained") {
    const status = event.type === "email.bounced" ? "bounced" : "complained";
    const changed = await setSendStatus(
      createAdminClient(),
      event.data.email_id,
      status,
    );
    if (status === "complained")
      console.warn(
        `inbound-email: spam report on ${event.data.email_id}; sending paused for its wedding`,
      );
    return Response.json({ status, matched: changed });
  }
  if (event.type !== "email.received") {
    return Response.json({ ignored: event.type });
  }

  const { data } = event;
  const inbox = findInboxAddress(
    [
      ...data.to,
      ...(data.cc ?? []),
      ...(data.bcc ?? []),
      ...(data.received_for ?? []),
    ],
    inboundDomains,
  );
  const db = createAdminClient();
  const wedding = inbox ? await getWeddingByEmailSlug(db, inbox.slug) : null;
  if (!inbox || !wedding) {
    console.warn(`inbound-email: no wedding for ${data.to.join(", ")}`);
    return Response.json({ ignored: "unknown inbox" });
  }

  const [email, attachments] = await Promise.all([
    getReceivedEmail(data.email_id),
    listReceivedAttachments(data.email_id),
  ]);

  // Inline images are already embedded in the HTML body as data URIs.
  const toStore = attachments.filter((attachment) => {
    if (attachment.content_disposition === "inline") return false;
    if (attachment.size > MAX_ATTACHMENT_BYTES) {
      console.warn(
        `inbound-email: skipping ${attachment.filename} (${attachment.size} bytes)`,
      );
      return false;
    }
    return true;
  });

  const from = parseAddress(email.from || data.from);
  const content = {
    from_address: from.address,
    subject: email.subject ?? data.subject ?? "",
    body_text: email.text,
    body_html: email.html,
    received_at: data.created_at,
    message_id: normalizeMessageId(data.message_id ?? email.message_id),
  };

  // Sent to this wedding on both domains and delivered twice: keep the first copy only
  // (matched by Message-ID, or by content when there is none).
  const copy = await findEmailCopy(db, wedding.id, {
    ...content,
    attachment_names: toStore.map((a) => storedAttachmentName(a.filename)),
  });
  if (copy) return Response.json({ id: copy.id, duplicate: true });

  const candidates = candidateParentIds(email.headers);
  const parent =
    candidates.length > 0
      ? await findThreadParent(db, wedding.id, candidates)
      : null;

  const paths: string[] = [];
  for (const attachment of toStore) {
    const file = await downloadAttachment(attachment);
    paths.push(
      await uploadEmailAttachment(
        db,
        wedding.id,
        attachment.filename,
        file,
        attachment.content_type,
      ),
    );
  }

  const saved = await saveInboundEmail(db, {
    ...content,
    wedding_id: wedding.id,
    provider_message_id: data.email_id,
    from_name: from.name,
    to_address: inbox.address,
    attachments: paths,
    in_reply_to_email_id: parent?.id ?? null,
    thread_id: parent ? (parent.thread_id ?? parent.id) : null,
  });

  // Another delivery of this message was saved first: its files are already stored.
  if (!saved && paths.length) await deleteEmailAttachments(db, paths);

  return Response.json({ id: saved?.id ?? null, duplicate: saved === null });
}
