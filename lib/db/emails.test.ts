import { describe, expect, it } from "vitest";
import { findEmailCopy, saveInboundEmail } from "@/lib/db/emails";
import type { Db } from "@/lib/db/shared";

type Result = {
  data: unknown;
  error: { message: string; code?: string } | null;
};

/**
 * A stand-in for the Supabase query builder. `respond` gets the filters the query used and
 * returns its result, so a test can play the database.
 */
function fakeDb(respond: (filters: Record<string, unknown>) => Result) {
  const filters: Record<string, unknown> = {};
  const query = {
    select: () => query,
    upsert: () => query,
    eq: (column: string, value: unknown) => {
      filters[column] = value;
      return query;
    },
    gte: () => query,
    lte: () => query,
    maybeSingle: () => query,
    then: (resolve: (r: Result) => unknown) => resolve(respond(filters)),
  };
  return { db: { from: () => query } as unknown as Db, filters };
}

const stored = {
  id: "email-1",
  from_address: "hello@bloomflorals.example",
  subject: "Contract",
  body_text: "See attached.",
  body_html: null,
  received_at: "2026-11-30T16:00:00Z",
  attachments: ["wedding-1/0b9e2a52-6f0d-4b8e-9d55-2a1f0c3e4d5f-contract.pdf"],
  message_id: "<abc@bloomflorals.example>",
};

const incoming = {
  from_address: "hello@bloomflorals.example",
  subject: "Contract",
  body_text: "See attached.",
  body_html: null,
  received_at: "2026-11-30T16:00:05Z",
  attachment_names: ["contract.pdf"],
};

describe("findEmailCopy with a Message-ID", () => {
  it("finds the copy by Message-ID within the wedding", async () => {
    const { db, filters } = fakeDb((f) => ({
      data: f.message_id === stored.message_id ? { id: stored.id } : null,
      error: null,
    }));
    expect(
      await findEmailCopy(db, "wedding-1", {
        ...incoming,
        message_id: "<abc@bloomflorals.example>",
      }),
    ).toEqual({ id: "email-1" });
    expect(filters).toEqual({
      wedding_id: "wedding-1",
      message_id: "<abc@bloomflorals.example>",
    });
  });

  it("keeps the same text sent again as a new email (different Message-ID)", async () => {
    const { db, filters } = fakeDb((f) => ({
      data: f.message_id === stored.message_id ? { id: stored.id } : null,
      error: null,
    }));
    expect(
      await findEmailCopy(db, "wedding-1", {
        ...incoming,
        message_id: "<def@bloomflorals.example>",
      }),
    ).toBeNull();
    // Content isn't compared when there is a Message-ID.
    expect(filters).not.toHaveProperty("from_address");
  });
});

describe("findEmailCopy without a Message-ID (content fallback)", () => {
  const rows = () => fakeDb(() => ({ data: [stored], error: null }));

  it("finds a stored copy with the same content and attachments", async () => {
    const { db, filters } = rows();
    expect(
      await findEmailCopy(db, "wedding-1", { ...incoming, message_id: null }),
    ).toEqual({ id: "email-1" });
    expect(filters).toMatchObject({
      wedding_id: "wedding-1",
      from_address: "hello@bloomflorals.example",
      subject: "Contract",
    });
  });

  it("keeps an email whose attachment differs from the stored one", async () => {
    expect(
      await findEmailCopy(rows().db, "wedding-1", {
        ...incoming,
        message_id: null,
        attachment_names: ["contract-signed.pdf"],
      }),
    ).toBeNull();
  });
});

describe("saveInboundEmail", () => {
  const email = {
    wedding_id: "wedding-1",
    provider_message_id: "em_2",
    message_id: "<abc@bloomflorals.example>",
    from_address: "hello@bloomflorals.example",
    to_address: "maya-jordan@mail.togetherwed.com",
  };

  it("treats a clash on the wedding's Message-ID as a duplicate", async () => {
    const { db } = fakeDb(() => ({
      data: null,
      error: { message: "duplicate key", code: "23505" },
    }));
    expect(await saveInboundEmail(db, email)).toBeNull();
  });

  it("still throws other errors", async () => {
    const { db } = fakeDb(() => ({
      data: null,
      error: { message: "boom", code: "XX000" },
    }));
    await expect(saveInboundEmail(db, email)).rejects.toThrow("boom");
  });
});
