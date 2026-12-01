import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  getInvite: vi.fn(),
  getMyMembership: vi.fn(),
  getWedding: vi.fn(),
  isSendingPaused: vi.fn(),
  isSenderPaused: vi.fn(),
  countSendsBySenderSince: vi.fn(),
  isAddressBounced: vi.fn(),
  countSendsSince: vi.fn(),
  recordSend: vi.fn(),
}));

vi.mock("@/lib/db/auth", () => ({ getCurrentUser: db.getCurrentUser }));
vi.mock("@/lib/db/invites", async (original) => ({
  ...(await original<typeof import("@/lib/db/invites")>()),
  getInvite: db.getInvite,
}));
vi.mock("@/lib/db/weddings", () => ({
  getMyMembership: db.getMyMembership,
  getWedding: db.getWedding,
}));
vi.mock("@/lib/db/email-sends", () => ({
  isSendingPaused: db.isSendingPaused,
  isSenderPaused: db.isSenderPaused,
  countSendsBySenderSince: db.countSendsBySenderSince,
  isAddressBounced: db.isAddressBounced,
  countSendsSince: db.countSendsSince,
  recordSend: db.recordSend,
}));

const { sendInviteEmail, DAILY_CAP } = await import("@/lib/email/send-invite");
import type { Db } from "@/lib/db/shared";

const now = new Date("2026-12-01T22:42:00Z");
const invite = {
  id: "invite-1",
  wedding_id: "wedding-1",
  token: "3f6c0000-0000-4000-8000-000000000000",
  role: "helper",
  email: "aunt.linda@example.com",
  expires_at: "2026-12-14T15:00:00Z",
  accepted_at: null,
};
const sender = vi.fn();
const deps = (): Parameters<typeof sendInviteEmail>[2] => ({
  sender,
  origin: "https://togetherwedding.vercel.app",
  domains: {
    primary: "mail.togetherwed.com",
    all: ["mail.togetherwed.com", "jorauthook.resend.app"],
  },
  now,
});
const send = (
  extra: Partial<ReturnType<typeof deps>> & { cap?: number } = {},
) => sendInviteEmail({} as Db, "invite-1", { ...deps(), ...extra });

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  db.getCurrentUser.mockResolvedValue({ id: "user-planner" });
  db.getInvite.mockResolvedValue(invite);
  db.getMyMembership.mockResolvedValue({
    role: "planner",
    display_name: "Priya",
  });
  db.getWedding.mockResolvedValue({
    partner1_name: "Maya",
    partner2_name: "Jordan",
    email_slug: "maya-jordan",
  });
  db.isSendingPaused.mockResolvedValue(false);
  db.isSenderPaused.mockResolvedValue(false);
  db.countSendsBySenderSince.mockResolvedValue(0);
  db.isAddressBounced.mockResolvedValue(false);
  db.countSendsSince.mockResolvedValue(0);
  db.recordSend.mockResolvedValue(undefined);
  sender.mockResolvedValue({ id: "re_123" });
});

afterEach(() => {
  vi.restoreAllMocks();
  for (const mock of [...Object.values(db), sender]) mock.mockReset();
});

