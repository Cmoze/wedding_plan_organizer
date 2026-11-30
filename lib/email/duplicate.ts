/**
 * One email sent to a wedding on both inbox domains (To the new address, CC the old one) can
 * reach us as two separate deliveries with two Resend ids. We don't store the Message-ID yet,
 * so a copy is recognised by its content: same sender, subject and body, received within a
 * few minutes of each other.
 *
 * Temporary until spec 004 step 4 adds `message_id` to `emails`; then match on that instead.
 * Known limit: an identical email sent twice on purpose within the window shows once.
 */
export const COPY_WINDOW_MS = 10 * 60 * 1000;

export type EmailContent = {
  from_address: string;
  subject: string;
  body_text: string | null;
  body_html: string | null;
  received_at: string;
};

function same(a: string | null, b: string | null): boolean {
  return (a ?? "").trim() === (b ?? "").trim();
}

/** True when `b` is the same message as `a`, delivered again. */
export function isCopyOf(a: EmailContent, b: EmailContent): boolean {
  const gap = Math.abs(Date.parse(a.received_at) - Date.parse(b.received_at));
  return (
    Number.isFinite(gap) &&
    gap <= COPY_WINDOW_MS &&
    a.from_address.toLowerCase() === b.from_address.toLowerCase() &&
    a.subject === b.subject &&
    same(a.body_text, b.body_text) &&
    same(a.body_html, b.body_html)
  );
}
