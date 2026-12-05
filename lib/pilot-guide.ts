import "server-only";

type Env = Record<string, string | undefined>;

export type PilotGuideSubject = {
  email?: string | null;
  wedding?: {
    id?: string | null;
    email_slug?: string | null;
  } | null;
};

function normalize(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

function parseAllowlist(raw: string | undefined): Set<string> {
  if (!raw) return new Set();
  return new Set(
    raw
      .split(",")
      .map((entry) => normalize(entry))
      .filter(Boolean),
  );
}

/**
 * Returns true when the signed-in user's email or active wedding (`email_slug` or UUID)
 * matches the server-only `PILOT_GUIDE_EMAILS` / `PILOT_GUIDE_WEDDINGS` allowlists.
 */
export function hasPilotGuideAccess(
  subject: PilotGuideSubject,
  env: Env = process.env,
): boolean {
  const email = normalize(subject.email);
  if (email && parseAllowlist(env.PILOT_GUIDE_EMAILS).has(email)) {
    return true;
  }

  if (!subject.wedding) return false;
  const allowedWeddings = parseAllowlist(env.PILOT_GUIDE_WEDDINGS);
  if (allowedWeddings.size === 0) return false;

  const slug = normalize(subject.wedding.email_slug);
  const id = normalize(subject.wedding.id);
  return (
    (slug !== "" && allowedWeddings.has(slug)) ||
    (id !== "" && allowedWeddings.has(id))
  );
}
