/**
 * One email sent to a wedding on both inbox domains (To the new address, CC the old one) can
 * reach us as two separate deliveries with two Resend ids. A copy is recognised by its
 * Message-ID within the wedding (`emails.message_id`).
 *
 * Fallback, only for mail with no Message-ID: match on content, i.e. same sender, subject,
 * body and attachment names, received within two minutes of each other. An email with no
 * subject and no text (photos sent from a phone one at a time) is never treated as a copy: a
 * rare double beats lost photos. Known limit of the fallback: an identical email (same
 * attachments too) sent twice within 2 minutes shows once.
 */
export const COPY_WINDOW_MS = 2 * 60 * 1000;

export type EmailContent = {
  from_address: string;
  subject: string;
  body_text: string | null;
  body_html: string | null;
  received_at: string;
  /** Stored file names (see storedAttachmentName), in any order. */
  attachment_names: string[];
};

/** A Message-ID header as stored: trimmed, in angle brackets; null when missing. */
export function normalizeMessageId(
  value: string | null | undefined,
): string | null {
  const id = (value ?? "")
    .trim()
    .replace(/^<+|>+$/g, "")
    .trim();
  return id ? `<${id}>` : null;
}

/** The file name an attachment is stored under (also used by uploadEmailAttachment). */
export function storedAttachmentName(fileName: string): string {
  return fileName.replace(/[^\w.-]+/g, "_").slice(-100) || "attachment";
}

/** The file name back out of a stored path, `<weddingId>/<uuid>-<name>`. */
export function attachmentNameFromPath(path: string): string {
  return path.replace(/^[^/]*\/[0-9a-f-]{36}-/i, "");
}

function same(a: string | null, b: string | null): boolean {
  return (a ?? "").trim() === (b ?? "").trim();
}

function sameNames(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const x = [...a].sort();
  const y = [...b].sort();
  return x.every((name, i) => name === y[i]);
}

function isBlank(email: EmailContent): boolean {
  return (
    !email.subject.trim() &&
    !(email.body_text ?? "").trim() &&
    !(email.body_html ?? "").trim()
  );
}

/** True when `b` is the same message as `a`, delivered again. */
export function isCopyOf(a: EmailContent, b: EmailContent): boolean {
  if (isBlank(a) || isBlank(b)) return false;
  const gap = Math.abs(Date.parse(a.received_at) - Date.parse(b.received_at));
  return (
    Number.isFinite(gap) &&
    gap <= COPY_WINDOW_MS &&
    a.from_address.toLowerCase() === b.from_address.toLowerCase() &&
    a.subject === b.subject &&
    same(a.body_text, b.body_text) &&
    same(a.body_html, b.body_html) &&
    sameNames(a.attachment_names, b.attachment_names)
  );
}
