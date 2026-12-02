import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  getMyMembership: vi.fn(),
  getWedding: vi.fn(),
  isSendingPaused: vi.fn(),
  isSenderPaused: vi.fn(),
  countSendsBySenderSince: vi.fn(),
  isAddressBounced: vi.fn(),
  countSendsSince: vi.fn(),
  recordSend: vi.fn(),
  saveSentEmail: vi.fn(),
  getEmail: vi.fn(),
  getEmailThread: vi.fn(),
}));

vi.mock("@/lib/db/auth", () => ({ getCurrentUser: db.getCurrentUser }));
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
vi.mock("@/lib/db/emails", () => ({
  saveSentEmail: db.saveSentEmail,
  getEmail: db.getEmail,
  getEmailThread: db.getEmailThread,
}));

const { sendNewEmail, sendReplyEmail } =
  await import("@/lib/email/send-new-email");
import type { Db } from "@/lib/db/shared";

const form = {
  to: "Hello@BloomFlorals.example.com",
  subject: "June 12",
  message: "Do you have June 12 open?",
};
const sender = vi.fn();
const deps = () => ({
  sender,
  domains: {
    primary: "mail.togetherwed.com",
    all: ["mail.togetherwed.com", "jorauthook.resend.app"],
  },
  now: new Date("2026-12-02T18:00:00Z"),
});
const send = (f: Partial<typeof form> = form) =>
  sendNewEmail({} as Db, "wedding-1", f, deps());

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  db.getCurrentUser.mockResolvedValue({ id: "user-planner" });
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
  db.saveSentEmail.mockResolvedValue("email-1");
  sender.mockResolvedValue({ id: "re_456" });
});
afterEach(() => vi.clearAllMocks());

describe("sendNewEmail (spec 004, step 6a)", () => {
  it("sends from the couple's names at the wedding address, then saves and records it", async () => {
    await expect(send()).resolves.toEqual({
      ok: true,
      to: "hello@bloomflorals.example.com",
      emailId: "email-1",
    });
    expect(sender).toHaveBeenCalledWith(
      expect.objectContaining({
        from: '"Maya & Jordan" <maya-jordan@mail.togetherwed.com>',
        to: "hello@bloomflorals.example.com",
        subject: "June 12",
        text: "Do you have June 12 open?",
      }),
    );
    expect(db.saveSentEmail).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        wedding_id: "wedding-1",
        from_address: "maya-jordan@mail.togetherwed.com",
        from_name: "Maya & Jordan",
        to_address: "hello@bloomflorals.example.com",
        sent_by: "user-planner",
      }),
    );
    expect(db.recordSend).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        invite_id: null,
        email_id: "email-1",
        provider_id: "re_456",
        sent_by: "user-planner",
      }),
    );
  });

  it("refuses helpers and outsiders before anything is sent (N1)", async () => {
    db.getMyMembership.mockResolvedValue({ role: "helper" });
    await expect(send()).resolves.toEqual({ ok: false, reason: "notAllowed" });
    db.getMyMembership.mockResolvedValue(null);
    await expect(send()).resolves.toEqual({ ok: false, reason: "notAllowed" });
    expect(sender).not.toHaveBeenCalled();
  });

  it("refuses a bad form before checking anything else (N2)", async () => {
    await expect(
      send({ ...form, to: "maya-jordan@jorauthook.resend.app" }),
    ).resolves.toEqual({ ok: false, reason: "toInbox" });
    await expect(send({ ...form, message: " " })).resolves.toEqual({
      ok: false,
      reason: "messageEmpty",
    });
    expect(db.isSendingPaused).not.toHaveBeenCalled();
    expect(sender).not.toHaveBeenCalled();
  });

  it.each([
    ["paused", () => db.isSendingPaused.mockResolvedValue(true)],
    ["senderPaused", () => db.isSenderPaused.mockResolvedValue(true)],
    ["bounced", () => db.isAddressBounced.mockResolvedValue(true)],
    ["cap", () => db.countSendsSince.mockResolvedValue(30)],
    ["cap", () => db.countSendsBySenderSince.mockResolvedValue(30)],
  ])("applies the same checks as invites: %s (N4)", async (reason, setUp) => {
    setUp();
    await expect(send()).resolves.toEqual({ ok: false, reason });
    expect(sender).not.toHaveBeenCalled();
    expect(db.saveSentEmail).not.toHaveBeenCalled();
  });

  it("saves nothing as sent when the send fails (N6)", async () => {
    sender.mockRejectedValue(new Error("Resend is down"));
    await expect(send()).resolves.toEqual({ ok: false, reason: "failed" });
    expect(db.saveSentEmail).not.toHaveBeenCalled();
    expect(db.recordSend).not.toHaveBeenCalled();
  });

  it("still reports sent when saving fails after the email went out", async () => {
    db.saveSentEmail.mockRejectedValue(new Error("db down"));
    await expect(send()).resolves.toEqual({
      ok: true,
      to: "hello@bloomflorals.example.com",
      emailId: null,
    });
    expect(db.recordSend).toHaveBeenCalledWith(
      {},
      expect.objectContaining({ email_id: null, provider_id: "re_456" }),
    );
  });
});

