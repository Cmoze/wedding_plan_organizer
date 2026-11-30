/** Splits `"Jane Doe" <jane@example.com>` (or a bare address) into name and address. */
export function parseAddress(value: string): {
  name: string | null;
  address: string;
} {
  const match = value.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  if (!match) return { name: null, address: value.trim().toLowerCase() };
  const name = match[1].replace(/^"(.*)"$/, "$1").trim();
  return { name: name || null, address: match[2].trim().toLowerCase() };
}

/**
 * Finds the wedding inbox among the recipients: the first `<slug>@<domain>` address on any of
 * the inbound domains. Returns the slug and the full address, or null if no recipient is on one
 * of our domains. A message sent to the same wedding on two domains still gives one match.
 */
export function findInboxAddress(
  recipients: string[],
  inboundDomains: string | string[],
): { slug: string; address: string } | null {
  const domains = new Set(
    (Array.isArray(inboundDomains) ? inboundDomains : [inboundDomains])
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean),
  );
  for (const recipient of recipients) {
    const { address } = parseAddress(recipient);
    const at = address.lastIndexOf("@");
    if (at <= 0 || !domains.has(address.slice(at + 1))) continue;
    // Drop "+tag" so smith-jones+venue@... still reaches smith-jones.
    const slug = address.slice(0, at).split("+")[0];
    if (slug) return { slug, address };
  }
  return null;
}
