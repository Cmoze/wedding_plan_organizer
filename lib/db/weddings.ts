import { isPlatformAdmin } from "@/lib/admin";
import { getCurrentUser } from "@/lib/db/auth";
import {
  IDEA_PHOTOS_BUCKET,
  getIdeaPhotoUrls,
  uploadIdeaPhoto,
} from "@/lib/db/ideas";
import {
  DbError,
  unwrap,
  type Db,
  type Enums,
  type RowPatch,
  type Tables,
} from "@/lib/db/shared";

export type Wedding = Tables<"weddings">;
export type Member = Tables<"members">;
export type MemberRole = Enums<"member_role">;

/**
 * Creates the wedding, makes the current user a member (`couple` by default, or
 * `planner` when someone else sets it up) and copies in the checklist.
 */
export async function createWedding(
  db: Db,
  input: {
    partner1Name: string;
    partner2Name?: string;
    weddingDate?: string;
    budgetTotal?: number;
    guestCountEstimate?: number;
    displayName?: string;
    role?: "couple" | "planner";
  },
): Promise<Wedding> {
  return unwrap(
    await db
      .rpc("create_wedding", {
        _partner1_name: input.partner1Name,
        _partner2_name: input.partner2Name,
        _wedding_date: input.weddingDate,
        _budget_total: input.budgetTotal,
        _guest_count_estimate: input.guestCountEstimate,
        _display_name: input.displayName,
        _role: input.role,
      })
      .single(),
  );
}

/**
 * Weddings the current user belongs to, with their role in each. For the platform admin
 * (see lib/admin.ts), this is every wedding — the admin RLS override makes `is_member`
 * true for every row, so a plain select already returns all of them.
 */
export async function getMyWeddings(
  db: Db,
): Promise<(Wedding & { role: MemberRole })[]> {
  const user = await getCurrentUser(db);
  if (!user) return [];
  if (isPlatformAdmin(user.email)) {
    const weddings = unwrap(
      await db.from("weddings").select("*").order("created_at"),
    );
    return weddings.map((w) => ({ ...w, role: "couple" as MemberRole }));
  }
  const rows = unwrap(
    await db
      .from("members")
      .select("role, weddings!inner(*)")
      .eq("user_id", user.id)
      .order("created_at"),
  );
  return rows.map((r) => ({ ...r.weddings, role: r.role }));
}

export async function getWedding(db: Db, weddingId: string): Promise<Wedding> {
  return unwrap(
    await db.from("weddings").select("*").eq("id", weddingId).single(),
  );
}

export async function updateWedding(
  db: Db,
  weddingId: string,
  patch: Omit<RowPatch<"weddings">, "email_slug" | "created_by">,
): Promise<Wedding> {
  return unwrap(
    await db
      .from("weddings")
      .update(patch)
      .eq("id", weddingId)
      .select()
      .single(),
  );
}

/** Couple/planner. Uploads the couple's photo (from the browser: server actions cap uploads at 1 MB) and replaces the old one. */
export async function setCouplePhoto(
  db: Db,
  weddingId: string,
  file: File,
): Promise<Wedding> {
  const previous = (await getWedding(db, weddingId)).photo_path;
  const path = await uploadIdeaPhoto(db, weddingId, file);
  const wedding = await updateWedding(db, weddingId, { photo_path: path });
  if (previous) await db.storage.from(IDEA_PHOTOS_BUCKET).remove([previous]);
  return wedding;
}

export async function removeCouplePhoto(
  db: Db,
  weddingId: string,
): Promise<void> {
  const previous = (await getWedding(db, weddingId)).photo_path;
  await updateWedding(db, weddingId, { photo_path: null });
  if (previous) await db.storage.from(IDEA_PHOTOS_BUCKET).remove([previous]);
}

/** A temporary link to the couple's photo, or null if there isn't one. */
export async function getCouplePhotoUrl(
  db: Db,
  wedding: Pick<Wedding, "photo_path">,
): Promise<string | null> {
  if (!wedding.photo_path) return null;
  const urls = await getIdeaPhotoUrls(db, [wedding.photo_path]);
  return urls[wedding.photo_path] ?? null;
}

/** Couple only. Deletes everything in the wedding. */
export async function deleteWedding(db: Db, weddingId: string): Promise<void> {
  unwrap(await db.from("weddings").delete().eq("id", weddingId));
}

export async function getMembers(db: Db, weddingId: string): Promise<Member[]> {
  return unwrap(
    await db
      .from("members")
      .select("*")
      .eq("wedding_id", weddingId)
      .order("created_at"),
  );
}

/** The current user's membership (use `role` to show or hide edit buttons), or null. */
export async function getMyMembership(
  db: Db,
  weddingId: string,
): Promise<Member | null> {
  const user = await getCurrentUser(db);
  if (!user) return null;
  return unwrap(
    await db
      .from("members")
      .select("*")
      .eq("wedding_id", weddingId)
      .eq("user_id", user.id)
      .maybeSingle(),
  );
}

export function canEdit(role: MemberRole | null | undefined): boolean {
  return role === "couple" || role === "planner";
}

/** Couple only. */
export async function updateMember(
  db: Db,
  memberId: string,
  patch: { role?: MemberRole; display_name?: string },
): Promise<Member> {
  const rows = unwrap(
    await db.from("members").update(patch).eq("id", memberId).select(),
  );
  if (rows.length === 0)
    throw new DbError("Only the couple can change members", "42501");
  return rows[0];
}

/** Updates only the signed-in member's own email_notifications preference (spec 008). */
export async function setEmailNotifications(
  db: Db,
  weddingId: string,
  enabled: boolean,
): Promise<boolean> {
  return unwrap(
    await db.rpc("set_email_notifications", {
      _wedding_id: weddingId,
      _enabled: enabled,
    }),
  );
}

/** Couple can remove anyone; anyone can remove themselves (leave). */
export async function removeMember(db: Db, memberId: string): Promise<void> {
  unwrap(await db.from("members").delete().eq("id", memberId));
}

/** Server-side lookup for the inbound email webhook (use with the admin client). */
export async function getWeddingByEmailSlug(
  db: Db,
  slug: string,
): Promise<Wedding | null> {
  return unwrap(
    await db
      .from("weddings")
      .select("*")
      .eq("email_slug", slug.toLowerCase())
      .maybeSingle(),
  );
}
