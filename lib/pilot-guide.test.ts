import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { hasPilotGuideAccess } from "@/lib/pilot-guide";

describe("hasPilotGuideAccess", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe("AC1: email allowlist", () => {
    const env = {
      PILOT_GUIDE_EMAILS: " Maya@Example.com , jordan@example.com ,, ",
    };

    it("matches case-insensitively and trims whitespace across any wedding", () => {
      expect(
        hasPilotGuideAccess(
          {
            email: "  MAYA@example.com  ",
            wedding: { id: "any-id", email_slug: "unrelated-wedding" },
          },
          env,
        ),
      ).toBe(true);
      expect(hasPilotGuideAccess({ email: "jordan@example.com" }, env)).toBe(
        true,
      );
    });

    it("does not match partial emails or empty/null emails", () => {
      expect(hasPilotGuideAccess({ email: "notmaya@example.com" }, env)).toBe(
        false,
      );
      expect(hasPilotGuideAccess({ email: "maya@example.com.evil" }, env)).toBe(
        false,
      );
      expect(hasPilotGuideAccess({ email: null }, env)).toBe(false);
      expect(hasPilotGuideAccess({ email: "   " }, env)).toBe(false);
    });
  });

  describe("AC2: wedding allowlist (email_slug and UUID)", () => {
    const weddingUuid = "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d";
    const env = {
      PILOT_GUIDE_WEDDINGS: ` Maya-Jordan , ${weddingUuid.toUpperCase()} ,`,
    };

    it("matches by wedding email_slug regardless of member email", () => {
      expect(
        hasPilotGuideAccess(
          {
            email: "helper@example.com",
            wedding: { id: "other-uuid", email_slug: " MAYA-jordan " },
          },
          env,
        ),
      ).toBe(true);
    });

    it("matches by wedding UUID case-insensitively", () => {
      expect(
        hasPilotGuideAccess(
          {
            email: "planner@example.com",
            wedding: { id: weddingUuid, email_slug: "different-slug" },
          },
          env,
        ),
      ).toBe(true);
    });

    it("does not match partial slugs or missing weddings", () => {
      expect(
        hasPilotGuideAccess(
          {
            email: "helper@example.com",
            wedding: { id: "other-uuid", email_slug: "maya-jordan-2" },
          },
          env,
        ),
      ).toBe(false);
      expect(
        hasPilotGuideAccess(
          { email: "helper@example.com", wedding: null },
          env,
        ),
      ).toBe(false);
    });
  });

  describe("AC3: non-designated and empty/unset gating", () => {
    it("returns false when both env vars are unset", () => {
      expect(
        hasPilotGuideAccess(
          {
            email: "maya@example.com",
            wedding: { id: "w1", email_slug: "maya-jordan" },
          },
          {},
        ),
      ).toBe(false);
    });

    it("returns false when both env vars are empty or whitespace/commas only", () => {
      const emptyEnv = {
        PILOT_GUIDE_EMAILS: "  ,  ,, ",
        PILOT_GUIDE_WEDDINGS: "   ",
      };
      expect(
        hasPilotGuideAccess(
          {
            email: "",
            wedding: { id: "", email_slug: "   " },
          },
          emptyEnv,
        ),
      ).toBe(false);
      expect(
        hasPilotGuideAccess(
          {
            email: "maya@example.com",
            wedding: { id: "w1", email_slug: "maya-jordan" },
          },
          emptyEnv,
        ),
      ).toBe(false);
    });

    it("reads process.env by default", () => {
      vi.stubEnv("PILOT_GUIDE_EMAILS", "pilot@example.com");
      vi.stubEnv("PILOT_GUIDE_WEDDINGS", "");
      expect(hasPilotGuideAccess({ email: "pilot@example.com" })).toBe(true);
      expect(hasPilotGuideAccess({ email: "other@example.com" })).toBe(false);
    });
  });

  describe("AC4 & AC16: server-only guard and .env.example documentation", () => {
    it("marks lib/pilot-guide.ts as server-only and avoids NEXT_PUBLIC_ vars", () => {
      const source = readFileSync(
        resolve(process.cwd(), "lib/pilot-guide.ts"),
        "utf8",
      );
      expect(source.startsWith('import "server-only";')).toBe(true);
      expect(source).not.toContain("NEXT_PUBLIC_");
    });

    it("documents PILOT_GUIDE_EMAILS and PILOT_GUIDE_WEDDINGS in .env.example", () => {
      const envExample = readFileSync(
        resolve(process.cwd(), ".env.example"),
        "utf8",
      );
      expect(envExample).toMatch(/^PILOT_GUIDE_EMAILS=/m);
      expect(envExample).toMatch(/^PILOT_GUIDE_WEDDINGS=/m);
      expect(envExample).not.toContain("NEXT_PUBLIC_PILOT_GUIDE_");
    });
  });
});
