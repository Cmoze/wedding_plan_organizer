import { describe, expect, it } from "vitest";
import { fromHeader } from "@/lib/email/from-header";

const address = "maya-jordan@mail.togetherwed.com";

describe("fromHeader", () => {
  it("quotes the couple's names", () => {
    expect(fromHeader("Maya & Jordan", address)).toBe(
      '"Maya & Jordan" <maya-jordan@mail.togetherwed.com>',
    );
  });

  it("keeps apostrophes and accents", () => {
    expect(fromHeader("Siobhán O'Brien & José", address)).toBe(
      `"Siobhán O'Brien & José" <${address}>`,
    );
  });

  it("escapes quotes and backslashes", () => {
    expect(fromHeader('Sam "Sammy" \\ Lee', address)).toBe(
      `"Sam \\"Sammy\\" \\\\ Lee" <${address}>`,
    );
  });

  it("removes line breaks so no header can be added", () => {
    const header = fromHeader("Maya\r\nBcc: someone@example.com", address);
    expect(header).not.toMatch(/[\r\n]/);
    expect(header).toBe(`"Maya Bcc: someone@example.com" <${address}>`);
  });

  it("falls back to the bare address with no name", () => {
    expect(fromHeader("  ", address)).toBe(address);
  });
});
