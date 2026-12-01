import { FAILED_LINES, INVITE_MESSAGES } from "@/lib/email/invite-messages";

/** Which parts a "Waiting to join" row shows (design 004, 3.3). */
export function inviteRowState(input: {
  expired: boolean;
  email: string | null;
  /** Status of the invite's newest send, if it was ever sent from Together. */
  lastStatus: string | null | undefined;
  /** Sending is paused for the wedding (known on load). */
  paused: boolean;
}) {
  const { expired, email, lastStatus, paused } = input;
  const bounced = !expired && lastStatus === "bounced";
  return {
    /** "Sent {time}": the newest send went through. */
    showSent: !expired && !!lastStatus && !bounced,
    bounced,
    sendAgain: !expired && !!email && !bounced && !paused,
    copyLink: !expired,
    /** "Remove" for expired invites, "Cancel invite" otherwise. */
    remove: expired,
  };
}

/** The result panel after Invite (design 004, 2.5 and 3.1). */
export function inviteResultPanel(input: {
  sent: boolean;
  notSent?: string;
  /** What the panel's own Send again returned, if it was tapped. */
  retry: { message?: string; error?: string; bounced?: boolean };
  paused: boolean;
}):
  { kind: "sent" } | { kind: "notSent"; lines: string[]; sendAgain: boolean } {
  const { sent, notSent, retry, paused } = input;
  if (sent || retry.message) return { kind: "sent" };
  const message = retry.error ?? notSent ?? INVITE_MESSAGES.failed;
  const failed = message === INVITE_MESSAGES.failed;
  return {
    kind: "notSent",
    lines: failed ? [...FAILED_LINES] : [message],
    // Trying again can only help when the send itself failed.
    sendAgain: failed && !paused && !retry.bounced,
  };
}

const ADDRESS_ERRORS: string[] = [
  INVITE_MESSAGES.empty,
  INVITE_MESSAGES.invalid,
  INVITE_MESSAGES.inbox,
  INVITE_MESSAGES.bouncedNew,
];

/** True for errors about the typed address, which mark the email box and focus it (design 5). */
export function isAddressError(error: string | undefined): boolean {
  return !!error && ADDRESS_ERRORS.includes(error);
}
