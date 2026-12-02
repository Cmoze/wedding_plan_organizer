import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  sendWeeklyDigests: vi.fn(),
}));

vi.mock("@/lib/db/supabase/admin", () => ({
  createAdminClient: () => ({}),
}));
vi.mock("@/lib/email/resend", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/email/send-notifications", () => ({
  sendWeeklyDigests: m.sendWeeklyDigests,
}));

const { GET } = await import("@/app/api/cron/weekly-digest/route");

beforeEach(() => {
  vi.stubEnv("CRON_SECRET", "cron-secret-123");
  vi.stubEnv("INBOUND_EMAIL_DOMAIN", "mail.togetherwed.com");
  vi.spyOn(console, "error").mockImplementation(() => {});
  m.sendWeeklyDigests.mockResolvedValue({ sent: 1, skipped: 0, failed: 0 });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("GET /api/cron/weekly-digest", () => {
  it("rejects unauthorized requests and missing CRON_SECRET", async () => {
    const noAuth = await GET(
      new Request("http://localhost:3000/api/cron/weekly-digest"),
    );
    expect(noAuth.status).toBe(401);

    const badAuth = await GET(
      new Request("http://localhost:3000/api/cron/weekly-digest", {
        headers: { authorization: "Bearer wrong" },
      }),
    );
    expect(badAuth.status).toBe(401);

    vi.stubEnv("CRON_SECRET", "");
    const unconfigured = await GET(
      new Request("http://localhost:3000/api/cron/weekly-digest"),
    );
    expect(unconfigured.status).toBe(500);
    expect(m.sendWeeklyDigests).not.toHaveBeenCalled();
  });

  it("runs weekly digests when authorized", async () => {
    const weddingId = "22222222-2222-4222-8222-222222222222";
    const res = await GET(
      new Request(
        `http://localhost:3000/api/cron/weekly-digest?weddingId=${weddingId}`,
        { headers: { authorization: "Bearer cron-secret-123" } },
      ),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ sent: 1, skipped: 0, failed: 0 });
    expect(m.sendWeeklyDigests).toHaveBeenCalledWith(expect.anything(), {
      weddingId,
    });
  });
});
