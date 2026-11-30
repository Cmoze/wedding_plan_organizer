import { unwrap, type Db, type Tables } from "@/lib/db/shared";

/** Guided first steps progress for one person in one wedding (spec 006). */
export type GettingStarted = Pick<
  Tables<"getting_started">,
  "welcomed_at" | "hidden_at" | "done"
>;

const EMPTY: GettingStarted = { welcomed_at: null, hidden_at: null, done: [] };

/** The signed-in person's progress in this wedding; empty if they've never started. */
export async function getGettingStarted(
  db: Db,
  weddingId: string,
  userId: string,
): Promise<GettingStarted> {
  const row = unwrap(
    await db
      .from("getting_started")
      .select("welcomed_at, hidden_at, done")
      .eq("wedding_id", weddingId)
      .eq("user_id", userId)
      .maybeSingle(),
  );
  return row ?? EMPTY;
}

async function save(
  db: Db,
  weddingId: string,
  change: Partial<Omit<GettingStarted, "done">> & { done?: string[] },
) {
  unwrap(
    await db.from("getting_started").upsert(
      {
        wedding_id: weddingId,
        ...change,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "wedding_id,user_id" },
    ),
  );
}

/** They've seen the welcome card. */
export async function markWelcomed(db: Db, weddingId: string) {
  await save(db, weddingId, { welcomed_at: new Date().toISOString() });
}

/** Hides (or shows again) the Getting started card on Home. */
export async function setGettingStartedHidden(
  db: Db,
  weddingId: string,
  hidden: boolean,
) {
  await save(db, weddingId, {
    hidden_at: hidden ? new Date().toISOString() : null,
  });
}

/** Records a finished lesson. Also counts as having seen the welcome card. */
export async function markLessonDone(
  db: Db,
  weddingId: string,
  userId: string,
  lessonId: string,
) {
  const current = await getGettingStarted(db, weddingId, userId);
  const done = current.done.includes(lessonId)
    ? current.done
    : [...current.done, lessonId];
  await save(db, weddingId, {
    done,
    welcomed_at: current.welcomed_at ?? new Date().toISOString(),
  });
}
