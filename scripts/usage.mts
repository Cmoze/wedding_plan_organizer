// Pilot usage report (spec 005): one line per person, with visits and whether they came back.
//   npm run usage            pilot people only
//   npm run usage -- --all   also demo accounts, the test wedding and the builder's own
//   npm run usage -- --since 2026-12-01   only people who signed up on or after that day
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env (usage_visits is
// readable only with the service role).

import { createClient } from "@supabase/supabase-js";
import {
  buildUsageReport,
  formatUsageReport,
  type ReportEdit,
  type ReportMember,
  type ReportUser,
  type ReportVisit,
  type ReportWedding,
  type ReportLessons,
} from "../lib/usage-report.ts";
import { lessonsFor } from "../lib/getting-started.ts";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error(
    "Missing Supabase env vars; run with: node --env-file=.env scripts/usage.mts",
  );
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function check<T>(
  result: { data: T | null; error: { message: string } | null },
  what: string,
): T {
  if (result.error) throw new Error(`${what}: ${result.error.message}`);
  return result.data as T;
}

async function allUsers(): Promise<ReportUser[]> {
  const users: ReportUser[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({
      page,
      perPage: 1000,
    });
    if (error) throw new Error(`users: ${error.message}`);
    users.push(
      ...data.users.map((u) => ({
        id: u.id,
        email: u.email ?? null,
        created_at: u.created_at,
      })),
    );
    if (data.users.length < 1000) return users;
  }
}

// Supabase returns at most 1000 rows per request, so page through every table.
async function all<T>(table: string, columns: string): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const page = check(
      await admin
        .from(table)
        .select(columns)
        .range(from, from + 999),
      table,
    ) as T[];
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

const [users, members, weddings, visits, edits, lessons] = await Promise.all([
  allUsers(),
  all<ReportMember>("members", "user_id, wedding_id, role, display_name"),
  all<ReportWedding>("weddings", "id, partner1_name, partner2_name"),
  all<ReportVisit>(
    "usage_visits",
    "user_id, wedding_id, started_at, last_seen_at, page_views, time_zone",
  ),
  all<ReportEdit>("activity", "actor_id, wedding_id"),
  all<ReportLessons>("getting_started", "user_id, wedding_id, done"),
]);

const sinceArg = process.argv.indexOf("--since");
const since = sinceArg > 0 ? process.argv[sinceArg + 1] : undefined;
if (since !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(since)) {
  console.error("--since takes a date like 2026-12-01");
  process.exit(1);
}

const rows = buildUsageReport({
  users,
  members,
  weddings,
  visits,
  edits,
  lessons,
  lessonTotals: Object.fromEntries(
    (["couple", "planner", "helper"] as const).map((r) => [
      r,
      lessonsFor(r).length,
    ]),
  ),
  all: process.argv.includes("--all"),
  since,
});
console.log(formatUsageReport(rows));
