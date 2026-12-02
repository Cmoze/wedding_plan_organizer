import { describe, expect, it, vi } from "vitest";
import type { EmailSender } from "@/lib/email/send-invite";
import {
  RESET_EMAIL_LIMIT,
  RESET_IP_LIMIT,
  sendPasswordResetEmail,
} from "@/lib/email/send-password-reset";

const DOMAINS = {
  primary: "mail.togetherwed.com",
  all: ["mail.togetherwed.com", "old.resend.app"],
};

describe("sendPasswordResetEmail", () => {
  it("rejects empty, invalid, and wedding inbox addresses before hitting Supabase", async () => {
    const generateLink = vi.fn();
    const sender = vi.fn();
    const deps = {
      generateLink,
      sender,
      origin: "https://togetherwed.com",
      domains: DOMAINS,
    };

    expect(await sendPasswordResetEmail("   ", deps)).toEqual({
      ok: false,
      reason: "empty",
    });
    expect(await sendPasswordResetEmail("not-an-email", deps)).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(
      await sendPasswordResetEmail("maya-jordan@mail.togetherwed.com", deps),
    ).toEqual({
      ok: false,
      reason: "inbox",
    });
    expect(generateLink).not.toHaveBeenCalled();
    expect(sender).not.toHaveBeenCalled();
  });

  it("treats an unknown account as ok without sending mail", async () => {
    const generateLink = vi.fn(async () => ({
      ok: false as const,
      notFound: true,
    }));
    const sender = vi.fn();

    const result = await sendPasswordResetEmail("nobody@example.com", {
      generateLink,
      sender,
      origin: "https://togetherwed.com",
      domains: DOMAINS,
    });

    expect(result).toEqual({ ok: true, sent: false });
    expect(generateLink).toHaveBeenCalledWith("nobody@example.com");
    expect(sender).not.toHaveBeenCalled();
  });

  it("sends a recovery link from noreply on the primary domain", async () => {
    const generateLink = vi.fn(async () => ({
      ok: true as const,
      hashedToken: "tok-xyz",
    }));
    const sender = vi.fn<EmailSender>(async () => ({ id: "email-1" }));

    const result = await sendPasswordResetEmail(" Couple@Example.com ", {
      generateLink,
      sender,
      origin: "https://togetherwed.com",
      domains: DOMAINS,
      invite: "22222222-2222-4222-8222-222222222222",
    });

    expect(result).toEqual({ ok: true, sent: true });
    expect(generateLink).toHaveBeenCalledWith("couple@example.com");
    expect(sender).toHaveBeenCalledTimes(1);
    const sent = sender.mock.calls[0][0];
    expect(sent.from).toBe('"Together" <noreply@mail.togetherwed.com>');
    expect(sent.to).toBe("couple@example.com");
    expect(sent.text).toContain(
      "https://togetherwed.com/auth/callback?token_hash=tok-xyz&type=recovery&next=%2Freset-password%3Finvite%3D22222222-2222-4222-8222-222222222222",
    );
  });

  it("returns failed when primary domain is missing or Resend throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(
      await sendPasswordResetEmail("a@example.com", {
        generateLink: vi.fn(),
        sender: vi.fn(),
        origin: "https://togetherwed.com",
        domains: { primary: null, all: [] },
      }),
    ).toEqual({ ok: false, reason: "failed" });

    expect(
      await sendPasswordResetEmail("b@example.com", {
        generateLink: async () => ({ ok: true, hashedToken: "tok" }),
        sender: async () => {
          throw new Error("resend down");
        },
        origin: "https://togetherwed.com",
        domains: DOMAINS,
      }),
    ).toEqual({ ok: false, reason: "failed" });
  });

  it("rate-limits repeated requests per email and per IP before generating links", async () => {
    const generateLink = vi.fn(async () => ({
      ok: false as const,
      notFound: true,
    }));
    const deps = {
      generateLink,
      sender: vi.fn(),
      origin: "https://togetherwed.com",
      domains: DOMAINS,
      now: 1_700_000_000_000,
    };

    for (let i = 0; i < RESET_EMAIL_LIMIT.max; i++) {
      expect(await sendPasswordResetEmail("burst@example.com", deps)).toEqual({
        ok: true,
        sent: false,
      });
    }
    expect(await sendPasswordResetEmail("burst@example.com", deps)).toEqual({
      ok: false,
      reason: "rateLimited",
    });
    expect(generateLink).toHaveBeenCalledTimes(RESET_EMAIL_LIMIT.max);

    for (let i = 0; i < RESET_IP_LIMIT.max; i++) {
      expect(
        await sendPasswordResetEmail(`user${i}@example.com`, {
          ...deps,
          ip: "203.0.113.9",
        }),
      ).toEqual({ ok: true, sent: false });
    }
    expect(
      await sendPasswordResetEmail("one-more@example.com", {
        ...deps,
        ip: "203.0.113.9",
      }),
    ).toEqual({ ok: false, reason: "rateLimited" });
  });
});
