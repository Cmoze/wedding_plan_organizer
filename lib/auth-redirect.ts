// Keeps the page someone wanted (e.g. "Open Tasks" in a notification email) through logging in.

const BASE = "https://together.invalid";
const AUTH_PAGES = ["/login", "/signup", "/forgot-password"];

/** Where a signed-out visit goes to log in, remembering the page they asked for. */
export function loginPathFor(pathname: string, search = ""): string {
  const wanted = `${pathname}${search}`;
  return wanted === "/"
    ? "/login"
    : `/login?next=${encodeURIComponent(wanted)}`;
}

/**
 * The page to open after logging in: a path on this site only (no other hosts, including
 * tricks like `//evil.com` or `/\t/evil.com`) and never a sign-in page. Anything else is Home.
 */
export function afterLoginPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/")) return "/";
  let url: URL;
  try {
    url = new URL(next, BASE);
  } catch {
    return "/";
  }
  if (url.origin !== BASE) return "/";
  if (
    AUTH_PAGES.some(
      (p) => url.pathname === p || url.pathname.startsWith(`${p}/`),
    )
  )
    return "/";
  return `${url.pathname}${url.search}${url.hash}`;
}
