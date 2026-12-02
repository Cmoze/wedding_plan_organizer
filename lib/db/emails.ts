import {
  DbError,
  unwrap,
  type Db,
  type Tables,
  type TablesInsert,
} from "@/lib/db/shared";
import {
  attachmentNameFromPath,
  COPY_WINDOW_MS,
  isCopyOf,
  storedAttachmentName,
  type EmailContent,
} from "@/lib/email/duplicate";

export const EMAIL_ATTACHMENTS_BUCKET = "email-attachments";

export type Email = Tables<"emails">;
export type EmailDirection = "received" | "sent";
export type EmailSummary = Pick<
  Email,
  | "id"
  | "from_address"
  | "from_name"
  | "to_address"
  | "subject"
  | "received_at"
  | "is_read"
  | "direction"
  | "sent_by"
  | "thread_id"
>;

/** One Inbox tab's list, newest first (no bodies). Received is the default (N8). */
export async function getEmails(
  db: Db,
  weddingId: string,
  direction: EmailDirection = "received",
): Promise<EmailSummary[]> {
  return unwrap(
    await db
      .from("emails")
      .select(
        "id, from_address, from_name, to_address, subject, received_at, is_read, direction, sent_by, thread_id",
      )
      .eq("wedding_id", weddingId)
      .eq("direction", direction)
      .order("received_at", { ascending: false }),
  );
}

/**
 * Couple or planner, right after an email went out (spec 004, steps 5 and 6a): saves it in the
 * Inbox as sent and read, as themselves. Returns its id.
 */
export async function saveSentEmail(
  db: Db,
  email: {
    wedding_id: string;
    from_address: string;
    from_name: string;
    to_address: string;
    subject: string;
    body_text: string;
    body_html: string;
    sent_by: string;
    in_reply_to_email_id?: string | null;
    thread_id?: string | null;
    message_id?: string | null;
  },
): Promise<string> {
  const { data, error } = await db
    .from("emails")
    .insert({ ...email, direction: "sent", is_read: true })
    .select("id")
    .single();
  if (error) throw new DbError(error.message, error.code);
  if (!data) throw new DbError("The sent email wasn't saved");
  return data.id;
}