describe("sendReplyEmail (spec 004, step 5)", () => {
  it("sets In-Reply-To and References from the thread and saves thread_id + message_id", async () => {
    db.getEmail.mockResolvedValue({
      id: "email-2",
      wedding_id: "wedding-1",
      thread_id: "email-root",
      message_id: "<reply@vendor.example>",
    });
    db.getEmailThread.mockResolvedValue([
      { id: "email-root", message_id: "<root@together.example>" },
      { id: "email-2", message_id: "<reply@vendor.example>" },
    ]);
    const getMessageId = vi.fn(async () => "<sent-3@mail.togetherwed.com>");

    const result = await sendReplyEmail(
      {} as Db,
      "wedding-1",
      "email-2",
      { ...form, subject: "Re: June 12" },
      { ...deps(), getMessageId },
    );

    expect(result).toEqual({
      ok: true,
      to: "hello@bloomflorals.example.com",
      emailId: "email-1",
    });
    expect(sender).toHaveBeenCalledWith(
      expect.objectContaining({
        subject: "Re: June 12",
        headers: {
          "In-Reply-To": "<reply@vendor.example>",
          References: "<root@together.example> <reply@vendor.example>",
        },
      }),
    );
    expect(db.saveSentEmail).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        in_reply_to_email_id: "email-2",
        thread_id: "email-root",
        message_id: "<sent-3@mail.togetherwed.com>",
      }),
    );
  });

  it("omits threading headers when none of the messages have a Message-ID", async () => {
    db.getEmail.mockResolvedValue({
      id: "email-root",
      wedding_id: "wedding-1",
      thread_id: null,
      message_id: null,
    });
    db.getEmailThread.mockResolvedValue([
      { id: "email-root", message_id: null },
    ]);

    const result = await sendReplyEmail(
      {} as Db,
      "wedding-1",
      "email-root",
      form,
      deps(),
    );
    expect(result).toMatchObject({ ok: true });
    expect(sender).toHaveBeenCalledWith(
      expect.objectContaining({ headers: undefined }),
    );
    expect(db.saveSentEmail).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        in_reply_to_email_id: "email-root",
        thread_id: "email-root",
      }),
    );
  });

  it("refuses replies to an email from another wedding", async () => {
    db.getEmail.mockResolvedValue({
      id: "email-other",
      wedding_id: "wedding-other",
      thread_id: null,
      message_id: null,
    });
    await expect(
      sendReplyEmail({} as Db, "wedding-1", "email-other", form, deps()),
    ).resolves.toEqual({ ok: false, reason: "notAllowed" });
    expect(sender).not.toHaveBeenCalled();
  });
});
