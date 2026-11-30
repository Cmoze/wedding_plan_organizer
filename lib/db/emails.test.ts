import { describe, expect, it } from "vitest";
import { findEmailCopy } from "@/lib/db/emails";
import type { Db } from "@/lib/db/shared";

/** A stand-in for the Supabase query builder that returns `rows` from any select. */
function fakeDb(rows: Record<string, unknown>[]): Db {
  const query = {
    select: () => query,
    eq: () => query,
    gte: () => query,
    lte: () => query,
    then: (resolve: (r: { data: unknown; error: null }) => unknown) =>
      resolve({ data: rows, error: null }),
  };
  return { from: () => query } as unknown as Db;
}

const stored = {
  id: "email-1",
  from_address: "hello@bloomflorals.example",
  subject: "Contract",
  body_text: "See attached.",
  body_html: null,
  received_at: "2026-11-30T16:00:00Z",
  attachments: ["wedding-1/0b9e2a52-6f0d-4b8e-9d55-2a1f0c3e4d5f-contract.pdf"],
};

const incoming = {
  from_address: "hello@bloomflorals.example",
  subject: "Contract",
  body_text: "See attached.",
  body_html: null,
  received_at: "2026-11-30T16:00:05Z",
  attachment_names: ["contract.pdf"],
};

describe("findEmailCopy", () => {
  it("finds a stored copy with the same attachments", async () => {
    expect(
      await findEmailCopy(fakeDb([stored]), "wedding-1", incoming),
    ).toEqual({ id: "email-1" });
  });

  it("keeps an email whose attachment differs from the stored one", async () => {
    expect(
      await findEmailCopy(fakeDb([stored]), "wedding-1", {
        ...incoming,
        attachment_names: ["contract-signed.pdf"],
      }),
    ).toBeNull();
  });
});
