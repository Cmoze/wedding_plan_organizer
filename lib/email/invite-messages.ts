/** What the server says about an invite or a send (design 004, section 4.2), word for word. */
export const INVITE_MESSAGES = {
  empty: "Enter the email address to invite.",
  invalid: "That email address doesn't look right. Check it and try again.",
  inbox: "That's a wedding inbox address. Enter the person's own email.",
  bouncedNew:
    "This address didn't accept your email. Check it with them, or invite a different address.",
  bouncedAgain:
    "This address didn't accept your email. Check it with them, or copy the link and text it.",
  coupleNotAllowed:
    "Only the couple can invite another partner. Choose Helper or Planner.",
  notAllowed: "Only the couple or a planner can send invites.",
  failed:
    "We saved the invite but couldn't send the email. Try Send again, or copy the link and text it to them.",
  cap: "You've sent 30 emails today. You can send more tomorrow. You can still copy the invite link and text it.",
  paused:
    "Sending is paused for this wedding while we look into a problem. You can still copy the invite link and text it.",
  sentAgain: "Invite sent again.",
} as const;

export type InviteMessage = keyof typeof INVITE_MESSAGES;
