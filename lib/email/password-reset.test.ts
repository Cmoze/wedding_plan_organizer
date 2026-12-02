import { describe, expect, it } from "vitest";
import {
  passwordResetEmail,
  passwordResetUrl,
  safeRedirectPath,
  validInviteToken,
} from "@/lib/email/password-reset";

const INVITE = "22222222-2222-4222-8222-222222222222";

describe("safeRedirectPath", () => {
  it("keeps safe relative paths", () => {
    expect(safeRedirectPath("/reset-password")).toBe("/reset-password");
    expect(safeRedirectPath(`/reset-password?invite=${INVITE}`)).toBe(
      `/reset-password?invite=${INVITE}`,
    );
  });

  it("falls back for external, protocol-relative, or malformed paths", () => {
    expect(safeRedirectPath(null)).toBe("/");
    expect(safeRedirectPath("")).toBe("/");
    expect(safeRedirectPath("https://evil.example/reset")).toBe("/");
    expect(safeRedirectPath("//evil.example")).toBe("/");
    expect(safeRedirectPath("/\\evil.example")).toBe("/");
    expect(safeRedirectPath("/reset\r\nLocation: https://evil.example")).toBe(
      "/",
    );
  });
});

describe("validInviteToken", () => {
  it("accepts UUIDs and drops anything else", () => {
    expect(validInviteToken(INVITE)).toBe(INVITE);
    expect(validInviteToken("not-a-uuid")).toBeUndefined();
    expect(validInviteToken(null)).toBeUndefined();
  });
});

describe("passwordResetUrl", () => {
  it("builds a /auth/callback recovery link and preserves valid invite tokens", () => {
    const plain = new URL(
      passwordResetUrl("https://togetherwed.com", "hash-123"),
    );
    expect(plain.origin).toBe("https://togetherwed.com");
    expect(plain.pathname).toBe("/auth/callback");
    expect(plain.searchParams.get("token_hash")).toBe("hash-123");
    expect(plain.searchParams.get("type")).toBe("recovery");
    expect(plain.searchParams.get("next")).toBe("/reset-password");

    const withInvite = new URL(
      passwordResetUrl("https://togetherwed.com", "hash-123", INVITE),
    );
    expect(withInvite.searchParams.get("next")).toBe(
      `/reset-password?invite=${INVITE}`,
    );

    const badInvite = new URL(
      passwordResetUrl("https://togetherwed.com", "hash-123", "bogus"),
    );
    expect(badInvite.searchParams.get("next")).toBe("/reset-password");
  });
});

describe("passwordResetEmail", () => {
  it("builds a complete plain HTML document and text body without images", () => {
    const url =
      "https://togetherwed.com/auth/callback?token_hash=abc&type=recovery";
    const email = passwordResetEmail(url);
    expect(email.subject).toBe("Reset your Together password");
    expect(email.text).toContain(url);
    expect(email.html).toContain("<!doctype html>");
    expect(email.html).toContain(`<title>${email.subject}</title>`);
    expect(email.html).toContain(
      'href="https://togetherwed.com/auth/callback?token_hash=abc&amp;type=recovery"',
    );
    expect(email.html).not.toContain("<img");
  });
});
