import { normalizeMessageId } from "@/lib/email/duplicate";

const MAX_REFERENCES = 20;

/** Ensures a reply subject starts with `Re:` without doubling `Re: Re:`. */
export function replySubject(subject: string | null | undefined): string {
  const clean = (subject ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  return /^re:\s*/i.test(clean) ? clean : `Re: ${clean}`;
}

/**
 * Picks the default To address for replying in a conversation: the latest received sender,
 * or the latest sent recipient when the thread only has sent emails.
 */
export function replyRecipient(
  messages: ReadonlyArray<{
    direction: string;
    from_address: string;
    to_address: string;
  }>,
  fallback: {
    direction: string;
    from_address: string;
    to_address: string;
  },
): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].direction === "received") return messages[i].from_address;
  }
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].direction === "sent") return messages[i].to_address;
  }
  return fallback.direction === "received"
    ? fallback.from_address
    : fallback.to_address;
}

/** Parses one or more RFC Message-IDs from an `In-Reply-To` or `References` header. */
export function parseMessageIdList(
  value: string | string[] | null | undefined,
): string[] {
  const raw = Array.isArray(value) ? value.join(" ") : (value ?? "");
  const bracketed = raw.match(/<[^<>\s]+>/g);
  const tokens = bracketed ?? raw.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const token of tokens) {
    const id = normalizeMessageId(token);
    if (id && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

function headerValue(
  headers: Record<string, string | string[] | undefined> | null | undefined,
  name: string,
): string | string[] | undefined {
  if (!headers) return undefined;
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) return v;
  }
  return undefined;
}

/**
 * Candidate `emails.message_id` values to link an inbound email to an existing thread,
 * ordered by match priority: `In-Reply-To` first, then `References` newest-to-oldest.
 */
export function candidateParentIds(
  headers: Record<string, string | string[] | undefined> | null | undefined,
): string[] {
  const inReplyTo = parseMessageIdList(headerValue(headers, "in-reply-to"));
  const references = parseMessageIdList(
    headerValue(headers, "references"),
  ).reverse();
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of [...inReplyTo, ...references]) {
    if (!seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

/**
 * Builds `In-Reply-To` and `References` headers from a chronological thread's stored
 * `message_id` values, or returns undefined when none of the messages have one.
 */
export function replyHeaders(
  messages: ReadonlyArray<{ message_id: string | null }>,
): Record<string, string> | undefined {
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const m of messages) {
    const id = normalizeMessageId(m.message_id);
    if (id && !seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }
  if (ids.length === 0) return undefined;
  const trimmed = ids.slice(-MAX_REFERENCES);
  return {
    "In-Reply-To": trimmed[trimmed.length - 1],
    References: trimmed.join(" "),
  };
}
