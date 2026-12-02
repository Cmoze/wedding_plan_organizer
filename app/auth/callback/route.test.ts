import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  verifyOtp: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

vi.mock("next/navigation", () => ({ redirect: m.redirect }));
vi.mock("@/lib/db/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      verifyOtp: m.verifyOtp,
      exchangeCodeForSession: m.exchangeCodeForSession,
    },
  }),
}));

const { GET } = await import("@/app/auth/callback/route");

beforeEach(() => {
  vi.clearAllMocks();
});

describe("GET /auth/callback", () => {
  it("verifies token_hash and redirects to the validated next path", async () => {
    m.verifyOtp.mockResolvedValueOnce({ error: null });
    const req = new NextRequest(
      "https://togetherwed.com/auth/callback?token_hash=abc&type=recovery&next=%2Freset-password",
    );

    await expect(GET(req)).rejects.toThrow("NEXT_REDIRECT:/reset-password");
    expect(m.verifyOtp).toHaveBeenCalledWith({
      token_hash: "abc",
      type: "recovery",
    });
  });

  it("blocks open redirects in next", async () => {
    m.exchangeCodeForSession.mockResolvedValueOnce({ error: null });
    const req = new NextRequest(
      "https://togetherwed.com/auth/callback?code=xyz&next=//evil.example",
    );

    await expect(GET(req)).rejects.toThrow("NEXT_REDIRECT:/");
  });

  it("sends broken recovery links to /reset-password?error=link and preserves invite", async () => {
    m.verifyOtp.mockResolvedValueOnce({ error: new Error("expired") });
    const req = new NextRequest(
      "https://togetherwed.com/auth/callback?token_hash=bad&type=recovery&next=%2Freset-password%3Finvite%3D22222222-2222-4222-8222-222222222222",
    );

    await expect(GET(req)).rejects.toThrow(
      "NEXT_REDIRECT:/reset-password?error=link&invite=22222222-2222-4222-8222-222222222222",
    );
  });
});
