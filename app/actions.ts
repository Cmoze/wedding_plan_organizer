"use server";

import { refresh, revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { webLink } from "@/components/wedding/format";
import { hasCouple } from "@/components/wedding/roles";
import { afterLoginPath } from "@/lib/auth-redirect";
import { ACTIVE_WEDDING_COOKIE } from "@/lib/active-wedding";
import {
  getCurrentUser,
  signIn,
  signOut,
  signUp,
  updatePassword,
} from "@/lib/db/auth";
import {
  GUEST_FIELDS,
  parseGuestCsv,
  type ColumnMapping,
  type GuestField,
} from "@/lib/db/guest-csv";
import {
  createBudgetItem,
  deleteBudgetItem,
  updateBudgetItem,
} from "@/lib/db/budget";
import { addTemplateTasks } from "@/lib/db/checklist-suggestions";
import { addComment } from "@/lib/db/comments";
import { isAddressBounced } from "@/lib/db/email-sends";
import { deleteEmail } from "@/lib/db/emails";
import {
  markLessonDone,
  markWelcomed,
  setGettingStartedHidden,
} from "@/lib/db/getting-started";
import { createEvent, deleteEvent, updateEvent } from "@/lib/db/events";
import { createGift, deleteGift, setThankYouSent } from "@/lib/db/gifts";
import {
  addFamily,
  addGuest,
  getGuestList,
  importGuests,
  removeGuest,
  setHouseholdRsvp,
  updateGuest,
} from "@/lib/db/guests";
import { familyName, familyPeople } from "@/lib/db/household-form";
import {
  addReaction,
  createIdeaBoard,
  createIdeaItem,
  deleteIdeaBoard,
  deleteIdeaItem,
  removeReaction,
} from "@/lib/db/ideas";
import {
  acceptInvite,
  createInvite,
  deleteInvite,
  type Invite,
} from "@/lib/db/invites";
import { createRegistryLink, deleteRegistryLink } from "@/lib/db/registry";
import { DbError, type Db } from "@/lib/db/shared";
import { createAdminClient } from "@/lib/db/supabase/admin";
import { createClient } from "@/lib/db/supabase/server";
import { getInboxDomains } from "@/lib/email/domains";
import { checkInviteAddress } from "@/lib/email/invite-address";
import { INVITE_MESSAGES } from "@/lib/email/invite-messages";
import { NEW_EMAIL_MESSAGES, sentMessage } from "@/lib/email/new-email";
import { getSentEmailMessageId, sendEmail } from "@/lib/email/resend";
import { unsubscribeSecret } from "@/lib/email/notifications";
import {
  sendInviteEmail,
  type SendInviteResult,
} from "@/lib/email/send-invite";
import {
  sendNewEmail,
  sendReplyEmail,
  type SendNewEmailResult,
} from "@/lib/email/send-new-email";
import {
  notifyMemberJoined,
  notifyTaskAssigned,
} from "@/lib/email/send-notifications";
import { sendPasswordResetEmail } from "@/lib/email/send-password-reset";
import { siteOrigin } from "@/lib/site-origin";
import { todayIn } from "@/lib/time-zone";
import { viewerTimeZone } from "@/lib/time-zone-server";
import {
  createTask,
  deleteTask,
  finishTaskWithDetails,
  getTask,
  updateTask,
  updateTaskStatus,
  type TaskStatus,
} from "@/lib/db/tasks";
import {
  createWedding,
  deleteWedding,
  getMembers,
  getMyMembership,
  removeMember,
  setEmailNotifications,
  updateMember,
  updateWedding,
  type MemberRole,
} from "@/lib/db/weddings";
import { checkWeddingDate } from "@/lib/wedding-date";

// Every action runs as the signed-in user, so RLS decides what they may change.

export type FormState = {
  error?: string;
  message?: string;
  /** Where the form should send the browser with a full page load. */
  redirectTo?: string;
  /** The row the form created. */
  id?: string;
};

const text = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" && value.trim() !== ""
    ? value.trim()
    : undefined;
};

const money = (form: FormData, key: string) => {
  const value = text(form, key);
  if (value === undefined) return undefined;
  const n = Number(value.replace(/[$,\s]/g, ""));
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

const required = (form: FormData, key: string) => {
  const value = text(form, key);
  if (!value) throw new DbError(`Missing ${key}`);
  return value;
};

async function signedInDb() {
  const db = await createClient();
  if (!(await getCurrentUser(db))) redirect("/login");
  return db;
}

const friendly = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong";

/** Pages the browser cached for the previous user (or before a wedding existed) must not be reused. */
const forgetCachedPages = () => revalidatePath("/", "layout");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The invite page to return to after logging in or signing up, if the form came from one. */
const invitePath = (form: FormData) => {
  const token = text(form, "invite");
  return token && UUID.test(token) ? `/invite/${token}` : null;
};

async function rememberWedding(weddingId: string) {
  (await cookies()).set(ACTIVE_WEDDING_COOKIE, weddingId, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
  });
}

