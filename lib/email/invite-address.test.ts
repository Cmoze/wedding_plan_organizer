import { describe, expect, it } from "vitest";
import { checkInviteAddress } from "@/lib/email/invite-address";

const domains = ["mail.togetherwed.com", "jorauthook.resend.app"];

describe("checkInviteAddress", () => {
  it("lowercases and trims a good address", () => {
    expect(checkInviteAddress("  Aunt.Linda@Example.com ", domains)).toEqual({
      address: "aunt.linda@example.com",
    });
  });

  it("refuses an empty address", () => {
    expect(checkInviteAddress(" ", domains)).toEqual({ error: "empty" });
    expect(checkInviteAddress(null, domains)).toEqual({ error: "empty" });
  });

  it.each([
    "linda",
    "linda@",
    "@example.com",
    "linda@example",
    "a b@example.com",
  ])("refuses %s as not an email", (raw) => {
    expect(checkInviteAddress(raw, domains)).toEqual({ error: "invalid" });
  });

  it("refuses a wedding inbox address on either domain", () => {
    expect(
      checkInviteAddress("maya-jordan@mail.togetherwed.com", domains),
    ).toEqual({ error: "inbox" });
    expect(
      checkInviteAddress("Maya-Jordan+venue@JORAUTHOOK.resend.app", domains),
    ).toEqual({ error: "inbox" });
  });

  it("allows the main domain and look-alikes", () => {
    expect(checkInviteAddress("hello@togetherwed.com", domains)).toEqual({
      address: "hello@togetherwed.com",
    });
    expect(
      checkInviteAddress("x@mail.togetherwed.com.example", domains),
    ).toEqual({ address: "x@mail.togetherwed.com.example" });
  });
});
