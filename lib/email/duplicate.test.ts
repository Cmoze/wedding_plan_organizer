import { describe, expect, it } from "vitest";
import {
  attachmentNameFromPath,
  isCopyOf,
  normalizeMessageId,
  storedAttachmentName,
  type EmailContent,
} from "@/lib/email/duplicate";

const original: EmailContent = {
  from_address: "hello@bloomflorals.example",
  subject: "Your quote",
  body_text: "Hi Maya, the quote is attached.",
  body_html: "<p>Hi Maya, the quote is attached.</p>",
  received_at: "2026-11-30T16:00:00Z",
  attachment_names: ["quote.pdf"],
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

  it("ignores the order of attachments", () => {
    expect(
      isCopyOf(
        { ...original, attachment_names: ["a.pdf", "b.pdf"] },
        { ...original, attachment_names: ["b.pdf", "a.pdf"] },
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

  it("keeps a resend with a different attachment", () => {
    expect(
      isCopyOf(original, {
        ...original,
        attachment_names: ["quote-corrected.pdf"],
      }),
    ).toBe(false);
    expect(isCopyOf(original, { ...original, attachment_names: [] })).toBe(
      false,
    );
  });

  it("keeps a second email with the same empty subject and body but a different attachment", () => {
    const photo: EmailContent = {
      ...original,
      subject: "",
      body_text: null,
      body_html: "",
      attachment_names: ["image0.jpeg"],
    };
    expect(
      isCopyOf(photo, { ...photo, attachment_names: ["image1.jpeg"] }),
    ).toBe(false);
  });

  it("never treats an email with no subject and no text as a copy, even with the same file name", () => {
    const photo: EmailContent = {
      ...original,
      subject: " ",
      body_text: "",
      body_html: null,
      attachment_names: ["image0.jpeg"],
    };
    expect(isCopyOf(photo, { ...photo })).toBe(false);
  });

  it("keeps a different sender or subject", () => {
    expect(
      isCopyOf(original, { ...original, from_address: "venue@example.com" }),
    ).toBe(false);
    expect(isCopyOf(original, { ...original, subject: "Re: Your quote" })).toBe(
      false,
    );
  });

  it("matches up to two minutes apart and keeps anything later", () => {
    expect(
      isCopyOf(original, { ...original, received_at: "2026-11-30T16:02:00Z" }),
    ).toBe(true);
    expect(
      isCopyOf(original, { ...original, received_at: "2026-11-30T16:02:01Z" }),
    ).toBe(false);
  });
});

describe("attachment names", () => {
  it("cleans a name the way it is stored", () => {
    expect(storedAttachmentName("Quote (final) v2.pdf")).toBe(
      "Quote_final_v2.pdf",
    );
    expect(storedAttachmentName("///")).toBe("_");
    expect(storedAttachmentName("")).toBe("attachment");
  });

  it("reads the name back out of a stored path", () => {
    expect(
      attachmentNameFromPath(
        "4f0c2c1e-1111-4222-8333-944455556666/0b9e2a52-6f0d-4b8e-9d55-2a1f0c3e4d5f-Quote_final.pdf",
      ),
    ).toBe("Quote_final.pdf");
  });
});

describe("normalizeMessageId", () => {
  it("keeps one pair of angle brackets", () => {
    expect(normalizeMessageId(" <abc@example.com> ")).toBe("<abc@example.com>");
    expect(normalizeMessageId("abc@example.com")).toBe("<abc@example.com>");
  });

  it("is null when missing", () => {
    expect(normalizeMessageId(undefined)).toBeNull();
    expect(normalizeMessageId(" <> ")).toBeNull();
  });
});