// account ---------------------------------------------------------------------

export async function signInAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const email = text(form, "email");
  const password = text(form, "password");
  if (!email || !password) return { error: "Enter your email and password." };
  try {
    await signIn(await createClient(), { email, password });
  } catch (e) {
    return { error: friendly(e) };
  }
  forgetCachedPages();
  redirect(invitePath(form) ?? afterLoginPath(text(form, "next")));
}

export async function signUpAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const email = text(form, "email");
  const password = text(form, "password");
  const displayName = text(form, "displayName");
  if (!email || !password) return { error: "Enter your email and a password." };
  if (password.length < 6)
    return { error: "Use a password of at least 6 characters." };
  let needsEmailConfirmation = false;
  try {
    ({ needsEmailConfirmation } = await signUp(await createClient(), {
      email,
      password,
      displayName,
    }));
  } catch (e) {
    return { error: friendly(e) };
  }
  if (needsEmailConfirmation) {
    return {
      message:
        "Check your email for a link to confirm your account, then log in.",
    };
  }
  forgetCachedPages();
  redirect(invitePath(form) ?? "/new-wedding");
}

/** With an `invite` field, comes back to that invite's login page (for "wrong account" on the invite page). */
export async function signOutAction(form?: FormData) {
  await signOut(await createClient());
  forgetCachedPages();
  const invite = form ? invitePath(form) : null;
  redirect(invite ? `/login?invite=${invite.split("/").pop()}` : "/login");
}

const RESET_ERRORS = {
  empty: "Enter your email address.",
  invalid: "Enter a valid email address.",
  inbox: "That's a wedding inbox address. Enter your account email.",
  rateLimited: "Too many reset requests. Wait a few minutes and try again.",
  failed: "We couldn't send the reset email right now. Try again in a moment.",
} as const;

export async function requestPasswordResetAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const email = text(form, "email");
  const invite = text(form, "invite");
  const headerList = await headers();
  let origin: string;
  try {
    origin = siteOrigin(headerList);
  } catch (e) {
    console.error("password-reset: can't build the reset link", e);
    return { error: RESET_ERRORS.failed };
  }

  const forwarded = headerList.get("x-forwarded-for");
  const ip =
    forwarded?.split(",")[0]?.trim() ||
    headerList.get("x-real-ip")?.trim() ||
    null;

  const result = await sendPasswordResetEmail(email, {
    generateLink: async (addr) => {
      const admin = createAdminClient();
      const { data, error } = await admin.auth.admin.generateLink({
        type: "recovery",
        email: addr,
      });
      if (error) {
        const notFound =
          error.code === "user_not_found" || error.status === 404;
        return { ok: false, notFound, error };
      }
      const hashedToken = data.properties?.hashed_token;
      if (!hashedToken) {
        return {
          ok: false,
          notFound: false,
          error: new Error("Missing hashed_token"),
        };
      }
      return { ok: true, hashedToken };
    },
    sender: sendEmail,
    origin,
    domains: getInboxDomains(),
    invite: invite && UUID.test(invite) ? invite : null,
    ip,
  });

  if (!result.ok) return { error: RESET_ERRORS[result.reason] };
  return {
    message: `If there's an account for ${email?.trim().toLowerCase()}, we sent a link to reset your password.`,
  };
}

export async function updatePasswordAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const db = await createClient();
  if (!(await getCurrentUser(db)))
    return { error: "Your reset link expired. Request a new one." };
  const password = text(form, "password");
  if (!password) return { error: "Enter a new password." };
  if (password.length < 6)
    return { error: "Use a password of at least 6 characters." };
  try {
    await updatePassword(db, password);
  } catch (e) {
    return { error: friendly(e) };
  }
  forgetCachedPages();
  redirect(invitePath(form) ?? "/");
}

export async function createWeddingAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const db = await signedInDb();
  const partner1Name = text(form, "partner1Name");
  if (!partner1Name) return { error: "Enter at least one name." };
  // "Which one are you?": blank lets create_wedding fall back to Partner 1's name.
  const who = text(form, "who");
  const partner2Name = text(form, "partner2Name");
  const displayName =
    who === "partner2"
      ? partner2Name
      : who === "other"
        ? text(form, "displayName")
        : undefined;
  if (who === "partner2" && !partner2Name)
    return { error: "Enter Partner 2's name, or pick who you are." };
  if (who === "other" && !displayName) return { error: "Enter your name." };
  const weddingDate = checkWeddingDate(
    text(form, "weddingDate"),
    todayIn(await viewerTimeZone()),
  );
  if ("error" in weddingDate) return { error: weddingDate.error };
  let weddingId: string;
  try {
    const wedding = await createWedding(db, {
      partner1Name,
      partner2Name,
      // Someone who isn't a partner joins as a planner and invites the couple (spec 002 row 6b).
      role: who === "other" ? "planner" : "couple",
      weddingDate: weddingDate.date ?? undefined,
      budgetTotal: money(form, "budgetTotal"),
      guestCountEstimate: money(form, "guestCount"),
      displayName,
    });
    weddingId = wedding.id;
  } catch (e) {
    return { error: friendly(e) };
  }
  // Open the new wedding (not whichever one the cookie pointed at), then let them pick
  // their to-dos: new weddings start with an empty checklist (spec 003).
  await rememberWedding(weddingId);
  forgetCachedPages();
  return { redirectTo: `/new-wedding/checklist?wedding=${weddingId}` };
}

