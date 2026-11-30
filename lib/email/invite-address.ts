/** Same pattern createInvite has always used. */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Checks an address typed into the invite form before anything is saved (AC21, AC22):
 * lowercased and trimmed, a real-looking email, and not a wedding inbox on any of our domains.
 */
export function checkInviteAddress(
  raw: string | null | undefined,
  inboxDomains: string[],
): { address: string } | { error: "empty" | "invalid" | "inbox" } {
  const address = (raw ?? "").trim().toLowerCase();
  if (!address) return { error: "empty" };
  if (!EMAIL.test(address) || address.length > 254) return { error: "invalid" };
  const domain = address.slice(address.lastIndexOf("@") + 1);
  if (inboxDomains.some((d) => d.trim().toLowerCase() === domain))
    return { error: "inbox" };
  return { address };
}
