import { formatDate } from "@/components/wedding/format";
import { ROLE_INFO } from "@/components/wedding/roles";
import type { MemberRole } from "@/lib/db/weddings";

/** The invite email's subject, plain text and HTML (design 004, section 4.5). */
export type InviteEmail = { subject: string; text: string; html: string };

export type InviteEmailInput = {
  /** weddingTitle(wedding), e.g. "Maya & Jordan". */
  title: string;
  /** Who tapped Invite or Send again. */
  inviter: { name: string | null; role: MemberRole };
  /** The role being offered. */
  role: MemberRole;
  /** The full /invite/<token> link. */
  url: string;
  /** The invited address, as saved. */
  to: string;
  expiresAt: string;
};

/** "{inviter}": the first sentence names a real person (design 004, 4.5). */
export function inviterLabel(input: InviteEmailInput): string {
  const { title, inviter, role } = input;
  const name = inviter.name?.trim();
  if (inviter.role !== "planner") return name || title;
  if (role === "couple") return name ? `${name}, your planner` : "Your planner";
  return name ? `${name}, ${title}'s planner` : `${title}'s planner`;
}

function canDo(role: MemberRole): string {
  if (role === "couple")
    return "You'll have full control, including who is on the team.";
  return `As a ${ROLE_INFO[role].label.toLowerCase()}, you can ${ROLE_INFO[role].youCan}.`;
}

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export function inviteEmail(input: InviteEmailInput): InviteEmail {
  const { title, role, url, to, expiresAt } = input;
  const inviter = inviterLabel(input);
  const couple = role === "couple";
  const subject = couple
    ? `Your wedding plan for ${title} is ready on Together`
    : `You're invited to help plan ${title}'s wedding`;
  const opening = couple
    ? `${inviter} set up your wedding plan for ${title} on Together, a wedding planning app, and invited you to join.`
    : `${inviter} invited you to help plan ${title}'s wedding on Together, a wedding planning app.`;
  const signIn = `Sign up or log in with ${to}, the address this email came to, so the invite works.`;
  const expiry = `The link works until ${formatDate(expiresAt)}.`;
  const closing = couple
    ? "Not expecting this? You can ignore it, or reply to this email to ask about it."
    : `Not expecting this? You can ignore it, or reply to this email to ask ${title}.`;

  const text = [
    "Hi,",
    opening,
    canDo(role),
    `Join here:\n${url}`,
    signIn,
    expiry,
    closing,
  ].join("\n\n");

  const p = (line: string) => `<p>${escapeHtml(line)}</p>`;
  const body = [
    p("Hi,"),
    p(opening),
    p(canDo(role)),
    `<p>Join here:<br><a href="${escapeHtml(url)}">${escapeHtml(url)}</a></p>`,
    p(signIn),
    p(expiry),
    p(closing),
  ].join("\n");
  // A complete document, not bare fragments: some spam filters score fragments (B1).
  const html = [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8">',
    `<title>${escapeHtml(subject)}</title>`,
    "</head>",
    "<body>",
    body,
    "</body>",
    "</html>",
  ].join("\n");

  return { subject, text, html };
}