/** Couple/planner (RLS). Changes or clears the wedding date from Home (spec 010). */
export async function updateWeddingDateAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const db = await signedInDb();
  const weddingDate = checkWeddingDate(
    text(form, "weddingDate"),
    todayIn(await viewerTimeZone()),
  );
  if ("error" in weddingDate) return { error: weddingDate.error };
  try {
    await updateWedding(db, required(form, "weddingId"), {
      wedding_date: weddingDate.date,
    });
  } catch (e) {
    return { error: friendly(e) };
  }
  // The header and Piper read the date too, so drop every cached page.
  forgetCachedPages();
  refresh();
  return { message: "Saved" };
}

/**
 * Adds picked suggestions and the person's own to-dos to the checklist (spec 003). Used by the
 * "Pick your to-dos" setup step and Tasks' "Browse suggestions".
 */
export async function addChecklistAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const db = await signedInDb();
  const weddingId = text(form, "weddingId");
  if (!weddingId || !UUID.test(weddingId))
    return { error: "Something went wrong. Reload and try again." };
  const templateIds = form
    .getAll("template")
    .filter((v): v is string => typeof v === "string" && UUID.test(v));
  // "customDue" is sent in the same order as "custom", "" when there's no date.
  const dues = form.getAll("customDue");
  const custom = form
    .getAll("custom")
    .map((v, i) => {
      const due = dues[i];
      return {
        title: typeof v === "string" ? v.trim() : "",
        due_date:
          typeof due === "string" && /^\d{4}-\d{2}-\d{2}$/.test(due)
            ? due
            : null,
      };
    })
    .filter((c) => c.title);
  if (templateIds.length === 0 && custom.length === 0)
    return { error: "Pick at least one to-do, or skip for now." };
  try {
    const added = await addTemplateTasks(
      db,
      weddingId,
      templateIds,
      todayIn(await viewerTimeZone()),
    );
    for (const c of custom) await createTask(db, weddingId, c);
    const count = added.length + custom.length;
    forgetCachedPages();
    if (text(form, "then") === "home") return { redirectTo: "/" };
    refresh();
    return {
      message: `Added ${count} ${count === 1 ? "to-do" : "to-dos"} to your list.`,
    };
  } catch (e) {
    return { error: friendly(e) };
  }
}

/** Opens another wedding the user belongs to. */
export async function switchWeddingAction(form: FormData) {
  await signedInDb();
  await rememberWedding(required(form, "weddingId"));
  forgetCachedPages();
  redirect("/?section=home");
}

// getting started (spec 006) ---------------------------------------------------

/** They've seen the welcome card ("Let's start" or "I'll look around first"). */
export async function markWelcomedAction(weddingId: string) {
  const db = await signedInDb();
  if (!UUID.test(weddingId)) return;
  await markWelcomed(db, weddingId);
}

/** A lesson is finished. Refreshes so Home's Getting started card ticks it off. */
export async function finishLessonAction(weddingId: string, lessonId: string) {
  const db = await signedInDb();
  const user = await getCurrentUser(db);
  if (!user || !UUID.test(weddingId) || !/^[a-z-]{1,32}$/.test(lessonId))
    return;
  await markLessonDone(db, weddingId, user.id, lessonId);
  refresh();
}

/** "Hide for now" on Home's Getting started card. */
export async function hideGettingStartedAction(form: FormData) {
  const db = await signedInDb();
  await setGettingStartedHidden(db, required(form, "weddingId"), true);
  refresh();
}

// team ------------------------------------------------------------------------

const ROLES: MemberRole[] = ["couple", "planner", "helper"];

export type InviteFormState = FormState & {
  invite?: Pick<Invite, "id" | "token" | "email" | "role" | "expires_at">;
  /** After an invite is saved: whether its email went out. */
  sent?: boolean;
  /** Why it didn't (design 4.2 text), when the invite was saved but not emailed. */
  notSent?: string;
  /** What was typed, so a refused form can show it again. */
  values?: { email: string; role: MemberRole };
};

/** Design 4.2 text for a send that didn't go out. */
function notSentMessage(
  reason: Extract<SendInviteResult, { ok: false }>["reason"],
): string {
  switch (reason) {
    case "notAllowed":
      return INVITE_MESSAGES.notAllowed;
    case "paused":
      return INVITE_MESSAGES.paused;
    case "senderPaused":
      return INVITE_MESSAGES.senderPaused;
    case "cap":
      return INVITE_MESSAGES.cap;
    case "bounced":
      return INVITE_MESSAGES.bouncedAgain;
    default:
      return INVITE_MESSAGES.failed;
  }
}

