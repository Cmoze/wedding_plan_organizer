import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("server-only", () => ({}));
const parse = vi.fn();
vi.mock("@anthropic-ai/sdk", () => {
  class Anthropic {
    static RateLimitError = class extends Error {};
    static BadRequestError = class extends Error {};
    beta = { messages: { parse } };
  }
  return { default: Anthropic };
});
vi.mock("@anthropic-ai/sdk/helpers/beta/zod", () => ({
  betaZodOutputFormat: () => ({ type: "json_schema" }),
}));

process.env.ANTHROPIC_API_KEY = "test-key";
const { AiError, generateStructured } = await import("@/lib/ai/client");

const schema = z.object({ reply: z.string() });
const call = () =>
  generateStructured({ schema, system: "s", prompt: "p", effort: "low" });

beforeEach(() => {
  parse.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

// Spec 004 AC34: a malformed structured answer is a recoverable "bad_output", never a crash
// or a half-filled reply.
describe("generateStructured with malformed output (spec 004, AC34)", () => {
  it("returns the parsed answer when it matches the schema", async () => {
    parse.mockResolvedValue({
      stop_reason: "end_turn",
      parsed_output: { reply: "Hi" },
    });
    await expect(call()).resolves.toEqual({ reply: "Hi" });
  });

  it("rejects an answer that didn't parse against the schema as bad_output", async () => {
    parse.mockResolvedValue({ stop_reason: "end_turn", parsed_output: null });
    const error = await call().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AiError);
    expect((error as { code?: string }).code).toBe("bad_output");
  });

  it("rejects a cut-off answer as bad_output", async () => {
    parse.mockResolvedValue({
      stop_reason: "max_tokens",
      parsed_output: { reply: "We can conf" },
    });
    const error = await call().catch((e: unknown) => e);
    expect((error as { code?: string }).code).toBe("bad_output");
  });

  it("rejects a refusal as bad_output", async () => {
    parse.mockResolvedValue({ stop_reason: "refusal", parsed_output: null });
    const error = await call().catch((e: unknown) => e);
    expect((error as { code?: string }).code).toBe("bad_output");
  });

  it("maps a parse failure thrown by the SDK to a recoverable AiError", async () => {
    parse.mockRejectedValue(new SyntaxError("Unexpected token } in JSON"));
    const error = await call().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AiError);
    expect((error as { code?: string }).code).toBe("unavailable");
  });
});
