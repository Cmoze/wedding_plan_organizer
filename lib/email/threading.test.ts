import { describe, expect, it } from "vitest";
import {
  candidateParentIds,
  parseMessageIdList,
  replyHeaders,
  replyRecipient,
  replySubject,
} from "@/lib/email/threading";

describe("replySubject", () => {
  it("prepends Re: unless already present", () => {
    expect(replySubject("Your quote")).toBe("Re: Your quote");
    expect(replySubject("Re: Your quote")).toBe("Re: Your quote");
    expect(replySubject("re:  Your quote ")).toBe("re: Your quote");
    expect(replySubject("  ")).toBe("");
  });
});

describe("replyRecipient", () => {
  it("picks the latest received sender, or latest sent recipient when no replies arrived yet", () => {
    expect(
      replyRecipient(
        [
          {
            direction: "received",
            from_address: "vendor@example.com",
            to_address: "maya-jordan@mail.togetherwed.com",
          },
          {
            direction: "sent",
            from_address: "maya-jordan@mail.togetherwed.com",
            to_address: "vendor@example.com",
          },
        ],
        {
          direction: "sent",
          from_address: "maya-jordan@mail.togetherwed.com",
          to_address: "vendor@example.com",
        },
      ),
    ).toBe("vendor@example.com");

    expect(
      replyRecipient(
        [
          {
            direction: "sent",
            from_address: "maya-jordan@mail.togetherwed.com",
            to_address: "florist@example.com",
          },
        ],
        {
          direction: "sent",
          from_address: "maya-jordan@mail.togetherwed.com",
          to_address: "florist@example.com",
        },
      ),
    ).toBe("florist@example.com");
  });
});

describe("parseMessageIdList & candidateParentIds", () => {
  it("extracts and normalizes IDs and orders In-Reply-To before newest References", () => {
    expect(
      parseMessageIdList("  <one@a.com>  <two@b.com> <one@a.com> "),
    ).toEqual(["<one@a.com>", "<two@b.com>"]);

    expect(
      candidateParentIds({
        "In-Reply-To": "<reply@b.com>",
        References: "<root@a.com> <mid@a.com> <reply@b.com>",
      }),
    ).toEqual(["<reply@b.com>", "<mid@a.com>", "<root@a.com>"]);
  });
});

describe("replyHeaders", () => {
  it("returns undefined when no message_ids exist and builds In-Reply-To + References otherwise", () => {
    expect(replyHeaders([{ message_id: null }])).toBeUndefined();
    expect(
      replyHeaders([
        { message_id: "<one@a.com>" },
        { message_id: null },
        { message_id: "two@b.com" },
      ]),
    ).toEqual({
      "In-Reply-To": "<two@b.com>",
      References: "<one@a.com> <two@b.com>",
    });
  });
});