/** Emails a saved invite as the signed-in member, through Resend. */
async function emailInvite(
  db: Db,
  inviteId: string,
): Promise<SendInviteResult> {
  let origin: string;
  try {
    origin = siteOrigin(await headers());
  } catch (e) {
    // No site URL to link to (a Vercel variable is missing): report a failed send, keep the invite.
    console.error("invite: can't build the invite link", e);
    return { ok: false, reason: "failed" };
  }
  return sendInviteEmail(db, inviteId, {
    sender: sendEmail,
    origin,
    domains: getInboxDomains(),
  });
}

/**
 * Invite on Team: checks the address and who may invite, saves the invite, then emails it
 * (spec 004, steps 2 and 3). A send that fails, hits the cap or is paused keeps the invite.
 */
export async function createInviteAction(
  _prev: InviteFormState,
  form: FormData,
): Promise<InviteFormState> {
  const db = await signedInDb();
  const weddingId = required(form, "weddingId");
  const role = ROLES.find((r) => r === text(form, "role")) ?? "helper";
  const values = { email: text(form, "email") ?? "", role };

  const checked = checkInviteAddress(values.email, getInboxDomains().all);
  if ("error" in checked)
    return { error: INVITE_MESSAGES[checked.error], values };
  const email = checked.address;

  try {
    const me = await getMyMembership(db, weddingId);
    if (!me || (me.role !== "couple" && me.role !== "planner"))
      return { error: INVITE_MESSAGES.notAllowed, values };
    if (
      role === "couple" &&
      me.role !== "couple" &&
      hasCouple(await getMembers(db, weddingId))
    )
      return { error: INVITE_MESSAGES.coupleNotAllowed, values };
    if (await isAddressBounced(db, weddingId, email))
      return { error: INVITE_MESSAGES.bouncedNew, values };

    const invite = await createInvite(db, weddingId, role, { email });
    const result = await emailInvite(db, invite.id);
    refresh();
    return result.ok
      ? { invite, sent: true }
      : { invite, sent: false, notSent: notSentMessage(result.reason) };
  } catch (e) {
    return { error: friendly(e), values };
  }
}

export type SendInviteState = FormState & {
  /** Set when the address bounced, so the row can drop Send again. */
  bounced?: boolean;
};

/** Send again on a "Waiting to join" row. */
export async function sendInviteAgainAction(
  _prev: SendInviteState,
  form: FormData,
): Promise<SendInviteState> {
  const db = await signedInDb();
  const inviteId = text(form, "inviteId");
  if (!inviteId || !UUID.test(inviteId))
    return { error: INVITE_MESSAGES.notAllowed };
  try {
    const result = await emailInvite(db, inviteId);
    refresh();
    if (result.ok) return { message: INVITE_MESSAGES.sentAgain };
    return {
      error: notSentMessage(result.reason),
      bounced: result.reason === "bounced",
    };
  } catch (e) {
    return { error: friendly(e) };
  }
}

export async function deleteInviteAction(form: FormData) {
  const db = await signedInDb();
  await deleteInvite(db, required(form, "inviteId"));
  refresh();
}

export async function updateMemberRoleAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const db = await signedInDb();
  const role = ROLES.find((r) => r === text(form, "role"));
  if (!role) return { error: "Pick a role." };
  try {
    await updateMember(db, required(form, "memberId"), { role });
  } catch (e) {
    return { error: friendly(e) };
  }
  refresh();
  return { message: "Saved" };
}

export async function removeMemberAction(form: FormData) {
  const db = await signedInDb();
  await removeMember(db, required(form, "memberId"));
  refresh();
}

/** Couple only (RLS); deletes the wedding and everything in it. */
export async function deleteWeddingAction(form: FormData) {
  const db = await signedInDb();
  await deleteWedding(db, required(form, "weddingId"));
  (await cookies()).delete(ACTIVE_WEDDING_COOKIE);
  forgetCachedPages();
  redirect("/");
}

async function notificationDeps() {
  try {
    return {
      adminDb: createAdminClient(),
      sender: sendEmail,
      origin: siteOrigin(await headers()),
      domains: getInboxDomains(),
      unsubscribeSecret: unsubscribeSecret(),
    };
  } catch (e) {
    console.error("notifications: can't resolve site origin", e);
    return null;
  }
}

export async function setEmailNotificationsAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const db = await signedInDb();
  const weddingId = required(form, "weddingId");
  const enabled = text(form, "enabled") === "true";
  try {
    await setEmailNotifications(db, weddingId, enabled);
    refresh();
    return {
      message: enabled
        ? "Email notifications are on."
        : "Email notifications are off.",
    };
  } catch (e) {
    return { error: friendly(e) };
  }
}

