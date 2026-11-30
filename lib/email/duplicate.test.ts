import { describe, expect, it } from "vitest";
import { isCopyOf, type EmailContent } from "@/lib/email/duplicate";

const original: EmailContent = {
  from_address: "hello@bloomflorals.example",
  subject: "Your quote",
  body_text: "Hi Maya, the quote is attached.",
  body_html: "<p>Hi Maya, the quote is attached.</p>",
  received_at: "2026-11-30T16:00:00Z",
};

describe("isCopyOf", () => {
  it("matches the same message delivered again a few seconds later", () => {
    expect(
      isCopyOf(original, {
        ...original,
        from_address: "Hello@BloomFlorals.example",
        received_at: "2026-11-30T16:00:04Z",
      }),
    ).toBe(true);
  });

  it("treats a missing body and an empty one as the same", () => {
    expect(
      isCopyOf(
        { ...original, body_html: null },
        { ...original, body_html: "  " },
      ),
    ).toBe(true);
  });

  it("keeps a second email with a different body", () => {
    expect(
      isCopyOf(original, {
        ...original,
        body_text: "Sorry, forgot the attachment.",
      }),
    ).toBe(false);
  });

  it("keeps a different sender or subject", () => {
    expect(
      isCopyOf(original, { ...original, from_address: "venue@example.com" }),
    ).toBe(false);
    expect(isCopyOf(original, { ...original, subject: "Re: Your quote" })).toBe(
      false,
    );
  });

  it("keeps the same email sent again much later", () => {
    expect(
      isCopyOf(original, { ...original, received_at: "2026-11-30T16:30:00Z" }),
    ).toBe(false);
  });
});
