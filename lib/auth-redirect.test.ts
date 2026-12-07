import { describe, expect, it } from "vitest";
import { afterLoginPath, loginPathFor } from "@/lib/auth-redirect";

describe("loginPathFor", () => {
  it("remembers a workspace section", () => {
    expect(loginPathFor("/", "?section=tasks")).toBe(
      "/login?next=%2F%3Fsection%3Dtasks",
    );
  });

  it("remembers other signed-in pages", () => {
    expect(loginPathFor("/settings")).toBe("/login?next=%2Fsettings");
  });

  it("sends plain / to login with nothing to remember", () => {
    expect(loginPathFor("/", "")).toBe("/login");
  });
});

describe("afterLoginPath", () => {
  it("keeps same-site paths with their query", () => {
    expect(afterLoginPath("/?section=tasks")).toBe("/?section=tasks");
    expect(afterLoginPath("/?section=team")).toBe("/?section=team");
    expect(afterLoginPath(decodeURIComponent("%2F%3Fsection%3Dtasks"))).toBe(
      "/?section=tasks",
    );
  });

  it("falls back to Home when missing", () => {
    expect(afterLoginPath(null)).toBe("/");
    expect(afterLoginPath(undefined)).toBe("/");
    expect(afterLoginPath("")).toBe("/");
  });

  it("blocks other sites", () => {
    for (const bad of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "/\t/evil.example",
      "/\n/evil.example",
      "javascript:alert(1)",
      "evil.example",
    ]) {
      expect(afterLoginPath(bad)).toBe("/");
    }
  });

  it("never returns to a sign-in page", () => {
    expect(afterLoginPath("/login")).toBe("/");
    expect(afterLoginPath("/login?next=%2F")).toBe("/");
    expect(afterLoginPath("/signup")).toBe("/");
    expect(afterLoginPath("/forgot-password")).toBe("/");
  });
});