export async function acceptInviteAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const db = await signedInDb();
  try {
    const weddingId = await acceptInvite(
      db,
      required(form, "invite"),
      text(form, "displayName"),
    );
    await rememberWedding(weddingId);
    const [user, me, deps] = await Promise.all([
      getCurrentUser(db),
      getMyMembership(db, weddingId),
      notificationDeps(),
    ]);
    if (user && me && deps) {
      await notifyMemberJoined(deps, {
        weddingId,
        joinedUserId: user.id,
        joinedName: me.display_name || user.displayName || null,
        role: me.role,
      });
    }
  } catch (e) {
    return { error: friendly(e) };
  }
  forgetCachedPages();
  return { redirectTo: "/?section=ideas" };
}

// checklist -------------------------------------------------------------------

export async function setTaskStatusAction(form: FormData): Promise<FormState> {
  const db = await signedInDb();
  try {
    const taskId = required(form, "taskId");
    const status = required(form, "status") as TaskStatus;
    await updateTaskStatus(db, taskId, status);
    refresh();
    return {
      message: status === "done" ? "Task checked off." : "Task reopened.",
    };
  } catch (e) {
    return { error: friendly(e) };
  }
}

export async function addTaskAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const db = await signedInDb();
  const title = text(form, "title");
  if (!title) return { error: "Say what needs doing." };
  try {
    const task = await createTask(db, required(form, "weddingId"), {
      title,
      due_date: text(form, "dueDate") ?? null,
      category: text(form, "category") ?? null,
    });
    refresh();
    return { message: `"${task.title}" is on your list.`, id: task.id };
  } catch (e) {
    return { error: friendly(e) };
  }
}

/** "Done" with what was chosen, its cost and a link; the cost goes into the budget. */
export async function finishTaskAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const db = await signedInDb();
  const costText = text(form, "cost");
  const cost = money(form, "cost");
  if (costText !== undefined && cost === undefined)
    return { error: "Enter the amount as a number, like 4500." };
  const link = text(form, "link");
  try {
    await finishTaskWithDetails(db, required(form, "taskId"), {
      name: text(form, "name"),
      cost,
      link: link && !/^https?:\/\//i.test(link) ? `https://${link}` : link,
      notes: text(form, "notes") ?? null,
    });
  } catch (e) {
    return { error: friendly(e) };
  }
  refresh();
  return { message: "Saved" };
}

export async function setTaskDueDateAction(form: FormData) {
  const db = await signedInDb();
  await updateTask(db, required(form, "taskId"), {
    due_date: text(form, "dueDate") ?? null,
  });
  refresh();
}

export async function updateTaskAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const db = await signedInDb();
  const taskId = required(form, "taskId");
  const title = text(form, "title");
  if (!title) return { error: "Add a task name." };
  // "Assigned to" is one dropdown covering both real members and people who are invited
  // but haven't joined yet, encoded as "member:<id>" / "invite:<id>" so one value picks
  // exactly one of assignee_id (a real member) or invite_id (a pending one).
  const assignee = text(form, "assigneeId");
  const [assigneeKind, assigneeValue] = assignee?.split(":") ?? [];
  const nextAssigneeId = assigneeKind === "member" ? assigneeValue : null;
  const dueDate = text(form, "dueDate") ?? null;
  try {
    const previous = nextAssigneeId
      ? await getTask(db, taskId).catch(() => null)
      : null;
    await updateTask(db, taskId, {
      title,
      category: text(form, "category") ?? null,
      due_date: dueDate,
      notes: text(form, "notes") ?? null,
      assignee_id: nextAssigneeId,
      invite_id: assigneeKind === "invite" ? assigneeValue : null,
    });
    if (nextAssigneeId && previous && nextAssigneeId !== previous.assignee_id) {
      const [user, deps] = await Promise.all([
        getCurrentUser(db),
        notificationDeps(),
      ]);
      if (user && deps) {
        await notifyTaskAssigned(deps, {
          weddingId: previous.wedding_id,
          taskTitle: title,
          dueDate,
          assigneeMemberId: nextAssigneeId,
          actorUserId: user.id,
        });
      }
    }
    refresh();
    return { message: "Task updated." };
  } catch (e) {
    return { error: friendly(e) };
  }
}

export async function deleteTaskAction(form: FormData): Promise<FormState> {
  const db = await signedInDb();
  try {
    await deleteTask(db, required(form, "taskId"));
    refresh();
    return { message: "Task deleted." };
  } catch (e) {
    return { error: friendly(e) };
  }
}

// budget ----------------------------------------------------------------------

export async function addBudgetItemAction(form: FormData) {
  const db = await signedInDb();
  await createBudgetItem(db, required(form, "weddingId"), {
    category: required(form, "category"),
    description: text(form, "description") ?? "",
    estimated: money(form, "estimated") ?? 0,
    actual: money(form, "actual") ?? null,
    due_date: text(form, "dueDate") ?? null,
  });
  refresh();
}

export async function markBudgetItemPaidAction(form: FormData) {
  const db = await signedInDb();
  await updateBudgetItem(db, required(form, "itemId"), {
    paid: money(form, "amount") ?? 0,
  });
  refresh();
}

