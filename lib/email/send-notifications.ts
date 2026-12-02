import { weddingTitle } from "@/components/wedding/format";
import { isAddressBounced } from "@/lib/db/email-sends";
import type { Db } from "@/lib/db/shared";
import { OPEN_STATUSES } from "@/lib/db/tasks";
import type { InboxDomains } from "@/lib/email/domains";
import { fromHeader } from "@/lib/email/from-header";
import {
  DIGEST_COOLDOWN_MS,
  memberJoinedEmail,
  shouldNotifyAddress,
  taskAssignedEmail,
  unsubscribeUrl,
  weeklyDigestEmail,
  type NotificationEmail,
} from "@/lib/email/notifications";
import type { EmailSender } from "@/lib/email/send-invite";
import { todayIn } from "@/lib/time-zone";

export type NotificationDeps = {
  adminDb: Db;
  sender: EmailSender;
  origin: string;
  domains: InboxDomains;
  unsubscribeSecret: string | null;
};

type UserEmailLookup = (userId: string) => Promise<string | null>;

async function defaultLookupEmail(
  adminDb: Db,
  userId: string,
): Promise<string | null> {
  const { data, error } = await adminDb.auth.admin.getUserById(userId);
  if (error || !data.user) return null;
  return data.user.email ?? null;
}

async function sendToMember(
  deps: NotificationDeps,
  target: {
    weddingId: string;
    memberId: string;
    email: string | null;
    emailNotifications: boolean;
  },
  build: (unsub: string | null) => NotificationEmail,
): Promise<boolean> {
  if (!deps.domains.primary) return false;
  if (!shouldNotifyAddress(target.email, target.emailNotifications))
    return false;
  if (await isAddressBounced(deps.adminDb, target.weddingId, target.email))
    return false;
  const unsub = deps.unsubscribeSecret
    ? unsubscribeUrl(
        deps.origin,
        target.memberId,
        target.weddingId,
        deps.unsubscribeSecret,
      )
    : null;
  const email = build(unsub);
  await deps.sender({
    ...email,
    from: fromHeader("Together", `noreply@${deps.domains.primary}`),
    to: target.email,
  });
  return true;
}

/**
 * Best-effort notification when someone assigns a to-do to another member (spec 008).
 * Never throws: a failed notification must not undo saving the task.
 */
export async function notifyTaskAssigned(
  deps: NotificationDeps,
  input: {
    weddingId: string;
    taskTitle: string;
    dueDate: string | null;
    assigneeMemberId: string;
    actorUserId: string;
  },
  lookupEmail: UserEmailLookup = (id) => defaultLookupEmail(deps.adminDb, id),
): Promise<boolean> {
  try {
    const { data: member } = await deps.adminDb
      .from("members")
      .select("id, user_id, email_notifications")
      .eq("id", input.assigneeMemberId)
      .eq("wedding_id", input.weddingId)
      .maybeSingle();
    if (!member || member.user_id === input.actorUserId) return false;

    const [{ data: wedding }, { data: actor }, email] = await Promise.all([
      deps.adminDb
        .from("weddings")
        .select("partner1_name, partner2_name")
        .eq("id", input.weddingId)
        .maybeSingle(),
      deps.adminDb
        .from("members")
        .select("display_name")
        .eq("wedding_id", input.weddingId)
        .eq("user_id", input.actorUserId)
        .maybeSingle(),
      lookupEmail(member.user_id),
    ]);
    if (!wedding) return false;

    return await sendToMember(
      deps,
      {
        weddingId: input.weddingId,
        memberId: member.id,
        email,
        emailNotifications: member.email_notifications,
      },
      (unsub) =>
        taskAssignedEmail({
          weddingTitle: weddingTitle(wedding),
          taskTitle: input.taskTitle,
          dueDate: input.dueDate,
          assignerName: actor?.display_name ?? null,
          origin: deps.origin,
          unsubscribeUrl: unsub,
        }),
    );
  } catch (e) {
    console.error("notifyTaskAssigned failed", e);
    return false;
  }
}

/**
 * Best-effort notification to existing couple and planners when an invitee joins (spec 008).
 */
