import {
  countSendsBySenderSince,
  countSendsSince,
  isAddressBounced,
  isSenderPaused,
  isSendingPaused,
} from "@/lib/db/email-sends";
import type { Db } from "@/lib/db/shared";

/** A wedding, and a person across all their weddings, can send this many emails in any 24
 * hours (spec 004, AC20 and AC28), counting invites and new emails together. */
export const DAILY_CAP = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export type GateReason = "paused" | "senderPaused" | "bounced" | "cap";

/**
 * The checks every email Together sends goes through, in order: the wedding's spam pause (the
 * broader one, so it wins when both apply), the sender's own pause (AC29), an address that
 * bounced in this wedding (AC23), and both caps (AC20, AC28). Returns null when it may go out.
 */
export async function checkCanSend(
  db: Db,
  input: {
    weddingId: string;
    userId: string;
    to: string;
    cap?: number;
    now?: Date;
  },
): Promise<GateReason | null> {
  const { weddingId, userId, to } = input;
  if (await isSendingPaused(db, weddingId)) return "paused";
  if (await isSenderPaused(db, userId)) return "senderPaused";
  if (await isAddressBounced(db, weddingId, to)) return "bounced";
  const now = input.now ?? new Date();
  const since = new Date(now.getTime() - DAY_MS);
  const cap = input.cap ?? DAILY_CAP;
  const [byWedding, bySender] = await Promise.all([
    countSendsSince(db, weddingId, since),
    countSendsBySenderSince(db, userId, since),
  ]);
  return byWedding >= cap || bySender >= cap ? "cap" : null;
}
