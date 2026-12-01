import { describe, expect, it } from "vitest";
import { siteOrigin } from "@/lib/site-origin";

const forged = new Headers({
  host: "evil.example",
  "x-forwarded-host": "evil.example",
  "x-forwarded-proto": "https",
});

describe("siteOrigin", () => {
  it("uses the production URL in production, whatever the headers say", () => {
    expect(
      siteOrigin(forged, {
        VERCEL_ENV: "production",
        VERCEL_PROJECT_PRODUCTION_URL: "togetherwedding.vercel.app",
        VERCEL_URL: "togetherwedding-abc123.vercel.app",
      }),
    ).toBe("https://togetherwedding.vercel.app");
  });

  it("throws in production without the production URL, never using localhost", () => {
    expect(() =>
      siteOrigin(new Headers({ host: "localhost:3000" }), {
        VERCEL_ENV: "production",
        VERCEL_URL: "togetherwedding-abc123.vercel.app",
      }),
    ).toThrow("VERCEL_PROJECT_PRODUCTION_URL");
  });

  it("uses the branch URL, then the deployment URL, in preview", () => {
    expect(
      siteOrigin(forged, {
        VERCEL_ENV: "preview",
        VERCEL_BRANCH_URL: "togetherwedding-git-wt-x.vercel.app",
        VERCEL_URL: "togetherwedding-abc123.vercel.app",
      }),
    ).toBe("https://togetherwedding-git-wt-x.vercel.app");
    expect(
      siteOrigin(forged, {
        VERCEL_ENV: "preview",
        VERCEL_URL: "togetherwedding-abc123.vercel.app",
      }),
    ).toBe("https://togetherwedding-abc123.vercel.app");
  });

  it("uses a localhost host for a local server", () => {
    expect(siteOrigin(new Headers({ host: "localhost:3001" }), {})).toBe(
      "http://localhost:3001",
    );
  });

  it("treats VERCEL_ENV=development (a pulled .env) as local", () => {
    expect(
      siteOrigin(new Headers({ host: "localhost:3001" }), {
        VERCEL_ENV: "development",
      }),
    ).toBe("http://localhost:3001");
  });

  it("ignores any other host off Vercel", () => {
    expect(siteOrigin(forged, {})).toBe("http://localhost:3000");
    expect(
      siteOrigin(new Headers({ host: "localhost.evil.example" }), {}),
    ).toBe("http://localhost:3000");
  });
});