export async function notifyMemberJoined(
  deps: NotificationDeps,
  input: {
    weddingId: string;
    joinedUserId: string;
    joinedName: string | null;
    role: string;
  },
  lookupEmail: UserEmailLookup = (id) => defaultLookupEmail(deps.adminDb, id),
): Promise<number> {
  try {
    const [{ data: wedding }, { data: members }] = await Promise.all([
      deps.adminDb
        .from("weddings")
        .select("partner1_name, partner2_name")
        .eq("id", input.weddingId)
        .maybeSingle(),
      deps.adminDb
        .from("members")
        .select("id, user_id, email_notifications, role")
        .eq("wedding_id", input.weddingId)
        .in("role", ["couple", "planner"])
        .neq("user_id", input.joinedUserId),
    ]);
    if (!wedding || !members?.length) return 0;

    const title = weddingTitle(wedding);
    let sent = 0;
    for (const member of members) {
      if (!member.email_notifications) continue;
      const email = await lookupEmail(member.user_id);
      const ok = await sendToMember(
        deps,
        {
          weddingId: input.weddingId,
          memberId: member.id,
          email,
          emailNotifications: member.email_notifications,
        },
        (unsub) =>
          memberJoinedEmail({
            weddingTitle: title,
            memberName: input.joinedName,
            role: input.role,
            origin: deps.origin,
            unsubscribeUrl: unsub,
          }),
      ).catch((e) => {
        console.error("notifyMemberJoined send failed", e);
        return false;
      });
      if (ok) sent++;
    }
    return sent;
  } catch (e) {
    console.error("notifyMemberJoined failed", e);
    return 0;
  }
}

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Sends at most one weekly digest email per wedding's opted-in couple members (spec 008),
 * only when there is at least 1 unread email, overdue to-do, or to-do due in the next 7 days.
 */
export async function sendWeeklyDigests(
  deps: NotificationDeps,
  options: { now?: Date; weddingId?: string } = {},
  lookupEmail: UserEmailLookup = (id) => defaultLookupEmail(deps.adminDb, id),
): Promise<{ sent: number; skipped: number; failed: number }> {
  const now = options.now ?? new Date();
  const today = todayIn("UTC", now);
  const nextWeek = addDays(today, 7);
  const cutoff = now.getTime() - DIGEST_COOLDOWN_MS;

  let query = deps.adminDb
    .from("members")
    .select(
      "id, wedding_id, user_id, email_notifications, last_digest_sent_at, weddings!inner(id, partner1_name, partner2_name)",
    )
    .eq("role", "couple")
    .eq("email_notifications", true);
  if (options.weddingId) query = query.eq("wedding_id", options.weddingId);

  const { data: couples, error } = await query;
  if (error) throw error;
  if (!couples?.length) return { sent: 0, skipped: 0, failed: 0 };

  type DigestSummary = {
    unreadEmails: number;
    overdueTasks: { title: string }[];
    upcomingTasks: { title: string }[];
  } | null;
  const cache = new Map<string, DigestSummary>();

  async function loadSummary(weddingId: string): Promise<DigestSummary> {
    if (cache.has(weddingId)) return cache.get(weddingId)!;
    const [{ count }, { data: tasks }] = await Promise.all([
      deps.adminDb
        .from("emails")
        .select("id", { count: "exact", head: true })
        .eq("wedding_id", weddingId)
        .eq("direction", "received")
        .eq("is_read", false),
      deps.adminDb
        .from("tasks")
        .select("title, due_date")
        .eq("wedding_id", weddingId)
        .in("status", OPEN_STATUSES)
        .lte("due_date", nextWeek)
        .order("due_date", { ascending: true }),
    ]);
    const unreadEmails = count ?? 0;
    const overdueTasks = (tasks ?? []).filter(
      (t) => t.due_date && t.due_date < today,
    );
    const upcomingTasks = (tasks ?? []).filter(
      (t) => t.due_date && t.due_date >= today,
    );
    const summary =
      unreadEmails + overdueTasks.length + upcomingTasks.length === 0
        ? null
        : { unreadEmails, overdueTasks, upcomingTasks };
    cache.set(weddingId, summary);
    return summary;
  }

  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const row of couples) {
    if (
      row.last_digest_sent_at &&
      Date.parse(row.last_digest_sent_at) > cutoff
    ) {
      skipped++;
      continue;
    }
    const summary = await loadSummary(row.wedding_id);
    if (!summary) {
      skipped++;
      continue;
    }
    const email = await lookupEmail(row.user_id);
    try {
      const delivered = await sendToMember(
        deps,
        {
          weddingId: row.wedding_id,
          memberId: row.id,
          email,
          emailNotifications: row.email_notifications,
        },
        (unsub) =>
          weeklyDigestEmail({
            weddingTitle: weddingTitle(row.weddings),
            unreadEmails: summary.unreadEmails,
            overdueTasks: summary.overdueTasks,
            upcomingTasks: summary.upcomingTasks,
            origin: deps.origin,
            unsubscribeUrl: unsub,
          }),
      );
      if (!delivered) {
        skipped++;
        continue;
      }
      await deps.adminDb
        .from("members")
        .update({ last_digest_sent_at: now.toISOString() })
        .eq("id", row.id);
      sent++;
    } catch (e) {
      console.error(`weekly-digest: failed for member ${row.id}`, e);
      failed++;
    }
  }

  return { sent, skipped, failed };
}