export async function getEmail(db: Db, emailId: string): Promise<Email> {
  return unwrap(await db.from("emails").select("*").eq("id", emailId).single());
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Loads every message in `email`'s conversation in time order (oldest first).
 * Falls back to `[email]` if `thread_id` is not a UUID or nothing else matches.
 */
export async function getEmailThread(
  db: Db,
  weddingId: string,
  email: Email,
): Promise<Email[]> {
  const rootId = email.thread_id ?? email.id;
  if (!UUID.test(rootId)) return [email];
  const rows = unwrap(
    await db
      .from("emails")
      .select("*")
      .eq("wedding_id", weddingId)
      .or(`id.eq.${rootId},thread_id.eq.${rootId}`)
      .order("received_at", { ascending: true })
      .order("created_at", { ascending: true }),
  );
  return rows.length > 0 ? rows : [email];
}

export async function markEmailRead(
  db: Db,
  emailId: string,
  isRead = true,
): Promise<void> {
  unwrap(await db.from("emails").update({ is_read: isRead }).eq("id", emailId));
}

/** Link an email to a task, vendor and/or budget item (pass null to unlink). */
export async function linkEmail(
  db: Db,
  emailId: string,
  links: {
    taskId?: string | null;
    vendorId?: string | null;
    budgetItemId?: string | null;
  },
): Promise<Email> {
  const patch: Partial<Email> = {};
  if (links.taskId !== undefined) patch.linked_task_id = links.taskId;
  if (links.vendorId !== undefined) patch.linked_vendor_id = links.vendorId;
  if (links.budgetItemId !== undefined)
    patch.linked_budget_item_id = links.budgetItemId;
  return unwrap(
    await db.from("emails").update(patch).eq("id", emailId).select().single(),
  );
}

export async function deleteEmail(db: Db, emailId: string): Promise<void> {
  unwrap(await db.from("emails").delete().eq("id", emailId));
}

/**
 * For the inbound email webhook only, with the admin client (createAdminClient).
 * Ignores duplicates of the same provider_message_id, or of the same message_id in the
 * wedding (two deliveries arriving at once); returns null for a duplicate.
 */
export async function saveInboundEmail(
  adminDb: Db,
  email: Omit<
    TablesInsert<"emails">,
    "id" | "created_at" | "updated_at" | "is_read"
  >,
): Promise<Email | null> {
  const result = await adminDb
    .from("emails")
    .upsert(email, {
      onConflict: "provider_message_id",
      ignoreDuplicates: true,
    })
    .select();
  // 23505: the (wedding_id, message_id) unique index; the other copy was saved first.
  if (result.error?.code === "23505" && email.message_id) return null;
  return unwrap(result)[0] ?? null;
}

/**
 * For the inbound email webhook only, with the admin client: an email already saved for this
 * wedding that is the same message delivered again (e.g. once per inbox domain), or null.
 * Matches on Message-ID when there is one, otherwise on content (see lib/email/duplicate.ts).
 */
export async function findEmailCopy(
  adminDb: Db,
  weddingId: string,
  email: EmailContent & { message_id: string | null },
): Promise<Pick<Email, "id"> | null> {
  if (email.message_id) {
    return unwrap(
      await adminDb
        .from("emails")
        .select("id")
        .eq("wedding_id", weddingId)
        .eq("message_id", email.message_id)
        .maybeSingle(),
    );
  }

  const at = Date.parse(email.received_at);
  if (!Number.isFinite(at)) return null;
  const rows = unwrap(
    await adminDb
      .from("emails")
      .select(
        "id, from_address, subject, body_text, body_html, received_at, attachments",
      )
      .eq("wedding_id", weddingId)
      // parseAddress lowercases addresses before they're saved.
      .eq("from_address", email.from_address.toLowerCase())
      .eq("subject", email.subject)
      .gte("received_at", new Date(at - COPY_WINDOW_MS).toISOString())
      .lte("received_at", new Date(at + COPY_WINDOW_MS).toISOString()),
  );
  const copy = rows.find((row) =>
    isCopyOf(
      {
        ...row,
        attachment_names: (Array.isArray(row.attachments)
          ? row.attachments
          : []
        )
          .filter((path): path is string => typeof path === "string")
          .map(attachmentNameFromPath),
      },
      email,
    ),
  );
  return copy ? { id: copy.id } : null;
}

/**
 * For the inbound email webhook only, with the admin client: finds the existing email in the
 * wedding matching the first candidate `Message-ID` (ordered by `In-Reply-To` then newest
 * `References`), or null if this starts a new thread.
 */
export async function findThreadParent(
  adminDb: Db,
  weddingId: string,
  candidateIds: string[],
): Promise<Pick<Email, "id" | "thread_id" | "message_id"> | null> {
  if (candidateIds.length === 0) return null;
  const rows = unwrap(
    await adminDb
      .from("emails")
      .select("id, thread_id, message_id")
      .eq("wedding_id", weddingId)
      .in("message_id", candidateIds),
  );
  for (const id of candidateIds) {
    const match = rows.find((row) => row.message_id === id);
    if (match) return match;
  }
  return null;
}

/** For the webhook: stores an attachment and returns its path for `emails.attachments`. */
export async function uploadEmailAttachment(
  adminDb: Db,
  weddingId: string,
  fileName: string,
  data: Blob | ArrayBuffer,
  contentType?: string,
): Promise<string> {
  const safeName = storedAttachmentName(fileName);
  const path = `${weddingId}/${crypto.randomUUID()}-${safeName}`;
  unwrap(
    await adminDb.storage
      .from(EMAIL_ATTACHMENTS_BUCKET)
      .upload(path, data, { contentType }),
  );
  return path;
}

/** For the webhook: removes files stored for an email that turned out to be a duplicate. */
export async function deleteEmailAttachments(
  adminDb: Db,
  paths: string[],
): Promise<void> {
  unwrap(await adminDb.storage.from(EMAIL_ATTACHMENTS_BUCKET).remove(paths));
}

export async function getEmailAttachmentUrl(
  db: Db,
  path: string,
  expiresIn = 60 * 60,
) {
  const { signedUrl } = unwrap(
    await db.storage
      .from(EMAIL_ATTACHMENTS_BUCKET)
      .createSignedUrl(path, expiresIn),
  );
  return signedUrl;
}
