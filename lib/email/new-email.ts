import { checkInviteAddress } from "@/lib/email/invite-address";
import { escapeHtml, htmlDocument } from "@/lib/email/html";

/** Spec 004, step 6a: an email someone writes from the Inbox's New email form. */

export const SUBJECT_MAX = 200;
export const MESSAGE_MAX = 10_000;

export type NewEmailForm = { to: string; subject: string; message: string };

export type NewEmailFieldError =
  | "toEmpty"
  | "toInvalid"
  | "toInbox"
  | "subjectEmpty"
  | "subjectLong"
  | "messageEmpty"
  | "messageLong";

/**
 * Checks the form before anything is sent (N2, N4): one real-looking address that isn't a
 * wedding inbox on any of our domains, a subject, and a message. Trims all three; keeps the
 * message's line breaks.
 */
export function checkNewEmail(
  raw: Partial<NewEmailForm>,
  inboxDomains: string[],
): { email: NewEmailForm } | { error: NewEmailFieldError } {
  const checked = checkInviteAddress(raw.to, inboxDomains);
  if ("error" in checked)
    return {
      error:
        checked.error === "empty"
          ? "toEmpty"
          : checked.error === "invalid"
            ? "toInvalid"
            : "toInbox",
    };
  const subject = (raw.subject ?? "").replace(/\s+/g, " ").trim();
  if (!subject) return { error: "subjectEmpty" };
  if (subject.length > SUBJECT_MAX) return { error: "subjectLong" };
  const message = (raw.message ?? "").replace(/\r\n?/g, "\n").trim();
  if (!message) return { error: "messageEmpty" };
  if (message.length > MESSAGE_MAX) return { error: "messageLong" };
  return { email: { to: checked.address, subject, message } };
}

/**
 * The email as sent: the message as plain text, and simple HTML with a paragraph per blank-line
 * block and `<br>` for single line breaks (N3). No styles, images, links or tracking.
 */
export function newEmail(form: Pick<NewEmailForm, "subject" | "message">): {
  subject: string;
  text: string;
  html: string;
} {
  const paragraphs = form.message
    .split(/\n{2,}/)
    .map((block) => block.split("\n").map(escapeHtml).join("<br>"))
    .map((block) => `<p>${block}</p>`)
    .join("\n");
  return {
    subject: form.subject,
    text: form.message,
    html: htmlDocument(form.subject, paragraphs),
  };
}

/** What the New email form says (spec 004, step 6a), word for word. Wording follows the invite
 * messages where the situation is the same. */
export const NEW_EMAIL_MESSAGES = {
  toEmpty: "Enter who it's to.",
  toInvalid: "That email address doesn't look right. Check it and try again.",
  toInbox: "That's a wedding inbox address. Enter their own email.",
  subjectEmpty: "Add a subject.",
  subjectLong: `Keep the subject under ${SUBJECT_MAX} characters.`,
  messageEmpty: "Write a message.",
  messageLong: "That message is too long. Keep it under 10,000 characters.",
  bounced:
    "This address didn't accept your email before. Check it with them, or use a different address.",
  cap: "You've sent 30 emails today. You can send more tomorrow.",
  paused: "Sending is paused for this wedding while we look into a problem.",
  senderPaused: "Sending is paused for you while we look into a problem.",
  failed: "We couldn't send your email. Try again in a moment.",
  notAllowed: "Only the couple or a planner can send emails.",
  offline: "We couldn't reach Together. Check your connection and try again.",
} as const;

export const sentMessage = (to: string) => `Sent to ${to}.`;