describe("sendInviteEmail", () => {
  it("sends from the couple's names at the wedding address and records it", async () => {
    expect(await send()).toEqual({ ok: true, sentAt: now.toISOString() });
    expect(sender).toHaveBeenCalledTimes(1);
    const email = sender.mock.calls[0][0];
    expect(email.from).toBe(
      '"Maya & Jordan" <maya-jordan@mail.togetherwed.com>',
    );
    expect(email.to).toBe("aunt.linda@example.com");
    expect(email.subject).toBe(
      "You're invited to help plan Maya & Jordan's wedding",
    );
    expect(email.text).toContain("Priya, Maya & Jordan's planner invited you");
    expect(email.text).toContain(
      "https://togetherwedding.vercel.app/invite/3f6c0000-0000-4000-8000-000000000000",
    );
    expect(db.recordSend).toHaveBeenCalledWith(expect.anything(), {
      wedding_id: "wedding-1",
      invite_id: "invite-1",
      to_address: "aunt.linda@example.com",
      sent_by: "user-planner",
      provider_id: "re_123",
    });
  });

  it("refuses a helper without sending", async () => {
    db.getMyMembership.mockResolvedValue({
      role: "helper",
      display_name: "Sam",
    });
    expect(await send()).toEqual({ ok: false, reason: "notAllowed" });
    expect(sender).not.toHaveBeenCalled();
  });

  it("refuses someone who can't see the invite (another wedding, or not signed in)", async () => {
    db.getInvite.mockResolvedValue(null);
    expect(await send()).toEqual({ ok: false, reason: "notAllowed" });
    db.getCurrentUser.mockResolvedValue(null);
    expect(await send()).toEqual({ ok: false, reason: "notAllowed" });
    expect(sender).not.toHaveBeenCalled();
  });

  it("doesn't send an open-link invite or an expired or used one", async () => {
    db.getInvite.mockResolvedValueOnce({ ...invite, email: null });
    expect(await send()).toEqual({ ok: false, reason: "noEmail" });
    db.getInvite.mockResolvedValueOnce({
      ...invite,
      expires_at: "2026-12-01T22:00:00Z",
    });
    expect(await send()).toEqual({ ok: false, reason: "expired" });
    db.getInvite.mockResolvedValueOnce({
      ...invite,
      accepted_at: "2026-12-01T10:00:00Z",
    });
    expect(await send()).toEqual({ ok: false, reason: "expired" });
    expect(sender).not.toHaveBeenCalled();
  });

  it("doesn't send while the wedding is paused", async () => {
    db.isSendingPaused.mockResolvedValue(true);
    expect(await send()).toEqual({ ok: false, reason: "paused" });
    expect(sender).not.toHaveBeenCalled();
  });

  it("doesn't send when the sender is paused by a spam report in any wedding (AC29)", async () => {
    db.isSenderPaused.mockResolvedValue(true);
    expect(await send()).toEqual({ ok: false, reason: "senderPaused" });
    expect(db.isSenderPaused).toHaveBeenCalledWith(
      expect.anything(),
      "user-planner",
    );
    expect(sender).not.toHaveBeenCalled();
  });

  it("reports the wedding's pause when the wedding and the sender are both paused", async () => {
    db.isSendingPaused.mockResolvedValue(true);
    db.isSenderPaused.mockResolvedValue(true);
    expect(await send()).toEqual({ ok: false, reason: "paused" });
    expect(sender).not.toHaveBeenCalled();
  });

  it("stops at the per-person cap across weddings (AC28)", async () => {
    db.countSendsBySenderSince.mockResolvedValue(DAILY_CAP);
    expect(await send()).toEqual({ ok: false, reason: "cap" });
    expect(db.countSendsBySenderSince).toHaveBeenCalledWith(
      expect.anything(),
      "user-planner",
      new Date("2026-11-30T22:42:00Z"),
    );
    db.countSendsBySenderSince.mockResolvedValue(DAILY_CAP - 1);
    expect((await send()).ok).toBe(true);
    expect(sender).toHaveBeenCalledTimes(1);
  });

  it("doesn't send to an address that bounced in this wedding", async () => {
    db.isAddressBounced.mockResolvedValue(true);
    expect(await send()).toEqual({ ok: false, reason: "bounced" });
    expect(db.isAddressBounced).toHaveBeenCalledWith(
      expect.anything(),
      "wedding-1",
      "aunt.linda@example.com",
    );
    expect(sender).not.toHaveBeenCalled();
  });

  it("stops at the cap, counting the last 24 hours", async () => {
    db.countSendsSince.mockResolvedValue(DAILY_CAP);
    expect(await send()).toEqual({ ok: false, reason: "cap" });
    expect(db.countSendsSince.mock.calls[0][2]).toEqual(
      new Date("2026-11-30T22:42:00Z"),
    );
    db.countSendsSince.mockResolvedValue(2);
    expect(await send({ cap: 2 })).toEqual({ ok: false, reason: "cap" });
    db.countSendsSince.mockResolvedValue(DAILY_CAP - 1);
    expect((await send()).ok).toBe(true);
    expect(sender).toHaveBeenCalledTimes(1);
  });

  it("reports a failed send and records nothing", async () => {
    sender.mockRejectedValue(new Error("Resend 429"));
    expect(await send()).toEqual({ ok: false, reason: "failed" });
    expect(db.recordSend).not.toHaveBeenCalled();
  });

  it("still reports a send that went out when recording it fails", async () => {
    db.recordSend.mockRejectedValue(new Error("db down"));
    expect((await send()).ok).toBe(true);
  });

  it("doesn't send without a domain to send from", async () => {
    expect(await send({ domains: { primary: null, all: [] } })).toEqual({
      ok: false,
      reason: "failed",
    });
    expect(sender).not.toHaveBeenCalled();
  });
});
