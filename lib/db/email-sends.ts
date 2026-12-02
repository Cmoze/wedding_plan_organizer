import { unwrap, type Db, type Tables } from "@/lib/db/shared";

/** One email Together sent (spec 004, steps 2 and 3). */
export type EmailSend = Tables<"email_sends">;
export type EmailSendStatus = "sent" | "bounced" | "complained";

/** How many emails the wedding sent since `since` (the daily cap counts the last 24 hours). */
export async function countSendsSince(
  db: Db,
  weddingId: string,
  since: Date,
): Promise<number> {
  const { count, error } = await db
    .from("email_sends")
    .select("id", { count: "exact", head: true })
    .eq("wedding_id", weddingId)
    .gte("created_at", since.toISOString());
  unwrap({ data: null, error });
  return count ?? 0;
}

/**
 * How many emails this person sent since `since`, in every wedding (AC28). Reads only their
 * own rows (RLS: senders can read their own sends).
 */
export async function countSendsBySenderSince(
  db: Db,
  userId: string,
  since: Date,
): Promise<number> {
  const { count, error } = await db
    .from("email_sends")
    .select("id", { count: "exact", head: true })
    .eq("sent_by", userId)
    .gte("created_at", since.toISOString());
  unwrap({ data: null, error });
  return count ?? 0;
}

/** A spam report on anything this person sent pauses their sending in every wedding (AC29). */
export async function isSenderPaused(db: Db, userId: string): Promise<boolean> {
  const rows = unwrap(
    await db
      .from("email_sends")
      .select("id")
      .eq("sent_by", userId)
      .eq("status", "complained")
      .limit(1),
  );
  return rows.length > 0;
}

/** A spam report on any of the wedding's emails pauses its sending until the builder clears it. */
export async function isSendingPaused(
  db: Db,
  weddingId: string,
): Promise<boolean> {
  const rows = unwrap(
    await db
      .from("email_sends")
      .select("id")
      .eq("wedding_id", weddingId)
      .eq("status", "complained")
      .limit(1),
  );
  return rows.length > 0;
}

/** True when an email from this wedding to `address` bounced (any case). */
export async function isAddressBounced(
  db: Db,
  weddingId: string,
  address: string,
): Promise<boolean> {
  const rows = unwrap(
    await db
      .from("email_sends")
      .select("id")
      .eq("wedding_id", weddingId)
      // to_address is always stored lowercased.
      .eq("to_address", address.trim().toLowerCase())
      .eq("status", "bounced")
      .limit(1),
  );
  return rows.length > 0;
}

/** Couple or planner, after the email went out; `sent_by` must be the signed-in user. */
export async function recordSend(
  db: Db,
  send: {
    wedding_id: string;
    invite_id: string | null;
    email_id?: string | null;
    to_address: string;
    sent_by: string;
    provider_id: string;
  },
): Promise<void> {
  unwrap(
    await db
      .from("email_sends")
      .insert({ ...send, to_address: send.to_address.trim().toLowerCase() }),
  );
}

/** Each invite's newest send (for "Sent ..." and the bounced message on Team). */
export async function getLatestInviteSends(
  db: Db,
  weddingId: string,
): Promise<Map<string, Pick<EmailSend, "created_at" | "status">>> {
  const rows = unwrap(
    await db
      .from("email_sends")
      .select("invite_id, created_at, status")
      .eq("wedding_id", weddingId)
      .not("invite_id", "is", null)
      .order("created_at", { ascending: false }),
  );
  const latest = new Map<string, Pick<EmailSend, "created_at" | "status">>();
  for (const row of rows) {
    if (row.invite_id && !latest.has(row.invite_id))
      latest.set(row.invite_id, {
        created_at: row.created_at,
        status: row.status,
      });
  }
  return latest;
}

/** Sent emails in this wedding whose address bounced, for the message on each (N7). */
export async function getBouncedEmailIds(
  db: Db,
  weddingId: string,
): Promise<Set<string>> {
  const rows = unwrap(
    await db
      .from("email_sends")
      .select("email_id")
      .eq("wedding_id", weddingId)
      .eq("status", "bounced")
      .not("email_id", "is", null),
  );
  return new Set(
    rows.map((r) => r.email_id).filter((id): id is string => !!id),
  );
}

/**
 * For the Resend webhook only, with the admin client: records a bounce or spam report on the
 * send with Resend's id. A bounce never overwrites a spam report. Returns whether a row changed.
 */
export async function setSendStatus(
  adminDb: Db,
  providerId: string,
  status: "bounced" | "complained",
): Promise<boolean> {
  let query = adminDb
    .from("email_sends")
    .update({ status })
    .eq("provider_id", providerId);
  if (status === "bounced") query = query.neq("status", "complained");
  const rows = unwrap(await query.select("id"));
  return rows.length > 0;
}