export async function updateBudgetItemAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const db = await signedInDb();
  const estimated = money(form, "estimated");
  const actualText = text(form, "actual");
  const actual = money(form, "actual");
  const paidText = text(form, "paid");
  const paid = money(form, "paid");
  if (!text(form, "category")) return { error: "Add a category." };
  if (estimated === undefined)
    return { error: "Enter the estimate as a number." };
  if (actualText !== undefined && actual === undefined)
    return { error: "Enter the actual cost as a number." };
  if (paidText !== undefined && paid === undefined)
    return { error: "Enter the amount paid as a number." };
  try {
    await updateBudgetItem(db, required(form, "itemId"), {
      category: required(form, "category"),
      description: text(form, "description") ?? "",
      estimated,
      actual: actual ?? null,
      paid: paid ?? 0,
      due_date: text(form, "dueDate") ?? null,
    });
    refresh();
    return { message: "Budget item updated." };
  } catch (e) {
    return { error: friendly(e) };
  }
}

export async function deleteBudgetItemAction(form: FormData) {
  const db = await signedInDb();
  await deleteBudgetItem(db, required(form, "itemId"));
  refresh();
}

// guests ----------------------------------------------------------------------

const GUEST_SIDES = ["partner1", "partner2", "both"] as const;
const RSVPS = ["pending", "attending", "declined"] as const;

export async function addGuestAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const db = await signedInDb();
  const firstName = text(form, "firstName");
  if (!firstName) return { error: "Add the guest's first name." };
  const lastName = text(form, "lastName") ?? null;
  const householdId = text(form, "householdId");
  const side = GUEST_SIDES.find((s) => s === text(form, "side"));
  try {
    const guest = await addGuest(
      db,
      required(form, "weddingId"),
      {
        first_name: firstName,
        last_name: lastName,
        email: text(form, "email") ?? null,
        phone: text(form, "phone") ?? null,
        plus_one_allowed: form.get("plusOne") === "on",
      },
      householdId
        ? { id: householdId }
        : {
            side,
            address_line1: text(form, "addressLine1") ?? null,
            address_line2: text(form, "addressLine2") ?? null,
            city: text(form, "city") ?? null,
            region: text(form, "region") ?? null,
            postal_code: text(form, "postalCode") ?? null,
          },
    );
    refresh();
    const name = [firstName, lastName].filter(Boolean).join(" ");
    return { message: `${name} is on the guest list.`, id: guest.id };
  } catch (e) {
    return { error: friendly(e) };
  }
}

export async function setGuestRsvpAction(form: FormData) {
  const db = await signedInDb();
  const rsvp = RSVPS.find((r) => r === text(form, "rsvp"));
  if (!rsvp) throw new DbError("Unknown RSVP");
  await updateGuest(db, required(form, "guestId"), { rsvp });
  refresh();
}

export async function removeGuestAction(form: FormData) {
  const db = await signedInDb();
  await removeGuest(db, required(form, "guestId"));
  refresh();
}

/** "A family or group" on Guests: one invitation and everyone on it (spec 002 row 8). */
export async function addFamilyAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const db = await signedInDb();
  const firsts = form.getAll("firstName").map((v) => String(v));
  const lasts = form.getAll("lastName").map((v) => String(v));
  const result =
    text(form, "mode") === "count"
      ? familyPeople({
          mode: "count",
          first: { first_name: firsts[0] ?? "", last_name: lasts[0] ?? null },
          others: Number(text(form, "others") ?? ""),
        })
      : familyPeople({
          mode: "names",
          rows: firsts.map((first_name, i) => ({
            first_name,
            last_name: lasts[i] ?? null,
          })),
        });
  if ("error" in result) return { error: result.error };
  // The automatic name is worked out from the typed names only, not the stand-ins.
  const named =
    text(form, "mode") === "count" ? result.people.slice(0, 1) : result.people;
  const name = text(form, "householdName") ?? familyName(named);
  try {
    const household = await addFamily(
      db,
      required(form, "weddingId"),
      {
        name,
        side: GUEST_SIDES.find((s) => s === text(form, "side")) ?? "both",
        address_line1: text(form, "addressLine1") ?? null,
        address_line2: text(form, "addressLine2") ?? null,
        city: text(form, "city") ?? null,
        region: text(form, "region") ?? null,
        postal_code: text(form, "postalCode") ?? null,
      },
      result.people,
    );
    refresh();
    const n = household.guests.length;
    return {
      message: `Added ${name}: ${n} ${n === 1 ? "person" : "people"} on one invitation.`,
      id: household.id,
    };
  } catch (e) {
    return { error: friendly(e) };
  }
}

/** "Mark everyone coming" on a household. */
export async function markHouseholdComingAction(form: FormData) {
  const db = await signedInDb();
  await setHouseholdRsvp(db, required(form, "householdId"), "attending");
  refresh();
}

