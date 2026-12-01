type Env = Record<string, string | undefined>;
type HeaderGetter = { get(name: string): string | null };

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/;

/**
 * The site's origin for links in emails. Never taken from a header someone could set on
 * Vercel: a signed-in user sending their own request picks Host and X-Forwarded-Host, and
 * the link goes into a DKIM-signed email from our domain (review R3).
 *
 * - Production: `VERCEL_PROJECT_PRODUCTION_URL` (a Vercel system variable).
 * - Preview: the branch URL, else the deployment URL.
 * - Anywhere else, including VERCEL_ENV=development from a pulled .env (a local `next dev`):
 *   the request's host, but only if it's localhost; otherwise http://localhost:3000.
 */
export function siteOrigin(
  headers: HeaderGetter,
  env: Env = process.env,
): string {
  if (env.VERCEL_ENV === "production") {
    // Never fall back to localhost here: every real invite would link to it.
    if (!env.VERCEL_PROJECT_PRODUCTION_URL)
      throw new Error("VERCEL_PROJECT_PRODUCTION_URL is not set");
    return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (env.VERCEL_ENV === "preview") {
    const host = env.VERCEL_BRANCH_URL || env.VERCEL_URL;
    if (!host) throw new Error("No Vercel URL to build links from");
    return `https://${host}`;
  }
  const host = headers.get("host")?.trim() ?? "";
  return LOCAL_HOST.test(host) ? `http://${host}` : "http://localhost:3000";
}
