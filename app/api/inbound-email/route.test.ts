import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getWeddingByEmailSlug: vi.fn(),
  findEmailCopy: vi.fn(),
  findThreadParent: vi.fn(),
  saveInboundEmail: vi.fn(),
  uploadEmailAttachment: vi.fn(),
  getReceivedEmail: vi.fn(),
  listReceivedAttachments: vi.fn(),
  downloadAttachment: vi.fn(),
  setSendStatus: vi.fn(),
  deleteEmailAttachments: vi.fn(),
}));

vi.mock("@/lib/db/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/lib/db/weddings", () => ({
  getWeddingByEmailSlug: mocks.getWeddingByEmailSlug,
}));
vi.mock("@/lib/db/email-sends", () => ({
  setSendStatus: mocks.setSendStatus,
}));
vi.mock("@/lib/db/emails", () => ({
  deleteEmailAttachments: mocks.deleteEmailAttachments,
  findEmailCopy: mocks.findEmailCopy,
  findThreadParent: mocks.findThreadParent,
  saveInboundEmail: mocks.saveInboundEmail,
  uploadEmailAttachment: mocks.uploadEmailAttachment,
}));
vi.mock("@/lib/email/resend", () => ({
  getReceivedEmail: mocks.getReceivedEmail,
  listReceivedAttachments: mocks.listReceivedAttachments,
  downloadAttachment: mocks.downloadAttachment,
}));

const { POST } = await import("@/app/api/inbound-email/route");

const key = Buffer.from("test-signing-key-0123456789");
const NEW = "mail.togetherwed.com";
const OLD = "jorauthook.resend.app";

function request(data: Record<string, unknown>, type = "email.received") {
  const body = JSON.stringify({
    type,
    created_at: "2026-11-30T16:00:00Z",
    data: {
      email_id: "em_1",
      created_at: "2026-11-30T16:00:00Z",
      from: "Bloom Florals <hello@bloomflorals.example>",
      to: [],
      subject: "Your quote",
      ...data,
    },
  });
  const id = "msg_1";
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = `v1,${createHmac("sha256", key)
    .update(`${id}.${timestamp}.${body}`)
    .digest("base64")}`;
  return new Request("http://localhost/api/inbound-email", {
    method: "POST",
    headers: {
      "svix-id": id,
      "svix-timestamp": timestamp,
      "svix-signature": signature,
    },
    body,
  });
}

beforeEach(() => {
  vi.stubEnv("RESEND_WEBHOOK_SECRET", `whsec_${key.toString("base64")}`);
  vi.stubEnv("INBOUND_EMAIL_DOMAIN", NEW);
  vi.stubEnv("INBOUND_EMAIL_OLD_DOMAINS", OLD);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.getWeddingByEmailSlug.mockImplementation(async (_db, slug: string) =>
    slug === "maya-jordan" ? { id: "wedding-1" } : null,
  );
  mocks.findEmailCopy.mockResolvedValue(null);
  mocks.findThreadParent.mockResolvedValue(null);
  mocks.saveInboundEmail.mockResolvedValue({ id: "email-1" });
  mocks.getReceivedEmail.mockResolvedValue({
    id: "em_1",
    from: "Bloom Florals <hello@bloomflorals.example>",
    to: [],
    subject: "Your quote",
    text: "Hi Maya, the quote is attached.",
    html: null,
    created_at: "2026-11-30T16:00:00Z",
  });
  mocks.listReceivedAttachments.mockResolvedValue([]);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  for (const mock of Object.values(mocks)) mock.mockReset();
});

