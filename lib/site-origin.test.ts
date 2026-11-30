import { describe, expect, it } from "vitest";
import { siteOrigin } from "@/lib/site-origin";

const h = (values: Record<string, string>) => new Headers(values);

describe("siteOrigin", () => {
  it("uses the forwarded host and protocol on Vercel", () => {
    expect(
      siteOrigin(
        h({
          host: "internal",
          "x-forwarded-host": "togetherwedding.vercel.app",
          "x-forwarded-proto": "https",
        }),
      ),
    ).toBe("https://togetherwedding.vercel.app");
  });

  it("uses http for a local server", () => {
    expect(siteOrigin(h({ host: "localhost:3001" }))).toBe(
      "http://localhost:3001",
    );
  });

  it("defaults to https elsewhere", () => {
    expect(siteOrigin(h({ host: "preview-abc.vercel.app" }))).toBe(
      "https://preview-abc.vercel.app",
    );
  });

  it("throws without a host", () => {
    expect(() => siteOrigin(h({}))).toThrow();
  });
});
