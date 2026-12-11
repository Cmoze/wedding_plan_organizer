import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const createClient = vi.fn();
vi.mock("@/lib/db/supabase/server", () => ({ createClient }));
const getCurrentUser = vi.fn();
vi.mock("@/lib/db/auth", () => ({ getCurrentUser }));
const getEmail = vi.fn();
const getEmailThread = vi.fn();
vi.mock("@/lib/db/emails", () => ({ getEmail, getEmailThread }));
const checkAiAccess = vi.fn();
vi.mock("@/lib/ai/http", () => ({
  aiErrorResponse: (error: unknown) => {
    const code = (error as { code?: string }).code;
    return Response.json(
      { error: String(error), code },
      {
        status: code === "unavailable" ? 503 : 500,
      },
    );
  },
  checkAiAccess,
  jsonError: (status: number, error: string, code?: string) =>
    Response.json({ error, code }, { status }),
}));
const isAiConfigured = vi.fn();
vi.mock("@/lib/ai/client", () => ({ isAiConfigured }));
const draftEmailReply = vi.fn();
vi.mock("@/lib/ai/email-draft", () => ({ draftEmailReply }));

const { POST } = await import("@/app/api/ai/email-draft/route");

const db = {};
const emailId = "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a";
const weddingId = "1b1b1b1b-1b1b-4b1b-8b1b-1b1b1b1b1b1b";
const received = {
  id: emailId,
  wedding_id: weddingId,
  direction: "received",
  from_address: "vendor@example.test",
  body_text: "Can you confirm the delivery time?",
};
const sent = {
  id: "2c2c2c2c-2c2c-4c2c-8c2c-2c2c2c2c2c2c",
  wedding_id: weddingId,
  direction: "sent",
  to_address: "vendor@example.test",
  body_text: "We will check and get back to you.",
};

function request(id = emailId) {
  return new Request("http://localhost/api/ai/email-draft", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ emailId: id }),
  });
}

beforeEach(() => {
  createClient.mockReset().mockResolvedValue(db);
  getCurrentUser.mockReset().mockResolvedValue({ id: "user-1" });
  getEmail.mockReset().mockResolvedValue(received);
  getEmailThread.mockReset().mockResolvedValue([received, sent]);
  checkAiAccess.mockReset().mockResolvedValue(null);
  isAiConfigured.mockReset().mockReturnValue(true);
  draftEmailReply.mockReset().mockResolvedValue("Thanks, we can confirm soon.");
});

describe("POST /api/ai/email-draft", () => {
  it("requires sign-in before reading the email or calling Piper", async () => {
    getCurrentUser.mockResolvedValueOnce(null);
    const response = await POST(request());
    expect(response.status).toBe(401);
    expect(getEmail).not.toHaveBeenCalled();
    expect(draftEmailReply).not.toHaveBeenCalled();
  });

  it("requires editor access before loading the thread for Piper", async () => {
    checkAiAccess.mockResolvedValueOnce(
      Response.json(
        { error: "Only the couple or a planner can use this" },
        {
          status: 403,
        },
      ),
    );
    const response = await POST(request());
    expect(response.status).toBe(403);
    expect(getEmailThread).not.toHaveBeenCalled();
    expect(draftEmailReply).not.toHaveBeenCalled();
  });

  it("passes only received messages from the wedding-scoped thread to Piper", async () => {
    const response = await POST(request(sent.id));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      reply: "Thanks, we can confirm soon.",
    });
    expect(checkAiAccess).toHaveBeenCalledWith(db, weddingId, {
      editorsOnly: true,
    });
    expect(getEmailThread).toHaveBeenCalledWith(db, weddingId, received);
    expect(draftEmailReply).toHaveBeenCalledWith([received]);
  });

  it("does not call Piper when the thread has no received messages", async () => {
    getEmail.mockResolvedValueOnce(sent);
    getEmailThread.mockResolvedValueOnce([sent]);
    const response = await POST(request(sent.id));
    expect(response.status).toBe(400);
    expect(draftEmailReply).not.toHaveBeenCalled();
  });

  it("returns a recoverable error when Piper has no usable reply", async () => {
    draftEmailReply.mockResolvedValueOnce(null);
    const response = await POST(request());
    expect(response.status).toBe(502);
    expect(draftEmailReply).toHaveBeenCalledOnce();
  });

  it("reports unavailable when Piper is not configured and skips generation", async () => {
    isAiConfigured.mockReturnValueOnce(false);
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(draftEmailReply).not.toHaveBeenCalled();
  });

  it("maps a malformed Piper answer to a recoverable error, not a reply (AC34)", async () => {
    draftEmailReply.mockImplementationOnce(() => {
      const error = new Error("Piper gave an incomplete answer") as Error & {
        code: string;
      };
      error.code = "bad_output";
      throw error;
    });
    const response = await POST(request());
    expect(response.ok).toBe(false);
    const data = await response.json();
    expect(data).not.toHaveProperty("reply");
    expect(data.code).toBe("bad_output");
  });

  it("maps a model outage to a recoverable unavailable response", async () => {
    draftEmailReply.mockImplementationOnce(() => {
      const error = new Error("Piper is unavailable") as Error & {
        code: string;
      };
      error.code = "unavailable";
      throw error;
    });
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(draftEmailReply).toHaveBeenCalledOnce();
  });
});
