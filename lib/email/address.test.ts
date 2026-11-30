import { describe, expect, it } from "vitest";
import { findInboxAddress, parseAddress } from "@/lib/email/address";

describe("parseAddress", () => {
  it("splits a display name and address", () => {
    expect(parseAddress('"Rose Florals" <Hello@RoseFlorals.com>')).toEqual({
      name: "Rose Florals",
      address: "hello@roseflorals.com",
    });
  });

  it("handles a bare address", () => {
    expect(parseAddress("venue@example.com")).toEqual({
      name: null,
      address: "venue@example.com",
    });
  });
});

describe("findInboxAddress", () => {
  const domain = "jorauthook.resend.app";

  it("finds the wedding slug among recipients", () => {
    expect(
      findInboxAddress(
        [
          "mom@example.com",
          "Smith & Jones <Smith-Jones@jorauthook.resend.app>",
        ],
        domain,
      ),
    ).toEqual({
      slug: "smith-jones",
      address: "smith-jones@jorauthook.resend.app",
    });
  });

  it("drops a +tag", () => {
    expect(
      findInboxAddress(["smith-jones+venue@jorauthook.resend.app"], domain)
        ?.slug,
    ).toBe("smith-jones");
  });

  it("returns null when no recipient is on the inbound domain", () => {
    expect(findInboxAddress(["smith-jones@other.app"], domain)).toBeNull();
  });

  describe("with the new and the old domain", () => {
    const domains = ["mail.togetherwed.com", "jorauthook.resend.app"];

    it("matches the new domain", () => {
      expect(
        findInboxAddress(["Maya-Jordan@Mail.TogetherWed.com"], domains),
      ).toEqual({
        slug: "maya-jordan",
        address: "maya-jordan@mail.togetherwed.com",
      });
    });

    it("still matches the old domain", () => {
      expect(
        findInboxAddress(["maya-jordan@jorauthook.resend.app"], domains),
      ).toEqual({
        slug: "maya-jordan",
        address: "maya-jordan@jorauthook.resend.app",
      });
    });

    it("drops a +tag on either domain", () => {
      expect(
        findInboxAddress(["maya-jordan+venue@mail.togetherwed.com"], domains)
          ?.slug,
      ).toBe("maya-jordan");
      expect(
        findInboxAddress(["maya-jordan+venue@jorauthook.resend.app"], domains)
          ?.slug,
      ).toBe("maya-jordan");
    });

    it("gives one match when the wedding is on both domains", () => {
      expect(
        findInboxAddress(
          [
            "maya-jordan@mail.togetherwed.com",
            "maya-jordan@jorauthook.resend.app",
          ],
          domains,
        ),
      ).toEqual({
        slug: "maya-jordan",
        address: "maya-jordan@mail.togetherwed.com",
      });
    });

    it("ignores other domains, including look-alikes", () => {
      expect(
        findInboxAddress(
          [
            "maya-jordan@togetherwed.com",
            "maya-jordan@evil-mail.togetherwed.com",
            "maya-jordan@mail.togetherwed.com.evil.example",
            "maya-jordan@resend.app",
          ],
          domains,
        ),
      ).toBeNull();
    });

    it("ignores an empty domain list", () => {
      expect(findInboxAddress(["maya-jordan@example.com"], [])).toBeNull();
      expect(findInboxAddress(["@"], [""])).toBeNull();
    });
  });
});
