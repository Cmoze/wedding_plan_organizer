import { unwrap, type Db } from "@/lib/db/shared";

/**
 * Records that the signed-in user opened a section (spec 005). Extends their visit if they
 * were active in the last 30 minutes, otherwise starts a new one. The database keeps the
 * wedding only if they belong to it.
 */
export async function recordVisit(
  db: Db,
  visit: { weddingId: string; section: string; timeZone?: string },
): Promise<void> {
  unwrap(
    await db.rpc("record_visit", {
      _wedding_id: visit.weddingId,
      _section: visit.section,
      _time_zone: visit.timeZone,
    }),
  );
}
