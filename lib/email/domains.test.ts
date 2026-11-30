import { describe, expect, it } from "vitest";
import { getInboxDomains, weddingInboxAddress } from "@/lib/email/domains";

describe("getInboxDomains", () => {
  it("lists the shown domain first, then the old ones", () => {
    expect(
      getInboxDomains({
        INBOUND_EMAIL_DOMAIN: " Mail.TogetherWed.com ",
        INBOUND_EMAIL_OLD_DOMAINS: "jorauthook.resend.app, @Other.resend.app,,",
      }),
    ).toEqual({
      primary: "mail.togetherwed.com",
      all: [
        "mail.togetherwed.com",
        "jorauthook.resend.app",
        "other.resend.app",
      ],
    });
  });

  it("drops an old domain that repeats the shown one", () => {
    expect(
      getInboxDomains({
        INBOUND_EMAIL_DOMAIN: "mail.togetherwed.com",
        INBOUND_EMAIL_OLD_DOMAINS: "MAIL.togetherwed.com",
      }).all,
    ).toEqual(["mail.togetherwed.com"]);
  });

  it("works with only the shown domain (today's setup)", () => {
    expect(
      getInboxDomains({ INBOUND_EMAIL_DOMAIN: "jorauthook.resend.app" }),
    ).toEqual({
      primary: "jorauthook.resend.app",
      all: ["jorauthook.resend.app"],
    });
  });

  it("has no shown domain when INBOUND_EMAIL_DOMAIN is empty", () => {
    expect(
      getInboxDomains({
        INBOUND_EMAIL_DOMAIN: " ",
        INBOUND_EMAIL_OLD_DOMAINS: "jorauthook.resend.app",
      }),
    ).toEqual({ primary: null, all: ["jorauthook.resend.app"] });
  });
});

describe("weddingInboxAddress", () => {
  const env = {
    INBOUND_EMAIL_DOMAIN: "mail.togetherwed.com",
    INBOUND_EMAIL_OLD_DOMAINS: "jorauthook.resend.app",
  };

  it("shows only the new address", () => {
    expect(weddingInboxAddress("maya-jordan", env)).toBe(
      "maya-jordan@mail.togetherwed.com",
    );
  });

  it("is null when the inbox isn't set up", () => {
    expect(
      weddingInboxAddress("maya-jordan", {
        INBOUND_EMAIL_OLD_DOMAINS: "jorauthook.resend.app",
      }),
    ).toBeNull();
  });
});
