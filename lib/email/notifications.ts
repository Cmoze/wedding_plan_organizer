import { createHmac, timingSafeEqual } from "node:crypto";
import { formatDate } from "@/components/wedding/format";
import { escapeHtml, htmlDocument } from "@/lib/email/html";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SKIP_DOMAINS = ["@demo.wedding", "@resend.dev"];

export const DIGEST_COOLDOWN_MS = 6 * 86_400_000;

export type NotificationEmail = {
  subject: string;
  text: string;
  html: string;
};

/**
 * Returns false for demo/test placeholder domains or opted-out members so automatic
 * notifications never fire to fake addresses.
 */
export function shouldNotifyAddress(
  email: string | null | undefined,
  emailNotifications = true,
): email is string {
  if (!emailNotifications || !email) return false;
  const normalized = email.trim().toLowerCase();
  if (!normalized.includes("@")) return false;
  return !SKIP_DOMAINS.some((suffix) => normalized.endsWith(suffix));
}

export function unsubscribeSecret(
  env: Record<string, string | undefined> = process.env,
): string | null {
  return (
    env.NOTIFICATION_UNSUBSCRIBE_SECRET?.trim() ||
    env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    null
  );
}

function tokenMac(memberId: string, weddingId: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(`together-unsubscribe-v1:${memberId}:${weddingId}`)
    .digest("base64url");
}

export function signUnsubscribeToken(
  memberId: string,
  weddingId: string,
  secret: string,
): string {
  return `${memberId}.${weddingId}.${tokenMac(memberId, weddingId, secret)}`;
}

export function verifyUnsubscribeToken(
  token: string | null | undefined,
  secret: string,
): { memberId: string; weddingId: string } | null {
  if (!token) return null;
  const parts = token.trim().split(".");
  if (parts.length !== 3) return null;
  const [memberId, weddingId, sig] = parts;
  if (!UUID.test(memberId) || !UUID.test(weddingId) || !sig) return null;
  const expected = tokenMac(memberId, weddingId, secret);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return { memberId, weddingId };
}

export function unsubscribeUrl(
  origin: string,
  memberId: string,
  weddingId: string,
  secret: string,
): string {
  const token = signUnsubscribeToken(memberId, weddingId, secret);
  return `${origin}/notifications/unsubscribe?token=${encodeURIComponent(token)}`;
}

function notificationEmail(input: {
  subject: string;
  lines: string[];
  actionLabel: string;
  actionUrl: string;
  unsubscribeUrl?: string | null;
}): NotificationEmail {
  const textParts = [
    "Hi,",
    ...input.lines,
    `${input.actionLabel}:\n${input.actionUrl}`,
  ];
  if (input.unsubscribeUrl) {
    textParts.push(
      `Turn off email notifications for this wedding:\n${input.unsubscribeUrl}`,
    );
  }

  const p = (line: string) => `<p>${escapeHtml(line)}</p>`;
  const htmlParts = [
    p("Hi,"),
    ...input.lines.map(p),
    `<p><a href="${escapeHtml(input.actionUrl)}">${escapeHtml(input.actionLabel)}</a></p>`,
  ];
  if (input.unsubscribeUrl) {
    htmlParts.push(
      `<p>Don&apos;t want these emails? <a href="${escapeHtml(input.unsubscribeUrl)}">Turn off email notifications for this wedding</a>.</p>`,
    );
  }

  return {
    subject: input.subject,
    text: textParts.join("\n\n"),
    html: htmlDocument(input.subject, htmlParts.join("\n")),
  };
}

export function taskAssignedEmail(input: {
  weddingTitle: string;
  taskTitle: string;
  dueDate: string | null;
  assignerName: string | null;
  origin: string;
  unsubscribeUrl?: string | null;
}): NotificationEmail {
  const who = input.assignerName?.trim() || input.weddingTitle;
  const subject = input.assignerName?.trim()
    ? `${input.assignerName.trim()} assigned you a to-do (${input.weddingTitle})`
    : `New to-do for ${input.weddingTitle}`;
  const due = input.dueDate ? ` (due ${formatDate(input.dueDate)})` : "";
  return notificationEmail({
    subject,
    lines: [
      `${who} asked you to take care of "${input.taskTitle}"${due} for ${input.weddingTitle}'s wedding.`,
    ],
    actionLabel: "Open Tasks in Together",
    actionUrl: `${input.origin}/?section=tasks`,
    unsubscribeUrl: input.unsubscribeUrl,
  });
}

export function memberJoinedEmail(input: {
  weddingTitle: string;
  memberName: string | null;
  role: string;
  origin: string;
  unsubscribeUrl?: string | null;
}): NotificationEmail {
  const name = input.memberName?.trim() || "Someone";
  const roleLabel =
    input.role === "couple" ? "one of the couple" : `a ${input.role}`;
  return notificationEmail({
    subject: `${name} joined ${input.weddingTitle}'s wedding`,
    lines: [
      `${name} accepted their invite and joined ${input.weddingTitle}'s wedding as ${roleLabel}.`,
    ],
    actionLabel: "See your team in Together",
    actionUrl: `${input.origin}/?section=team`,
    unsubscribeUrl: input.unsubscribeUrl,
  });
}

function formatTaskBucket(
  label: string,
  tasks: ReadonlyArray<{ title: string }>,
): string {
  const preview = tasks
    .slice(0, 3)
    .map((t) => t.title)
    .join(", ");
  const extra = tasks.length > 3 ? ` (+${tasks.length - 3} more)` : "";
  return `${tasks.length} ${label}: ${preview}${extra}`;
}

export function weeklyDigestEmail(input: {
  weddingTitle: string;
  unreadEmails: number;
  overdueTasks: ReadonlyArray<{ title: string }>;
  upcomingTasks: ReadonlyArray<{ title: string }>;
  origin: string;
  unsubscribeUrl?: string | null;
}): NotificationEmail {
  const bullets: string[] = [];
  if (input.unreadEmails > 0) {
    bullets.push(
      `${input.unreadEmails} unread ${input.unreadEmails === 1 ? "email" : "emails"} in your wedding Inbox`,
    );
  }
  if (input.overdueTasks.length > 0) {
    bullets.push(
      formatTaskBucket(
        input.overdueTasks.length === 1 ? "overdue to-do" : "overdue to-dos",
        input.overdueTasks,
      ),
    );
  }
  if (input.upcomingTasks.length > 0) {
    bullets.push(
      formatTaskBucket(
        input.upcomingTasks.length === 1
          ? "to-do due this week"
          : "to-dos due this week",
        input.upcomingTasks,
      ),
    );
  }

  return notificationEmail({
    subject: `This week for ${input.weddingTitle}`,
    lines: [
      `Here is a quick look at what needs attention for ${input.weddingTitle}:`,
      ...bullets.map((b) => `• ${b}`),
    ],
    actionLabel: "Open Together",
    actionUrl: `${input.origin}/`,
    unsubscribeUrl: input.unsubscribeUrl,
  });
}