describe("POST /api/inbound-email", () => {
  it.each([
    ["the new domain", `maya-jordan@${NEW}`],
    ["the old domain", `maya-jordan@${OLD}`],
    ["a +tag on the new domain", `maya-jordan+venue@${NEW}`],
    ["a +tag on the old domain", `maya-jordan+venue@${OLD}`],
  ])("saves mail sent to %s to the wedding", async (_, to) => {
    const res = await POST(request({ to: [to] }));
    expect(res.status).toBe(200);
    expect(mocks.getWeddingByEmailSlug).toHaveBeenCalledWith(
      expect.anything(),
      "maya-jordan",
    );
    expect(mocks.saveInboundEmail).toHaveBeenCalledTimes(1);
    expect(mocks.saveInboundEmail.mock.calls[0][1]).toMatchObject({
      wedding_id: "wedding-1",
      provider_message_id: "em_1",
      from_address: "hello@bloomflorals.example",
      from_name: "Bloom Florals",
      to_address: to,
      subject: "Your quote",
      body_text: "Hi Maya, the quote is attached.",
    });
  });

  it.each([
    ["an unknown slug on the new domain", `nobody@${NEW}`],
    ["an unknown slug on the old domain", `nobody@${OLD}`],
    ["another domain", "maya-jordan@example.com"],
  ])("acknowledges and drops mail to %s", async (_, to) => {
    const res = await POST(request({ to: [to] }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ignored: "unknown inbox" });
    expect(mocks.getReceivedEmail).not.toHaveBeenCalled();
    expect(mocks.saveInboundEmail).not.toHaveBeenCalled();
  });

  it("saves once when one delivery lists the wedding on both domains", async () => {
    await POST(
      request({ to: [`maya-jordan@${NEW}`], cc: [`maya-jordan@${OLD}`] }),
    );
    expect(mocks.saveInboundEmail).toHaveBeenCalledTimes(1);
    expect(mocks.saveInboundEmail.mock.calls[0][1].to_address).toBe(
      `maya-jordan@${NEW}`,
    );
  });

  it("drops a second delivery of the same message to the other domain", async () => {
    mocks.findEmailCopy.mockResolvedValue({ id: "email-1" });
    mocks.listReceivedAttachments.mockResolvedValue([
      {
        id: "att_1",
        filename: "quote.pdf",
        size: 100,
        content_type: "application/pdf",
        content_disposition: "attachment",
        download_url: "https://example.com/quote.pdf",
      },
    ]);
    const res = await POST(
      request({ email_id: "em_2", to: [`maya-jordan@${OLD}`] }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: "email-1", duplicate: true });
    expect(mocks.findEmailCopy).toHaveBeenCalledWith(
      expect.anything(),
      "wedding-1",
      {
        from_address: "hello@bloomflorals.example",
        subject: "Your quote",
        body_text: "Hi Maya, the quote is attached.",
        body_html: null,
        received_at: "2026-11-30T16:00:00Z",
        attachment_names: ["quote.pdf"],
        message_id: null,
      },
    );
    expect(mocks.downloadAttachment).not.toHaveBeenCalled();
    expect(mocks.uploadEmailAttachment).not.toHaveBeenCalled();
    expect(mocks.saveInboundEmail).not.toHaveBeenCalled();
  });

  it("saves the Message-ID and finds a second delivery by it", async () => {
    const saved: string[] = [];
    mocks.findEmailCopy.mockImplementation(
      async (_db, _wedding, email: { message_id: string | null }) =>
        email.message_id && saved.includes(email.message_id)
          ? { id: "email-1" }
          : null,
    );
    mocks.saveInboundEmail.mockImplementation(
      async (_db, row: { message_id: string }) => {
        saved.push(row.message_id);
        return { id: "email-1" };
      },
    );
    const first = await POST(
      request({
        email_id: "em_1",
        message_id: "abc@bloomflorals.example",
        to: [`maya-jordan@${NEW}`],
      }),
    );
    const second = await POST(
      request({
        email_id: "em_2",
        message_id: "<abc@bloomflorals.example>",
        to: [`maya-jordan@${OLD}`],
      }),
    );
    expect(await first.json()).toEqual({ id: "email-1", duplicate: false });
    expect(await second.json()).toEqual({ id: "email-1", duplicate: true });
    expect(mocks.saveInboundEmail).toHaveBeenCalledTimes(1);
    expect(mocks.saveInboundEmail.mock.calls[0][1].message_id).toBe(
      "<abc@bloomflorals.example>",
    );
  });

  it("compares only the attachments it would store, by their stored names", async () => {
    mocks.listReceivedAttachments.mockResolvedValue([
      {
        id: "att_1",
        filename: "Quote (final).pdf",
        size: 100,
        content_type: "application/pdf",
        content_disposition: "attachment",
        download_url: "https://example.com/1",
      },
      {
        id: "att_2",
        filename: "logo.png",
        size: 100,
        content_type: "image/png",
        content_disposition: "inline",
        download_url: "https://example.com/2",
      },
      {
        id: "att_3",
        filename: "huge.mov",
        size: 26 * 1024 * 1024,
        content_type: "video/quicktime",
        content_disposition: "attachment",
        download_url: "https://example.com/3",
      },
    ]);
    mocks.downloadAttachment.mockResolvedValue(new ArrayBuffer(1));
    mocks.uploadEmailAttachment.mockResolvedValue("w/x-Quote_final_.pdf");
    await POST(request({ to: [`maya-jordan@${NEW}`] }));
    expect(mocks.findEmailCopy.mock.calls[0][2].attachment_names).toEqual([
      "Quote_final_.pdf",
    ]);
    expect(mocks.uploadEmailAttachment).toHaveBeenCalledTimes(1);
    expect(mocks.saveInboundEmail).toHaveBeenCalledTimes(1);
  });

  it("removes stored files when another delivery was saved first", async () => {
    mocks.listReceivedAttachments.mockResolvedValue([
      {
        id: "att_1",
        filename: "quote.pdf",
        size: 100,
        content_type: "application/pdf",
        content_disposition: "attachment",
        download_url: "https://example.com/1",
      },
    ]);
    mocks.downloadAttachment.mockResolvedValue(new ArrayBuffer(1));
    mocks.uploadEmailAttachment.mockResolvedValue("wedding-1/x-quote.pdf");
    mocks.saveInboundEmail.mockResolvedValue(null);
    const res = await POST(request({ to: [`maya-jordan@${NEW}`] }));
    expect(await res.json()).toEqual({ id: null, duplicate: true });
    expect(mocks.deleteEmailAttachments).toHaveBeenCalledWith(
      expect.anything(),
      ["wedding-1/x-quote.pdf"],
    );
  });

  it.each([
    ["email.bounced", "bounced"],
    ["email.complained", "complained"],
  ])("marks the send on %s", async (type, status) => {
    mocks.setSendStatus.mockResolvedValue(true);
    const res = await POST(
      request({ email_id: "re_123", to: ["aunt.linda@example.com"] }, type),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status, matched: true });
    expect(mocks.setSendStatus).toHaveBeenCalledWith(
      expect.anything(),
      "re_123",
      status,
    );
    expect(mocks.getReceivedEmail).not.toHaveBeenCalled();
    expect(mocks.saveInboundEmail).not.toHaveBeenCalled();
  });

  it("answers 200 to a bounce for an email it didn't send", async () => {
    mocks.setSendStatus.mockResolvedValue(false);
    const res = await POST(request({ email_id: "re_other" }, "email.bounced"));
    expect(res.status).toBe(200);
  });

  it("ignores other event types", async () => {
    const res = await POST(request({}, "email.delivered"));
    expect(await res.json()).toEqual({ ignored: "email.delivered" });
    expect(mocks.setSendStatus).not.toHaveBeenCalled();
  });

  it("keeps working with only the old single-domain setup", async () => {
    vi.stubEnv("INBOUND_EMAIL_DOMAIN", OLD);
    vi.stubEnv("INBOUND_EMAIL_OLD_DOMAINS", "");
    await POST(request({ to: [`maya-jordan@${OLD}`] }));
    expect(mocks.saveInboundEmail).toHaveBeenCalledTimes(1);
  });

  it("answers 500 when no inbox domain is set", async () => {
    vi.stubEnv("INBOUND_EMAIL_DOMAIN", "");
    vi.stubEnv("INBOUND_EMAIL_OLD_DOMAINS", "");
    const res = await POST(request({ to: [`maya-jordan@${NEW}`] }));
    expect(res.status).toBe(500);
  });

  it("threads an incoming reply via In-Reply-To / References", async () => {
    mocks.getReceivedEmail.mockResolvedValue({
      id: "em_reply",
      from: "Bloom Florals <hello@bloomflorals.example>",
      to: [`maya-jordan@${NEW}`],
      subject: "Re: Your quote",
      text: "Yes, June 12 is open!",
      html: null,
      created_at: "2026-12-02T10:00:00Z",
      headers: {
        "in-reply-to": "<sent-2@mail.togetherwed.com>",
        references:
          "<root-1@bloomflorals.example> <sent-2@mail.togetherwed.com>",
      },
    });
    mocks.findThreadParent.mockResolvedValue({
      id: "email-sent-2",
      thread_id: "email-root-1",
      message_id: "<sent-2@mail.togetherwed.com>",
    });

    const res = await POST(
      request({
        email_id: "em_reply",
        message_id: "<reply-3@bloomflorals.example>",
        to: [`maya-jordan@${NEW}`],
        subject: "Re: Your quote",
      }),
    );

    expect(res.status).toBe(200);
    expect(mocks.findThreadParent).toHaveBeenCalledWith(
      expect.anything(),
      "wedding-1",
      ["<sent-2@mail.togetherwed.com>", "<root-1@bloomflorals.example>"],
    );
    expect(mocks.saveInboundEmail.mock.calls[0][1]).toMatchObject({
      in_reply_to_email_id: "email-sent-2",
      thread_id: "email-root-1",
      message_id: "<reply-3@bloomflorals.example>",
    });
  });
});
