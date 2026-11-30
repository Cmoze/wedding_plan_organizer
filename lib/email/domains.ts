/**
 * The wedding inbox's mail domains.
 *
 * - `INBOUND_EMAIL_DOMAIN`: the domain the app shows (and later sends from), e.g.
 *   `mail.togetherwed.com`. Wedding addresses are `<slug>@<INBOUND_EMAIL_DOMAIN>`.
 * - `INBOUND_EMAIL_OLD_DOMAINS`: comma-separated domains that still receive but are never
 *   shown, e.g. the old `xxxx.resend.app` one, so vendors with an old address still get through.
 */
export type InboxDomains = {
  /** The domain to show, or null if the inbox isn't set up. */
  primary: string | null;
  /** Every domain that receives: the primary first, then the old ones. No duplicates. */
  all: string[];
};

type Env = Record<string, string | undefined>;

function cleanDomain(value: string): string {
  return value.trim().toLowerCase().replace(/^@/, "");
}

export function getInboxDomains(env: Env = process.env): InboxDomains {
  const primary = cleanDomain(env.INBOUND_EMAIL_DOMAIN ?? "") || null;
  const old = (env.INBOUND_EMAIL_OLD_DOMAINS ?? "")
    .split(",")
    .map(cleanDomain)
    .filter(Boolean);
  const all = [...new Set([...(primary ? [primary] : []), ...old])];
  return { primary, all };
}

/** The address the app shows for a wedding, on the primary domain only. */
export function weddingInboxAddress(
  emailSlug: string,
  env: Env = process.env,
): string | null {
  const { primary } = getInboxDomains(env);
  return primary ? `${emailSlug}@${primary}` : null;
}
