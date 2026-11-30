/**
 * The site's origin for links in emails, from the request (so the live site, a preview deploy
 * and a local server each link to themselves). Server Actions already refuse requests whose
 * Origin doesn't match the host, so the host header is the site's own.
 */
export function siteOrigin(headers: {
  get(name: string): string | null;
}): string {
  const host = (headers.get("x-forwarded-host") ?? headers.get("host") ?? "")
    .split(",")[0]
    .trim();
  if (!host) throw new Error("No host header to build links from");
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  const proto =
    headers.get("x-forwarded-proto")?.split(",")[0].trim() ||
    (local ? "http" : "https");
  return `${proto}://${host}`;
}
