import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  inviteResultPanel,
  inviteRowState,
  isAddressError,
} from "@/components/wedding/invite-state";
import { INVITE_MESSAGES } from "@/lib/email/invite-messages";

const row = (over: Partial<Parameters<typeof inviteRowState>[0]> = {}) =>
  inviteRowState({
    expired: false,
    email: "aunt.linda@example.com",
    lastStatus: "sent",
    paused: false,
    ...over,
  });

describe("inviteRowState (Waiting to join rows)", () => {
  it("shows the sent time, Send again and Copy link for a sent invite", () => {
    expect(row()).toEqual({
      showSent: true,
      bounced: false,
      sendAgain: true,
      copyLink: true,
      remove: false,
    });
  });

  it("shows no sent time for one never sent from Together (AC18, AC19)", () => {
    expect(row({ lastStatus: undefined })).toMatchObject({
      showSent: false,
      sendAgain: true,
    });
  });

  it("drops Send again and the sent time when it bounced (AC23)", () => {
    expect(row({ lastStatus: "bounced" })).toMatchObject({
      showSent: false,
      bounced: true,
      sendAgain: false,
      copyLink: true,
    });
  });

  it("gives an open-link invite Copy link only (AC17)", () => {
    expect(row({ email: null, lastStatus: undefined })).toMatchObject({
      sendAgain: false,
      copyLink: true,
    });
  });

  it("gives an expired invite Remove only (AC17)", () => {
    expect(row({ expired: true, lastStatus: "bounced" })).toEqual({
      showSent: false,
      bounced: false,
      sendAgain: false,
      copyLink: false,
      remove: true,
    });
  });

  it("hides Send again while sending is paused (AC24)", () => {
    expect(row({ paused: true })).toMatchObject({
      sendAgain: false,
      copyLink: true,
    });
  });
});

describe("inviteResultPanel", () => {
  const retry = {};

  it("shows the sent panel after a send, or after Send again works", () => {
    expect(inviteResultPanel({ sent: true, retry, paused: false })).toEqual({
      kind: "sent",
    });
    expect(
      inviteResultPanel({
        sent: false,
        notSent: INVITE_MESSAGES.failed,
        retry: { message: INVITE_MESSAGES.sentAgain },
        paused: false,
      }),
    ).toEqual({ kind: "sent" });
  });

  it("splits the failure into two lines and offers Send again (AC19)", () => {
    expect(
      inviteResultPanel({
        sent: false,
        notSent: INVITE_MESSAGES.failed,
        retry,
        paused: false,
      }),
    ).toEqual({
      kind: "notSent",
      lines: [
        "We saved the invite but couldn't send the email.",
        "Try Send again, or copy the link and text it to them.",
      ],
      sendAgain: true,
    });
  });

  it.each([
    INVITE_MESSAGES.cap,
    INVITE_MESSAGES.paused,
    INVITE_MESSAGES.senderPaused,
  ])("offers only Copy link for %s", (notSent) => {
    expect(
      inviteResultPanel({ sent: false, notSent, retry, paused: false }),
    ).toEqual({ kind: "notSent", lines: [notSent], sendAgain: false });
  });

  it("shows what Send again said when it fails again", () => {
    expect(
      inviteResultPanel({
        sent: false,
        notSent: INVITE_MESSAGES.failed,
        retry: { error: INVITE_MESSAGES.bouncedAgain, bounced: true },
        paused: false,
      }),
    ).toEqual({
      kind: "notSent",
      lines: [INVITE_MESSAGES.bouncedAgain],
      sendAgain: false,
    });
  });
});

describe("isAddressError", () => {
  it.each([
    INVITE_MESSAGES.empty,
    INVITE_MESSAGES.invalid,
    INVITE_MESSAGES.inbox,
    INVITE_MESSAGES.bouncedNew,
  ])("marks the email box for %s", (error) => {
    expect(isAddressError(error)).toBe(true);
  });

  it.each([
    INVITE_MESSAGES.offline,
    INVITE_MESSAGES.notAllowed,
    INVITE_MESSAGES.coupleNotAllowed,
    "duplicate key value violates unique constraint",
    undefined,
  ])("leaves the email box alone for %s", (error) => {
    expect(isAddressError(error)).toBe(false);
  });
});

describe("invite screens (AC16)", () => {
  it("have no mailto links or email-app buttons left", () => {
    for (const file of [
      "components/wedding/invite-forms.tsx",
      "components/wedding/sections/team.tsx",
    ]) {
      const source = readFileSync(file, "utf8");
      expect(source).not.toMatch(/mailto:|Email the invite|Write an email/);
    }
  });
});