/** "Add name" on a stand-in guest ("Lopez guest 2"). */
export async function nameGuestAction(form: FormData) {
  const db = await signedInDb();
  const firstName = text(form, "firstName");
  if (!firstName) return;
  await updateGuest(db, required(form, "guestId"), {
    first_name: firstName,
    last_name: text(form, "lastName") ?? null,
  });
  refresh();
}

export async function importGuestCsvAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const db = await signedInDb();
  const csvValue = form.get("csvText");
  if (typeof csvValue !== "string" || csvValue.trim() === "")
    return { error: "Choose a CSV file to import." };
  if (new TextEncoder().encode(csvValue).byteLength > 750_000)
    return { error: "This file is too large. Choose a CSV under 750 KB." };

  let mapping: ColumnMapping | undefined;
  const mappingValue = form.get("mapping");
  if (typeof mappingValue === "string" && mappingValue !== "") {
    try {
      const parsed: unknown = JSON.parse(mappingValue);
      const fields = new Set(Object.keys(GUEST_FIELDS));
      if (
        !Array.isArray(parsed) ||
        !parsed.every(
          (field) =>
            field === null ||
            (typeof field === "string" && fields.has(field as GuestField)),
        )
      )
        return { error: "The column mapping is invalid. Please review it." };
      mapping = parsed as ColumnMapping;
    } catch {
      return { error: "The column mapping is invalid. Please review it." };
    }
  }

  try {
    const preview = parseGuestCsv(csvValue, mapping);
    if (preview.headers.length === 0)
      return { error: "The CSV file is empty." };
    if (
      mapping &&
      (mapping.length !== preview.headers.length ||
        new Set(mapping.filter(Boolean)).size !==
          mapping.filter(Boolean).length)
    )
      return { error: "The column mapping is invalid. Please review it." };
    if (preview.households.length === 0)
      return {
        error:
          "No guests could be imported. Map a name column and review the preview.",
      };
    const result = await importGuests(
      db,
      required(form, "weddingId"),
      preview.households,
    );
    refresh();
    const skipped = preview.skipped.length;
    return {
      message: `Imported ${result.guests} ${result.guests === 1 ? "guest" : "guests"} across ${result.households} ${result.households === 1 ? "invitation" : "invitations"}.${skipped ? ` Skipped ${skipped} row${skipped === 1 ? "" : "s"} without a usable name.` : ""}`,
    };
  } catch (e) {
    return { error: friendly(e) };
  }
}

// calendar --------------------------------------------------------------------

export async function addEventAction(input: {
  weddingId: string;
  title: string;
  startsAt: string;
  location?: string;
  allDay: boolean;
}) {
  const db = await signedInDb();
  await createEvent(db, input.weddingId, {
    title: input.title,
    starts_at: input.startsAt,
    location: input.location || null,
    all_day: input.allDay,
  });
  refresh();
}

export async function updateEventAction(input: {
  eventId: string;
  title: string;
  startsAt: string;
  location?: string;
  allDay: boolean;
}): Promise<FormState> {
  const db = await signedInDb();
  if (!input.title.trim()) return { error: "Add an event name." };
  try {
    await updateEvent(db, input.eventId, {
      title: input.title.trim(),
      starts_at: input.startsAt,
      location: input.location?.trim() || null,
      all_day: input.allDay,
    });
    refresh();
    return { message: "Calendar event updated." };
  } catch (e) {
    return { error: friendly(e) };
  }
}

export async function deleteEventAction(form: FormData) {
  const db = await signedInDb();
  await deleteEvent(db, required(form, "eventId"));
  refresh();
}

// ideas -----------------------------------------------------------------------

export async function addIdeaBoardAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const db = await signedInDb();
  const title = text(form, "title");
  if (!title) return { error: "Give the board a name." };
  try {
    const board = await createIdeaBoard(db, required(form, "weddingId"), {
      title,
      category: text(form, "category") ?? null,
    });
    refresh();
    return { message: `"${board.title}" is ready.`, id: board.id };
  } catch (e) {
    return { error: friendly(e) };
  }
}

export async function deleteIdeaBoardAction(form: FormData) {
  const db = await signedInDb();
  await deleteIdeaBoard(db, required(form, "boardId"));
  refresh();
}

/** The photo is uploaded from the browser first (server actions cap request size at 1 MB). */
export async function addIdeaItemAction(input: {
  weddingId: string;
  boardId: string;
  photoPath?: string;
  caption?: string;
  linkUrl?: string;
}) {
  const db = await signedInDb();
  await createIdeaItem(db, input.weddingId, {
    board_id: input.boardId,
    photo_path: input.photoPath || null,
    caption: input.caption || null,
    link_url: input.linkUrl || null,
  });
  refresh();
}

export async function deleteIdeaItemAction(form: FormData) {
  const db = await signedInDb();
  await deleteIdeaItem(db, required(form, "itemId"));
  refresh();
}

export async function toggleReactionAction(form: FormData) {
  const db = await signedInDb();
  const itemId = required(form, "itemId");
  if (text(form, "mine") === "true") await removeReaction(db, itemId);
  else await addReaction(db, required(form, "weddingId"), itemId);
  refresh();
}

