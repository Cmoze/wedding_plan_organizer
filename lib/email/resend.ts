import "server-only";
import { normalizeMessageId } from "@/lib/email/duplicate";

/** The `email.received` webhook body. It carries metadata only: no body or attachment content. */
export type ReceivedEmailEvent = {
  type: string;
  created_at: string;
  data: {
    email_id: string;
    created_at: string;
    from: string;
    to: string[];
    cc?: string[];
    bcc?: string[];
    received_for?: string[];
    message_id?: string;
    subject?: string;
  };
};

export type ReceivedEmail = {
  id: string;
  from: string;
  to: string[];
  subject: string | null;
  html: string | null;
  text: string | null;
  created_at: string;
  message_id?: string | null;
  headers?: Record<string, string | string[] | undefined>;
};

export type ReceivedAttachment = {
  id: string;
  filename: string;
  size: number;
  content_type: string;
  content_disposition: string | null;
  download_url: string;
};

async function resendGet<T>(path: string): Promise<T> {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("RESEND_API_KEY is not set");
  const res = await fetch(`https://api.resend.com${path}`, {
    headers: { Authorization: `Bearer ${key}` },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(
      `Resend GET ${path} failed: ${res.status} ${await res.text()}`,
    );
  }
  return res.json() as Promise<T>;
}

/** Full received email, with inline images embedded in `html` as data URIs. */
export function getReceivedEmail(emailId: string): Promise<ReceivedEmail> {
  return resendGet(`/emails/receiving/${encodeURIComponent(emailId)}`);
}

export async function listReceivedAttachments(
  emailId: string,
): Promise<ReceivedAttachment[]> {
  const { data } = await resendGet<{ data: ReceivedAttachment[] }>(
    `/emails/receiving/${encodeURIComponent(emailId)}/attachments`,
  );
  return data;
}

export async function downloadAttachment(
  attachment: ReceivedAttachment,
): Promise<ArrayBuffer> {
  const res = await fetch(attachment.download_url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(
      `Downloading attachment ${attachment.filename} failed: ${res.status}`,
    );
  }
  return res.arrayBuffer();
}

export type OutgoingEmail = {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
  headers?: Record<string, string>;
};

export type SentEmailRecord = {
  id: string;
  message_id?: string | null;
};

/** Best-effort lookup of Resend's assigned Message-ID for a sent email, for reply threading. */
export async function getSentEmailMessageId(
  emailId: string,
): Promise<string | null> {
  try {
    const sent = await resendGet<SentEmailRecord>(
      `/emails/${encodeURIComponent(emailId)}`,
    );
    return normalizeMessageId(sent.message_id);
  } catch {
    return null;
  }
}

/**
 * Sends one email through Resend and returns Resend's id (stored as email_sends.provider_id,
 * so bounce and spam-report webhooks find the row). Throws on any failure, including Resend's
 * own rate limit. Open and click tracking are off for the domain in Resend's settings.
 */
export async function sendEmail(email: OutgoingEmail): Promise<{ id: string }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("RESEND_API_KEY is not set");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ...email, to: [email.to] }),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    throw new Error(`Resend send failed: ${res.status} ${await res.text()}`);
  }
  const { id } = (await res.json()) as { id?: string };
  if (!id) throw new Error("Resend send returned no id");
  return { id };
}
