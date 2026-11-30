/**
 * Builds the pilot usage report (spec 005) from raw rows. No imports, so `scripts/usage.mts`
 * can load it under plain Node as well as the app and tests.
 */

export type ReportUser = {
  id: string;
  email: string | null;
  created_at: string;
};
export type ReportMember = {
  user_id: string;
  wedding_id: string;
  role: string;
  display_name: string;
};
export type ReportWedding = {
  id: string;
  partner1_name: string;
  partner2_name: string | null;
};
export type ReportVisit = {
  user_id: string;
  wedding_id: string | null;
  started_at: string;
  last_seen_at: string;
  page_views: number;
  time_zone: string | null;
};
export type ReportEdit = { actor_id: string | null; wedding_id: string };
/** Guided first steps progress (spec 006). */
export type ReportLessons = {
  user_id: string;
  wedding_id: string;
  done: string[];
};

export type UsageRow = {
  wedding: string;
  name: string;
  role: string;
  signedUp: string;
  visits: number;
  daysActive: number;
  pageViews: number;
  edits: number;
  /** Guided lessons finished, e.g. "1/2" (spec 006). */
  lessons: string;
  lastSeen: string | null;
  cameBack: boolean;
  /** Demo account, the builder's own, or the test wedding: left out unless `all`. */
  internal: boolean;
};

const ADMIN_EMAIL = "cartermoser4@gmail.com";

function validZone(tz: string | null | undefined): string {
  if (!tz) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}

/** `YYYY-MM-DD` of an instant in `timeZone`. */
export function dayIn(instant: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(instant));
}

export function weddingName(w: ReportWedding | undefined): string {
  if (!w) return "(no wedding)";
  return w.partner2_name
    ? `${w.partner1_name} & ${w.partner2_name}`
    : w.partner1_name;
}

export function isInternal(
  user: ReportUser | undefined,
  wedding: ReportWedding | undefined,
): boolean {
  const email = user?.email?.toLowerCase() ?? "";
  return (
    email.endsWith("@demo.wedding") ||
    email === ADMIN_EMAIL ||
    /^test\b/i.test(wedding?.partner1_name ?? "") ||
    /^test\b/i.test(wedding?.partner2_name ?? "")
  );
}

/**
 * One row per person per wedding. "Came back" means a visit that started on a later calendar
 * day than their sign-up, both read in the time zone of their first visit (UTC if unknown).
 */
export function buildUsageReport(input: {
  users: ReportUser[];
  members: ReportMember[];
  weddings: ReportWedding[];
  visits: ReportVisit[];
  edits: ReportEdit[];
  /** Guided lesson progress, and how many lessons each role has. Optional. */
  lessons?: ReportLessons[];
  lessonTotals?: Record<string, number>;
  all?: boolean;
  /** `YYYY-MM-DD`: only people who signed up on or after this day. */
  since?: string;
}): UsageRow[] {
  const users = new Map(input.users.map((u) => [u.id, u]));
  const weddings = new Map(input.weddings.map((w) => [w.id, w]));

  // Each person's time zone: the one from their earliest visit that has one.
  const zoneByUser = new Map<string, string>();
  for (const v of [...input.visits].sort((a, b) =>
    a.started_at.localeCompare(b.started_at),
  )) {
    if (v.time_zone && !zoneByUser.has(v.user_id))
      zoneByUser.set(v.user_id, validZone(v.time_zone));
  }

  const rows: UsageRow[] = [];
  for (const m of input.members) {
    const user = users.get(m.user_id);
    const wedding = weddings.get(m.wedding_id);
    const internal = isInternal(user, wedding);
    if (internal && !input.all) continue;

    const zone = zoneByUser.get(m.user_id) ?? "UTC";
    const visits = input.visits.filter(
      (v) => v.user_id === m.user_id && v.wedding_id === m.wedding_id,
    );
    const signedUp = user ? dayIn(user.created_at, zone) : "?";
    if (input.since && signedUp < input.since) continue;
    const days = new Set(visits.map((v) => dayIn(v.started_at, zone)));
    const lastSeen = visits.reduce<string | null>(
      (latest, v) =>
        latest === null || v.last_seen_at > latest ? v.last_seen_at : latest,
      null,
    );

    rows.push({
      wedding: weddingName(wedding),
      name: m.display_name || "(no name)",
      role: m.role,
      signedUp,
      visits: visits.length,
      daysActive: days.size,
      pageViews: visits.reduce((n, v) => n + v.page_views, 0),
      edits: input.edits.filter(
        (e) => e.actor_id === m.user_id && e.wedding_id === m.wedding_id,
      ).length,
      lessons: lessonCell(input, m),
      lastSeen: lastSeen ? `${dayIn(lastSeen, zone)}` : null,
      cameBack: user !== undefined && [...days].some((d) => d > signedUp),
      internal,
    });
  }

  return rows.sort(
    (a, b) =>
      a.wedding.localeCompare(b.wedding) ||
      a.role.localeCompare(b.role) ||
      a.name.localeCompare(b.name),
  );
}

function lessonCell(
  input: { lessons?: ReportLessons[]; lessonTotals?: Record<string, number> },
  m: ReportMember,
): string {
  const total = input.lessonTotals?.[m.role];
  if (!total) return "-";
  const row = input.lessons?.find(
    (l) => l.user_id === m.user_id && l.wedding_id === m.wedding_id,
  );
  return `${row?.done.length ?? 0}/${total}`;
}

/** Plain-text table for the terminal. */
export function formatUsageReport(rows: UsageRow[]): string {
  if (rows.length === 0) return "No pilot users yet.";
  const header = [
    "Wedding",
    "Name",
    "Role",
    "Signed up",
    "Visits",
    "Days",
    "Pages",
    "Edits",
    "Lessons",
    "Last seen",
    "Came back",
  ];
  const body = rows.map((r) => [
    r.wedding + (r.internal ? " *" : ""),
    r.name,
    r.role,
    r.signedUp,
    String(r.visits),
    String(r.daysActive),
    String(r.pageViews),
    String(r.edits),
    r.lessons,
    r.lastSeen ?? "never",
    r.cameBack ? "yes" : "no",
  ]);
  const widths = header.map((h, i) =>
    Math.max(h.length, ...body.map((row) => row[i].length)),
  );
  const line = (cells: string[]) =>
    cells
      .map((c, i) => c.padEnd(widths[i]))
      .join("  ")
      .trimEnd();
  const cameBack = rows.filter((r) => r.cameBack && !r.internal).length;
  const people = rows.filter((r) => !r.internal).length;
  return [
    line(header),
    line(widths.map((w) => "-".repeat(w))),
    ...body.map(line),
    "",
    `${cameBack} of ${people} pilot people came back on a later day.` +
      (rows.some((r) => r.internal)
        ? " (* internal: demo, test or admin)"
        : ""),
  ].join("\n");
}