export async function addIdeaCommentAction(form: FormData) {
  const db = await signedInDb();
  await addComment(
    db,
    required(form, "weddingId"),
    { ideaItemId: required(form, "itemId") },
    required(form, "body"),
  );
  refresh();
}

// registry --------------------------------------------------------------------

export async function addRegistryLinkAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const db = await signedInDb();
  const storeName = text(form, "storeName");
  if (!storeName) return { error: "Enter the store name." };
  const url = webLink(text(form, "url") ?? "");
  if (!url)
    return { error: "Paste the registry's web address, like zola.com/..." };
  try {
    await createRegistryLink(db, required(form, "weddingId"), {
      store_name: storeName,
      url,
      notes: text(form, "notes") ?? null,
    });
  } catch (e) {
    return { error: friendly(e) };
  }
  refresh();
  return { message: `Added ${storeName}` };
}

export async function deleteRegistryLinkAction(form: FormData) {
  const db = await signedInDb();
  await deleteRegistryLink(db, required(form, "linkId"));
  refresh();
}

export async function addGiftAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const db = await signedInDb();
  const weddingId = required(form, "weddingId");
  const householdId = text(form, "householdId") ?? null;
  const description = text(form, "description");
  if (!description) return { error: "Say what the gift was." };
  try {
    const giverName =
      text(form, "giverName") ??
      (householdId
        ? (await getGuestList(db, weddingId)).find((h) => h.id === householdId)
            ?.name
        : undefined);
    if (!giverName) return { error: "Say who the gift is from." };
    await createGift(db, weddingId, {
      household_id: householdId,
      giver_name: giverName,
      description,
      registry_link_id: text(form, "registryLinkId") ?? null,
      received_on: text(form, "receivedOn") ?? null,
      notes: text(form, "notes") ?? null,
    });
    refresh();
    return { message: `Added the gift from ${giverName}` };
  } catch (e) {
    return { error: friendly(e) };
  }
}

/** `giftIds` is comma-separated: one card can thank several gifts. */
export async function setThankYouSentAction(form: FormData) {
  const db = await signedInDb();
  await setThankYouSent(
    db,
    required(form, "giftIds").split(","),
    text(form, "sent") === "true",
  );
  refresh();
}

export async function deleteGiftAction(form: FormData) {
  const db = await signedInDb();
  await deleteGift(db, required(form, "giftId"));
  refresh();
}

// inbox -----------------------------------------------------------------------

export async function deleteEmailAction(form: FormData) {
  const db = await signedInDb();
  await deleteEmail(db, required(form, "emailId"));
  redirect("/?section=inbox");
}

export type NewEmailFormState = FormState & {
  /** What was typed, so a refused or failed send loses nothing (N6). */
  values?: { to: string; subject: string; message: string };
  /** The field the error is about, for focus and aria-invalid. */
  field?: "to" | "subject" | "message";
  /** Set on success: the address it went to. */
  sentTo?: string;
};

function emailFormValues(form: FormData) {
  const raw = (key: string) => {
    const value = form.get(key);
    return typeof value === "string" ? value : "";
  };
  return {
    to: raw("to"),
    subject: raw("subject"),
    message: raw("message"),
  };
}

function emailFormResult(
  result: SendNewEmailResult,
  values: { to: string; subject: string; message: string },
): NewEmailFormState {
  if (result.ok) {
    revalidatePath("/");
    return { message: sentMessage(result.to), sentTo: result.to };
  }
  const field = result.reason.startsWith("to")
    ? "to"
    : result.reason.startsWith("subject")
      ? "subject"
      : result.reason.startsWith("message")
        ? "message"
        : result.reason === "bounced"
          ? "to"
          : undefined;
  return { error: NEW_EMAIL_MESSAGES[result.reason], values, field };
}

/** New email on the Inbox (spec 004, step 6a): checks, sends, then saves it as sent. */
export async function sendNewEmailAction(
  _prev: NewEmailFormState,
  form: FormData,
): Promise<NewEmailFormState> {
  const db = await signedInDb();
  const weddingId = required(form, "weddingId");
  const values = emailFormValues(form);
  const result = await sendNewEmail(db, weddingId, values, {
    sender: sendEmail,
    domains: getInboxDomains(),
    getMessageId: getSentEmailMessageId,
  });
  return emailFormResult(result, values);
}

/** Reply on an email page (spec 004, step 5): threads in Resend and in the Inbox. */
export async function sendReplyEmailAction(
  _prev: NewEmailFormState,
  form: FormData,
): Promise<NewEmailFormState> {
  const db = await signedInDb();
  const weddingId = required(form, "weddingId");
  const emailId = required(form, "emailId");
  const values = emailFormValues(form);
  const result = await sendReplyEmail(db, weddingId, emailId, values, {
    sender: sendEmail,
    domains: getInboxDomains(),
    getMessageId: getSentEmailMessageId,
  });
  return emailFormResult(result, values);
}
