// Signs in as each role in the seeded demo wedding and checks what RLS allows and blocks.
// Runs against the shared dev project, so it is skipped by `npm test`. Run it with:
//   npm run db:seed -- --reset && npm run test:db

import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  deleteBudgetItem,
  getBudgetItems,
  getBudgetSummary,
} from "@/lib/db/budget";
import { getCalendarItems } from "@/lib/db/calendar";
import {
  addTemplateTasks,
  getChecklistTemplates,
} from "@/lib/db/checklist-suggestions";
import { addComment, deleteComment } from "@/lib/db/comments";
import { getEmail, getEmails, getEmailThread } from "@/lib/db/emails";
import {
  getLatestInviteSends,
  isAddressBounced,
  recordSend,
  setSendStatus,
} from "@/lib/db/email-sends";
import { sendInviteEmail, type EmailSender } from "@/lib/email/send-invite";
import { sendNewEmail, sendReplyEmail } from "@/lib/email/send-new-email";
import {
  addFamily,
  addGuest,
  deleteHousehold,
  getGuestList,
  removeGuest,
} from "@/lib/db/guests";
import {
  IDEA_PHOTOS_BUCKET,
  createIdeaBoard,
  createIdeaItem,
  deleteIdeaBoard,
  deleteIdeaItem,
  getIdeaBoards,
  getIdeaItems,
  uploadIdeaPhoto,
} from "@/lib/db/ideas";
import {
  acceptInvite,
  createInvite,
  deleteInvite,
  getInvitePreview,
  listInvites,
} from "@/lib/db/invites";
import type { Db } from "@/lib/db/shared";
import {
  createTask,
  deleteTask,
  finishTaskWithDetails,
  getTasks,
  updateTask,
} from "@/lib/db/tasks";
import { recordVisit } from "@/lib/db/usage";
import {
  getGettingStarted,
  markLessonDone,
  markWelcomed,
} from "@/lib/db/getting-started";
import { createVendor, deleteVendor } from "@/lib/db/vendors";
import {
  createWedding,
  getMembers,
  getMyMembership,
  getMyWeddings,
  getCouplePhotoUrl,
  getWedding,
  removeCouplePhoto,
  removeMember,
  setCouplePhoto,
  setEmailNotifications,
  updateMember,
  updateWedding,
} from "@/lib/db/weddings";
import type { Database } from "@/lib/db/types";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const PASSWORD = "demo-password-123";
const OUTSIDER = "outsider@demo.wedding";

const newClient = () =>
  createClient<Database>(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  }) as Db;

async function signIn(email: string): Promise<Db> {
  const db = newClient();
  const { error } = await db.auth.signInWithPassword({
    email,
    password: PASSWORD,
  });
  if (error)
    throw new Error(`${email}: ${error.message} (run npm run db:seed first)`);
  return db;
}

describe.skipIf(!process.env.RUN_DB_TESTS)(
  "permissions in the demo wedding",
  () => {
    let couple: Db, planner: Db, helper: Db, outsider: Db;
    let weddingId: string;
    let outsiderId: string;
    // Created in beforeAll, not here: describe bodies run even when skipped, and
    // createClient throws without a URL (so `npm test` failed on machines without .env values).
    let admin: Db;

    beforeAll(async () => {
      admin = createClient<Database>(url, serviceKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      }) as Db;
      [couple, planner, helper] = await Promise.all([
        signIn("couple@demo.wedding"),
        signIn("planner@demo.wedding"),
        signIn("helper@demo.wedding"),
      ]);
      weddingId = (await getMyWeddings(couple))[0].id;
      // A run cut off before afterAll leaves the outsider behind; remove it first. Only this
      // exact test address, which no real person uses.
      const { data: existing } = await admin.auth.admin.listUsers({
        perPage: 1000,
      });
      const leftover = existing?.users.find((u) => u.email === OUTSIDER);
      if (leftover) await admin.auth.admin.deleteUser(leftover.id);
      const { data, error } = await admin.auth.admin.createUser({
        email: OUTSIDER,
        password: PASSWORD,
        email_confirm: true,
      });
      if (error) throw error;
      outsiderId = data.user.id;
      outsider = await signIn(OUTSIDER);
    });

    afterAll(async () => {
      if (outsiderId) await admin.auth.admin.deleteUser(outsiderId);
    });

    describe("getting started (spec 006)", () => {
      it("each person sees and changes only their own progress", async () => {
        const helperId = (await getMyMembership(helper, weddingId))!.user_id;
        await markLessonDone(helper, weddingId, helperId, "mine");
        expect(
          (await getGettingStarted(helper, weddingId, helperId)).done,
        ).toContain("mine");
        // The couple can't read the helper's row, or write one for them.
        expect(
          (await getGettingStarted(couple, weddingId, helperId)).done,
        ).toEqual([]);
        const { error } = await couple
          .from("getting_started")
          .upsert({ wedding_id: weddingId, user_id: helperId, done: ["x"] });
        expect(error).not.toBeNull();
        // Someone outside the wedding can't start a row for it.
        await expect(markWelcomed(outsider, weddingId)).rejects.toThrow();
        await admin
          .from("getting_started")
          .delete()
          .eq("wedding_id", weddingId)
          .eq("user_id", helperId);
      });
    });

    describe("usage visits (spec 005)", () => {
      it("a member can record a visit but nobody can read or write the table directly", async () => {
        await recordVisit(helper, {
          weddingId,
          section: "tasks",
          timeZone: "America/Denver",
        });
        for (const db of [helper, couple, outsider, newClient()]) {
          const { data } = await db.from("usage_visits").select("id");
          expect(data ?? []).toEqual([]);
        }
        const { error } = await outsider
          .from("usage_visits")
          .insert({ user_id: outsiderId });
        expect(error).not.toBeNull();
        const helperId = (await getMyMembership(helper, weddingId))!.user_id;
        const { data: rows } = await admin
          .from("usage_visits")
          .select("wedding_id, sections")
          .eq("user_id", helperId)
          .order("last_seen_at", { ascending: false })
          .limit(1);
        expect(rows?.[0]).toMatchObject({ wedding_id: weddingId });
        expect(rows?.[0].sections).toContain("tasks");
      });

      it("drops a wedding the visitor doesn't belong to", async () => {
        await recordVisit(outsider, { weddingId, section: "home" });
        const { data } = await admin
          .from("usage_visits")
          .select("wedding_id")
          .eq("user_id", outsiderId);
        expect(data?.every((v) => v.wedding_id === null)).toBe(true);
      });
    });

    describe("outsider (not a member)", () => {
      it("sees nothing", async () => {
        expect(await getMyWeddings(outsider)).toEqual([]);
        expect(await getTasks(outsider, weddingId)).toEqual([]);
        expect(await getGuestList(outsider, weddingId)).toEqual([]);
        expect(await getEmails(outsider, weddingId)).toEqual([]);
        await expect(getWedding(outsider, weddingId)).rejects.toThrow();
      });

      it("can't write", async () => {
        await expect(
          createTask(outsider, weddingId, { title: "Sneaky" }),
        ).rejects.toThrow();
      });

      it("signed-out visitors see nothing either", async () => {
        expect(await getTasks(newClient(), weddingId)).toEqual([]);
      });
    });

    describe("helper", () => {
      it("can't add a family, and nothing is left behind", async () => {
        const before = (await getGuestList(helper, weddingId)).length;
        await expect(
          addFamily(helper, weddingId, { name: "The Helperfam family" }, [
            { first_name: "Ana", last_name: "Helperfam" },
          ]),
        ).rejects.toThrow();
        expect(await getGuestList(helper, weddingId)).toHaveLength(before);
      });

      it("can read the wedding", async () => {
        expect((await getMyMembership(helper, weddingId))?.role).toBe("helper");
        expect((await getTasks(helper, weddingId)).length).toBeGreaterThan(40);
        expect((await getGuestList(helper, weddingId)).length).toBeGreaterThan(
          0,
        );
        expect(
          (await getBudgetSummary(helper, weddingId)).byCategory.length,
        ).toBeGreaterThan(0);
      });

      it("can update status and notes on their own task, nothing else", async () => {
        const me = (await getMyMembership(helper, weddingId))!;
        const [mine] = await getTasks(helper, weddingId, { assigneeId: me.id });
        expect(mine).toBeDefined();
        const updated = await updateTask(helper, mine.id, {
          status: "done",
          notes: "Called the hotel",
        });
        expect(updated.completed_at).not.toBeNull();
        await updateTask(helper, mine.id, { status: "in_progress" });
        await expect(
          updateTask(helper, mine.id, { title: "Renamed" }),
        ).rejects.toThrow(/only change the status and notes/);
      });

      it("can't update other people's tasks, add tasks or vendors, or invite", async () => {
        const [unassigned] = await getTasks(helper, weddingId, {
          assigneeId: null,
        });
        await expect(
          updateTask(helper, unassigned.id, { status: "done" }),
        ).rejects.toThrow();
        await expect(
          createTask(helper, weddingId, { title: "Nope" }),
        ).rejects.toThrow();
        await expect(
          createVendor(helper, weddingId, { name: "Nope" }),
        ).rejects.toThrow();
        await expect(createInvite(helper, weddingId)).rejects.toThrow();
      });

      it("can comment", async () => {
        const [task] = await getTasks(helper, weddingId);
        const comment = await addComment(
          helper,
          weddingId,
          { taskId: task.id },
          "On it!",
        );
        await deleteComment(helper, comment.id);
      });

      it("can add ideas and photos, and delete their own but not others'", async () => {
        const [board] = await getIdeaBoards(helper, weddingId);
        const file = new File(["x"], "pic.png", { type: "image/png" });
        const path = await uploadIdeaPhoto(helper, weddingId, file);
        const mine = await createIdeaItem(helper, weddingId, {
          board_id: board.id,
          photo_path: path,
          caption: "Helper idea",
        });
        await deleteIdeaItem(helper, mine.id);
        const { error } = await helper.storage
          .from(IDEA_PHOTOS_BUCKET)
          .remove([path]);
        expect(error).toBeNull();

        const theirs = await createIdeaItem(couple, weddingId, {
          board_id: board.id,
          caption: "Couple idea",
        });
        await deleteIdeaItem(helper, theirs.id);
        const items = await getIdeaItems(couple, board.id);
        expect(items.some((i) => i.id === theirs.id)).toBe(true);
        await deleteIdeaItem(couple, theirs.id);
      });

      it("can delete a board they made, with its photos, but not anyone else's", async () => {
        const [theirs] = await getIdeaBoards(helper, weddingId);
        await expect(deleteIdeaBoard(helper, theirs.id)).rejects.toThrow(
          /can't delete/,
        );

        const board = await createIdeaBoard(helper, weddingId, {
          title: "Helper board",
        });
        const path = await uploadIdeaPhoto(
          helper,
          weddingId,
          new File(["x"], "pic.png", { type: "image/png" }),
        );
        await createIdeaItem(helper, weddingId, {
          board_id: board.id,
          photo_path: path,
        });
        await deleteIdeaBoard(helper, board.id);
        expect(
          (await getIdeaBoards(couple, weddingId)).some(
            (b) => b.id === board.id,
          ),
        ).toBe(false);
        const { data } = await couple.storage
          .from(IDEA_PHOTOS_BUCKET)
          .list(weddingId, { search: path.split("/").pop() });
        expect(data).toEqual([]);
      });
    });

    describe("planner", () => {
      it("can add and delete tasks", async () => {
        const task = await createTask(planner, weddingId, {
          title: "Order favors",
        });
        await deleteTask(planner, task.id);
      });

      it("finishes a task with details that land in the budget once", async () => {
        const task = await createTask(planner, weddingId, {
          title: "Book the photographer",
          category: "Vendors",
        });
        const all = await getTasks(planner, weddingId);
        expect(Math.max(...all.map((t) => t.sort_order))).toBe(task.sort_order);

        const done = await finishTaskWithDetails(planner, task.id, {
          name: "Lens & Light",
          cost: 3200,
          link: "https://example.com",
        });
        expect(done.status).toBe("done");
        expect(done.vendor_id).not.toBeNull();
        await finishTaskWithDetails(planner, task.id, {
          name: "Lens & Light",
          cost: 3500,
        });
        const items = (await getBudgetItems(planner, weddingId)).filter(
          (b) => b.task_id === task.id,
        );
        expect(items).toHaveLength(1);
        expect(items[0]).toMatchObject({
          category: "Photography",
          description: "Lens & Light",
          actual: 3500,
          vendor_id: done.vendor_id,
        });

        await deleteBudgetItem(planner, items[0].id);
        await deleteTask(planner, task.id);
        await deleteVendor(planner, done.vendor_id!);
      });

      it("adds guests, sharing an invitation, and removes the empty invitation", async () => {
        const alex = await addGuest(planner, weddingId, {
          first_name: "Alex",
          last_name: "Testguest",
        });
        const sam = await addGuest(
          planner,
          weddingId,
          { first_name: "Sam", last_name: "Testguest" },
          { id: alex.household_id },
        );
        const household = () =>
          getGuestList(planner, weddingId).then((list) =>
            list.find((h) => h.id === alex.household_id),
          );
        expect((await household())?.name).toBe("Alex & Sam Testguest");
        expect((await household())?.guests).toHaveLength(2);

        await removeGuest(planner, alex.id);
        expect(await household()).toMatchObject({
          name: "Sam Testguest",
          guests: [{ id: sam.id }],
        });
        await removeGuest(planner, sam.id);
        expect(await household()).toBeUndefined();
      });

      it("adds a whole family as one invitation (spec 002 row 8)", async () => {
        const family = await addFamily(
          planner,
          weddingId,
          { name: "The Testfamily family" },
          [
            { first_name: "Maria", last_name: "Testfamily" },
            { first_name: "Daniel", last_name: "Testfamily" },
            { first_name: "Sofia", last_name: "Testfamily" },
          ],
        );
        const saved = (await getGuestList(planner, weddingId)).find(
          (h) => h.id === family.id,
        );
        expect(saved?.name).toBe("The Testfamily family");
        expect(saved?.guests.map((g) => g.first_name).sort()).toEqual([
          "Daniel",
          "Maria",
          "Sofia",
        ]);
        // Everyone in the family is on the same invitation.
        expect(saved?.guests.every((g) => g.household_id === family.id)).toBe(
          true,
        );
        await deleteHousehold(planner, family.id);
        expect(
          (await getGuestList(planner, weddingId)).some(
            (h) => h.id === family.id,
          ),
        ).toBe(false);
      });

      it("leaves no empty invitation behind when a family can't be saved", async () => {
        const before = (await getGuestList(planner, weddingId)).length;
        await expect(
          addFamily(planner, weddingId, { name: "The Brokenfam family" }, [
            { first_name: "Ok", last_name: "Brokenfam" },
            // A guest needs a first name; the database refuses the whole insert.
            { first_name: null as unknown as string, last_name: "Brokenfam" },
          ]),
        ).rejects.toThrow();
        const after = await getGuestList(planner, weddingId);
        expect(after.some((h) => h.name === "The Brokenfam family")).toBe(
          false,
        );
        expect(after).toHaveLength(before);
      });

      it("saves 'Set the overall budget' as the total budget, not an expense", async () => {
        const before = (await getWedding(planner, weddingId)).budget_total;
        const task = await createTask(planner, weddingId, {
          title: "Set the overall budget",
        });
        const done = await finishTaskWithDetails(planner, task.id, {
          cost: 31000,
        });
        expect(done.status).toBe("done");
        expect((await getWedding(planner, weddingId)).budget_total).toBe(31000);
        expect(
          (await getBudgetItems(planner, weddingId)).filter(
            (b) => b.task_id === task.id,
          ),
        ).toEqual([]);

        await updateWedding(planner, weddingId, { budget_total: before });
        await deleteTask(planner, task.id);
      });

      it("can invite helpers but not the couple, and can't change roles", async () => {
        const invite = await createInvite(planner, weddingId, "helper");
        await deleteInvite(planner, invite.id);
        await expect(
          createInvite(planner, weddingId, "couple"),
        ).rejects.toThrow();
        const helperMember = (await getMembers(planner, weddingId)).find(
          (m) => m.role === "helper",
        )!;
        await expect(
          updateMember(planner, helperMember.id, { role: "planner" }),
        ).rejects.toThrow();
      });
    });

    describe("invite emails (spec 004, steps 2 and 3)", () => {
      // Never reaches Resend: every send here goes to this fake sender. The email_sends rows
      // the tests make are removed afterwards with the admin client (members can't delete),
      // so the demo wedding isn't left capped or paused.
      const sender = vi.fn<EmailSender>(async () => ({
        id: `test-${crypto.randomUUID()}`,
      }));
      const deps = () => ({
        sender,
        origin: "http://localhost:3001",
        domains: {
          primary: "mail.togetherwed.com",
          all: ["mail.togetherwed.com"],
        },
      });
      const ADDRESS = "invite-email-test@example.com";
      const inviteIds: string[] = [];

      async function newInvite(by: Db) {
        const invite = await createInvite(by, weddingId, "helper", {
          email: ADDRESS,
        });
        inviteIds.push(invite.id);
        return invite;
      }

      async function cleanUp() {
        await admin
          .from("email_sends")
          .delete()
          .eq("wedding_id", weddingId)
          .like("provider_id", "test-%");
        if (inviteIds.length)
          await admin.from("invites").delete().in("id", inviteIds.splice(0));
        sender.mockClear();
      }

      afterAll(cleanUp);

      it("sends as the couple or a planner, and records who sent it", async () => {
        const invite = await newInvite(couple);
        expect((await sendInviteEmail(couple, invite.id, deps())).ok).toBe(
          true,
        );
        expect((await sendInviteEmail(planner, invite.id, deps())).ok).toBe(
          true,
        );
        expect(sender).toHaveBeenCalledTimes(2);
        expect(sender.mock.calls[0][0].from).toMatch(
          /^".+" <[a-z0-9-]+@mail\.togetherwed\.com>$/,
        );
        expect(
          (await getLatestInviteSends(couple, weddingId)).get(invite.id)
            ?.status,
        ).toBe("sent");
        const plannerId = (await getMyMembership(planner, weddingId))!.user_id;
        const { data } = await admin
          .from("email_sends")
          .select("sent_by")
          .eq("invite_id", invite.id);
        expect(data!.map((r) => r.sent_by)).toContain(plannerId);
        await cleanUp();
      });

      it("refuses a helper and an outsider, and emails nothing (AC8)", async () => {
        const invite = await newInvite(couple);
        expect(await sendInviteEmail(helper, invite.id, deps())).toEqual({
          ok: false,
          reason: "notAllowed",
        });
        expect(await sendInviteEmail(outsider, invite.id, deps())).toEqual({
          ok: false,
          reason: "notAllowed",
        });
        await expect(
          createInvite(helper, weddingId, "helper", { email: ADDRESS }),
        ).rejects.toThrow();
        // A planner can't make a Couple invite while the wedding has a couple.
        await expect(
          createInvite(planner, weddingId, "couple", { email: ADDRESS }),
        ).rejects.toThrow();
        expect(sender).not.toHaveBeenCalled();
        await cleanUp();
      });

      it("only the couple and planners read sends, and nobody signed in changes them", async () => {
        const invite = await newInvite(couple);
        await sendInviteEmail(couple, invite.id, deps());
        expect((await getLatestInviteSends(couple, weddingId)).size).toBe(1);
        expect((await getLatestInviteSends(planner, weddingId)).size).toBe(1);
        expect((await getLatestInviteSends(helper, weddingId)).size).toBe(0);
        expect((await getLatestInviteSends(outsider, weddingId)).size).toBe(0);

        const { data: row } = await admin
          .from("email_sends")
          .select("id")
          .eq("invite_id", invite.id)
          .single();
        await couple
          .from("email_sends")
          .update({ status: "complained" })
          .eq("id", row!.id);
        await couple.from("email_sends").delete().eq("id", row!.id);
        const { data: after } = await admin
          .from("email_sends")
          .select("status")
          .eq("id", row!.id)
          .single();
        expect(after?.status).toBe("sent");
        await cleanUp();
      });

      it("refuses inserts that aren't the member's own 'sent' row for this wedding", async () => {
        const coupleId = (await getMyMembership(couple, weddingId))!.user_id;
        const plannerId = (await getMyMembership(planner, weddingId))!.user_id;
        const helperId = (await getMyMembership(helper, weddingId))!.user_id;
        const row = () => ({
          wedding_id: weddingId,
          invite_id: null,
          to_address: ADDRESS,
          provider_id: `test-${crypto.randomUUID()}`,
        });
        await expect(
          recordSend(couple, { ...row(), sent_by: plannerId }),
        ).rejects.toThrow();
        await expect(
          recordSend(helper, { ...row(), sent_by: helperId }),
        ).rejects.toThrow();
        const { error: complained } = await couple
          .from("email_sends")
          .insert({ ...row(), sent_by: coupleId, status: "complained" });
        expect(complained).not.toBeNull();
        // Dated ahead, a row would count toward the cap forever (review R4).
        const { error: future } = await couple.from("email_sends").insert({
          ...row(),
          sent_by: coupleId,
          created_at: "2099-01-01T00:00:00Z",
        });
        expect(future).not.toBeNull();
        await expect(
          recordSend(couple, {
            ...row(),
            sent_by: coupleId,
            invite_id: crypto.randomUUID(),
          }),
        ).rejects.toThrow();
        await cleanUp();
      });

      it("stops the 31st email in 24 hours and keeps the invite (AC20)", async () => {
        const coupleId = (await getMyMembership(couple, weddingId))!.user_id;
        const { error } = await admin.from("email_sends").insert(
          Array.from({ length: 30 }, () => ({
            wedding_id: weddingId,
            to_address: "cap-test@example.com",
            sent_by: coupleId,
            provider_id: `test-${crypto.randomUUID()}`,
          })),
        );
        expect(error).toBeNull();
        const invite = await newInvite(couple);
        expect(await sendInviteEmail(couple, invite.id, deps())).toEqual({
          ok: false,
          reason: "cap",
        });
        expect(sender).not.toHaveBeenCalled();
        expect(
          (await listInvites(couple, weddingId)).some(
            (i) => i.id === invite.id,
          ),
        ).toBe(true);
        await cleanUp();
      });

      it("blocks a bounced address in this wedding, any case (AC23)", async () => {
        const invite = await newInvite(couple);
        await sendInviteEmail(couple, invite.id, deps());
        const { id: providerId } = await sender.mock.results[0].value;
        expect(await setSendStatus(admin, providerId, "bounced")).toBe(true);
        expect(
          await isAddressBounced(couple, weddingId, ADDRESS.toUpperCase()),
        ).toBe(true);
        expect(await sendInviteEmail(planner, invite.id, deps())).toEqual({
          ok: false,
          reason: "bounced",
        });
        expect(sender).toHaveBeenCalledTimes(1);
        // A bounce never overwrites a spam report.
        await setSendStatus(admin, providerId, "complained");
        expect(await setSendStatus(admin, providerId, "bounced")).toBe(false);
        await cleanUp();
      });

      it("pauses the wedding's sending after a spam report (AC24)", async () => {
        const invite = await newInvite(couple);
        await sendInviteEmail(couple, invite.id, deps());
        const { id: providerId } = await sender.mock.results[0].value;
        await setSendStatus(admin, providerId, "complained");
        const other = await newInvite(planner);
        expect(await sendInviteEmail(planner, other.id, deps())).toEqual({
          ok: false,
          reason: "paused",
        });
        expect(sender).toHaveBeenCalledTimes(1);
        await cleanUp();
      });

      describe("per person, across weddings (AC28, AC29)", () => {
        // A second wedding the planner set up, so their sends span two weddings.
        let otherWeddingId: string;
        let plannerId: string;

        beforeAll(async () => {
          plannerId = (await getMyMembership(planner, weddingId))!.user_id;
          otherWeddingId = (
            await createWedding(planner, {
              partner1Name: "Test Other (delete me)",
              displayName: "Test Planner",
              role: "planner",
            })
          ).id;
        });

        afterAll(async () => {
          // Deleting the wedding removes its email_sends rows too (on delete cascade).
          if (otherWeddingId)
            await admin.from("weddings").delete().eq("id", otherWeddingId);
        });

        it("each person reads their own sends in any wedding, and no one else's", async () => {
          const helperId = (await getMyMembership(helper, weddingId))!.user_id;
          await admin.from("email_sends").insert([
            {
              wedding_id: otherWeddingId,
              to_address: "own-read-test@example.com",
              sent_by: plannerId,
              provider_id: `test-${crypto.randomUUID()}`,
            },
            {
              wedding_id: weddingId,
              to_address: "own-read-test@example.com",
              sent_by: helperId,
              provider_id: `test-${crypto.randomUUID()}`,
            },
          ]);
          // The planner sees their row in the other wedding; the couple doesn't.
          const { data: plannerRows } = await planner
            .from("email_sends")
            .select("wedding_id")
            .eq("wedding_id", otherWeddingId);
          expect(plannerRows).toHaveLength(1);
          const { data: coupleRows } = await couple
            .from("email_sends")
            .select("id")
            .eq("wedding_id", otherWeddingId);
          expect(coupleRows).toEqual([]);
          // A helper sees only the row with their own name on it, not the wedding's others.
          const { data: helperRows } = await helper
            .from("email_sends")
            .select("sent_by");
          expect(helperRows!.every((r) => r.sent_by === helperId)).toBe(true);
          await admin
            .from("email_sends")
            .delete()
            .like("provider_id", "test-%")
            .in("wedding_id", [weddingId, otherWeddingId]);
        });

        it("stops a person's 31st email in 24 hours across weddings (AC28)", async () => {
          const { error } = await admin.from("email_sends").insert(
            Array.from({ length: 30 }, () => ({
              wedding_id: otherWeddingId,
              to_address: "person-cap-test@example.com",
              sent_by: plannerId,
              provider_id: `test-${crypto.randomUUID()}`,
            })),
          );
          expect(error).toBeNull();
          // The demo wedding is far under its own cap, but the planner isn't.
          const invite = await newInvite(couple);
          expect(await sendInviteEmail(planner, invite.id, deps())).toEqual({
            ok: false,
            reason: "cap",
          });
          // The couple, who sent none of them, still can.
          expect((await sendInviteEmail(couple, invite.id, deps())).ok).toBe(
            true,
          );
          await admin
            .from("email_sends")
            .delete()
            .eq("wedding_id", otherWeddingId)
            .like("provider_id", "test-%");
          await cleanUp();
        });

        it("pauses a person everywhere after a spam report on anything they sent (AC29)", async () => {
          const providerId = `test-${crypto.randomUUID()}`;
          await admin.from("email_sends").insert({
            wedding_id: otherWeddingId,
            to_address: "person-pause-test@example.com",
            sent_by: plannerId,
            provider_id: providerId,
          });
          await setSendStatus(admin, providerId, "complained");
          const invite = await newInvite(couple);
          expect(await sendInviteEmail(planner, invite.id, deps())).toEqual({
            ok: false,
            reason: "senderPaused",
          });
          // The demo wedding itself isn't paused: the couple still sends.
          expect((await sendInviteEmail(couple, invite.id, deps())).ok).toBe(
            true,
          );
          // Cleared the same way: the builder changes the row's status.
          await admin
            .from("email_sends")
            .update({ status: "sent" })
            .eq("provider_id", providerId);
          expect((await sendInviteEmail(planner, invite.id, deps())).ok).toBe(
            true,
          );
          await admin
            .from("email_sends")
            .delete()
            .eq("wedding_id", otherWeddingId)
            .like("provider_id", "test-%");
          await cleanUp();
        });

        it("stays paused in a wedding they join after the spam report (AC29)", async () => {
          const providerId = `test-${crypto.randomUUID()}`;
          await admin.from("email_sends").insert({
            wedding_id: otherWeddingId,
            to_address: "join-pause-test@example.com",
            sent_by: plannerId,
            provider_id: providerId,
          });
          await setSendStatus(admin, providerId, "complained");
          // Only now does the planner join a third wedding, set up by the couple.
          const third = await createWedding(couple, {
            partner1Name: "Test Third (delete me)",
          });
          try {
            const join = await createInvite(couple, third.id, "planner");
            await acceptInvite(planner, join.token);
            const invite = await createInvite(planner, third.id, "helper", {
              email: ADDRESS,
            });
            expect(await sendInviteEmail(planner, invite.id, deps())).toEqual({
              ok: false,
              reason: "senderPaused",
            });
            // The new wedding itself isn't paused.
            expect((await sendInviteEmail(couple, invite.id, deps())).ok).toBe(
              true,
            );
          } finally {
            // Cascades to its invites, members and email_sends.
            await admin.from("weddings").delete().eq("id", third.id);
            await admin
              .from("email_sends")
              .delete()
              .eq("wedding_id", otherWeddingId)
              .like("provider_id", "test-%");
            await cleanUp();
          }
        });

        it("blocks a bounced address only in its own wedding (AC23)", async () => {
          try {
            const invite = await newInvite(couple);
            await sendInviteEmail(couple, invite.id, deps());
            const { id: providerId } = await sender.mock.results[0].value;
            await setSendStatus(admin, providerId, "bounced");
            expect(await isAddressBounced(couple, weddingId, ADDRESS)).toBe(
              true,
            );
            // The same address in the planner's other wedding can still be invited.
            expect(
              await isAddressBounced(planner, otherWeddingId, ADDRESS),
            ).toBe(false);
            const elsewhere = await createInvite(
              planner,
              otherWeddingId,
              "helper",
              { email: ADDRESS },
            );
            // cleanUp deletes it with the others.
            inviteIds.push(elsewhere.id);
            expect(
              (await sendInviteEmail(planner, elsewhere.id, deps())).ok,
            ).toBe(true);
          } finally {
            // Always clean up, so a failure here can't leave rows behind or leave this
            // test's calls in the fake sender for the next test.
            await admin
              .from("email_sends")
              .delete()
              .eq("wedding_id", otherWeddingId)
              .like("provider_id", "test-%");
            await cleanUp();
          }
        });

        // Runs last in this block: it changes and then removes the planner's membership in
        // the other wedding.
        it("counts and shows a person's own sends after they're made a helper or leave (AC28)", async () => {
          const coupleId = (await getMyMembership(couple, weddingId))!.user_id;
          const { error } = await admin.from("email_sends").insert([
            ...Array.from({ length: 30 }, () => ({
              wedding_id: otherWeddingId,
              to_address: "former-member-test@example.com",
              sent_by: plannerId,
              provider_id: `test-${crypto.randomUUID()}`,
            })),
            // Someone else's send in that wedding, which the planner must not see once out.
            {
              wedding_id: otherWeddingId,
              to_address: "someone-elses-test@example.com",
              sent_by: coupleId,
              provider_id: `test-${crypto.randomUUID()}`,
            },
          ]);
          expect(error).toBeNull();
          const invite = await newInvite(couple);
          const ownRows = async () =>
            (
              await planner
                .from("email_sends")
                .select("sent_by")
                .eq("wedding_id", otherWeddingId)
            ).data ?? [];

          // Made a helper there.
          await admin
            .from("members")
            .update({ role: "helper" })
            .eq("wedding_id", otherWeddingId)
            .eq("user_id", plannerId);
          expect(await sendInviteEmail(planner, invite.id, deps())).toEqual({
            ok: false,
            reason: "cap",
          });
          let rows = await ownRows();
          expect(rows).toHaveLength(30);
          expect(rows.every((r) => r.sent_by === plannerId)).toBe(true);

          // Left, or removed (the same thing for the data: no membership row).
          await admin
            .from("members")
            .delete()
            .eq("wedding_id", otherWeddingId)
            .eq("user_id", plannerId);
          expect(await sendInviteEmail(planner, invite.id, deps())).toEqual({
            ok: false,
            reason: "cap",
          });
          rows = await ownRows();
          expect(rows).toHaveLength(30);
          expect(rows.every((r) => r.sent_by === plannerId)).toBe(true);
          expect(sender).not.toHaveBeenCalled();
          // afterAll deletes the other wedding, and its rows with it.
          await cleanUp();
        });
      });
    });

    describe("new emails (spec 004, step 6a)", () => {
      // Never reaches Resend (fake sender). Everything made here has a "DB test" subject or a
      // "test-" provider id and is removed afterwards with the admin client.
      const sender = vi.fn<EmailSender>(async () => ({
        id: `test-${crypto.randomUUID()}`,
      }));
      const deps = () => ({
        sender,
        domains: {
          primary: "mail.togetherwed.com",
          all: ["mail.togetherwed.com"],
        },
      });
      const form = {
        to: "new-email-test@example.com",
        subject: "DB test: June 12",
        message: "Do you have June 12 open?",
      };

      async function cleanUp() {
        await admin
          .from("email_sends")
          .delete()
          .eq("wedding_id", weddingId)
          .like("provider_id", "test-%");
        await admin
          .from("emails")
          .delete()
          .eq("wedding_id", weddingId)
          .eq("direction", "sent")
          .like("subject", "DB test%");
        sender.mockClear();
      }
      afterAll(cleanUp);

      it("a planner's email is saved as sent, linked from its send, and every member can read it (N5, N8)", async () => {
        const result = await sendNewEmail(planner, weddingId, form, deps());
        expect(result).toMatchObject({ ok: true });
        const emailId = result.ok ? result.emailId : null;
        expect(emailId).toBeTruthy();
        const plannerId = (await getMyMembership(planner, weddingId))!.user_id;
        const sent = await getEmails(helper, weddingId, "sent");
        expect(sent.find((e) => e.id === emailId)).toMatchObject({
          direction: "sent",
          sent_by: plannerId,
          to_address: "new-email-test@example.com",
        });
        expect(
          (await getEmails(helper, weddingId)).some((e) => e.id === emailId),
        ).toBe(false);
        const { data: send } = await admin
          .from("email_sends")
          .select("email_id, invite_id")
          .eq("email_id", emailId!)
          .single();
        expect(send).toEqual({ email_id: emailId, invite_id: null });
        await cleanUp();
      });

      it("a helper can't send or save a sent email (N1)", async () => {
        await expect(
          sendNewEmail(helper, weddingId, form, deps()),
        ).resolves.toEqual({ ok: false, reason: "notAllowed" });
        expect(sender).not.toHaveBeenCalled();
        const helperId = (await getMyMembership(helper, weddingId))!.user_id;
        const { error } = await helper.from("emails").insert({
          wedding_id: weddingId,
          from_address: "x@mail.togetherwed.com",
          to_address: "new-email-test@example.com",
          subject: "DB test: helper",
          direction: "sent",
          sent_by: helperId,
        });
        expect(error).not.toBeNull();
      });

      it("members can't save received mail, or a sent email as someone else (N11)", async () => {
        const plannerId = (await getMyMembership(planner, weddingId))!.user_id;
        const row = {
          wedding_id: weddingId,
          from_address: "x@mail.togetherwed.com",
          to_address: "new-email-test@example.com",
          subject: "DB test: forged",
        };
        const received = await couple
          .from("emails")
          .insert({ ...row, direction: "received" });
        expect(received.error).not.toBeNull();
        const asPlanner = await couple
          .from("emails")
          .insert({ ...row, direction: "sent", sent_by: plannerId });
        expect(asPlanner.error).not.toBeNull();
        // Columns the form doesn't fill aren't granted, so an email can't pose as one Resend delivered.
        const coupleId = (await getMyMembership(couple, weddingId))!.user_id;
        const withProviderId = await couple.from("emails").insert({
          ...row,
          direction: "sent",
          sent_by: coupleId,
          provider_message_id: "forged",
        });
        expect(withProviderId.error).not.toBeNull();
        await cleanUp();
      });

      it("a send can only point at a sent email in the same wedding", async () => {
        const coupleId = (await getMyMembership(couple, weddingId))!.user_id;
        const { error } = await couple.from("email_sends").insert({
          wedding_id: weddingId,
          to_address: "new-email-test@example.com",
          sent_by: coupleId,
          provider_id: `test-${crypto.randomUUID()}`,
          email_id: crypto.randomUUID(),
        });
        expect(error).not.toBeNull();
      });

      it("a reply threads with its parent and rejects parents outside the wedding (step 5)", async () => {
        const root = await sendNewEmail(planner, weddingId, form, {
          ...deps(),
          getMessageId: async () =>
            `<test-root-${crypto.randomUUID()}@mail.togetherwed.com>`,
        });
        expect(root.ok).toBe(true);
        const rootId = root.ok ? root.emailId! : "";
        const reply = await sendReplyEmail(
          couple,
          weddingId,
          rootId,
          { ...form, subject: "Re: DB test: June 12", message: "Follow-up" },
          deps(),
        );
        expect(reply).toMatchObject({ ok: true });
        const replyId = reply.ok ? reply.emailId! : "";

        const rootRow = await getEmail(helper, rootId);
        const thread = await getEmailThread(helper, weddingId, rootRow);
        expect(thread.map((m) => m.id)).toEqual([rootId, replyId]);

        // Cross-wedding or missing thread_id / in_reply_to_email_id is rejected by RLS.
        const coupleId = (await getMyMembership(couple, weddingId))!.user_id;
        const { error } = await couple.from("emails").insert({
          wedding_id: weddingId,
          from_address: "x@mail.togetherwed.com",
          to_address: "new-email-test@example.com",
          subject: "DB test: bad parent",
          direction: "sent",
          sent_by: coupleId,
          in_reply_to_email_id: crypto.randomUUID(),
          thread_id: crypto.randomUUID(),
        });
        expect(error).not.toBeNull();
        await cleanUp();
      });
    });

    describe("couple", () => {
      it("gets dashboard data", async () => {
        const summary = await getBudgetSummary(couple, weddingId);
        expect(summary.budgetTotal).toBe(30000);
        const calendar = await getCalendarItems(couple, weddingId);
        expect(new Set(calendar.map((i) => i.kind))).toEqual(
          new Set(["task", "event", "payment"]),
        );
        expect((await getIdeaBoards(couple, weddingId)).length).toBe(3);
      });

      it("can upload and read idea photos", async () => {
        const file = new File(["x"], "pic.png", { type: "image/png" });
        const path = await uploadIdeaPhoto(couple, weddingId, file);
        expect(path.startsWith(`${weddingId}/`)).toBe(true);
        const { error } = await couple.storage
          .from(IDEA_PHOTOS_BUCKET)
          .remove([path]);
        expect(error).toBeNull();
      });

      it("can add, replace and remove the couple's photo", async () => {
        const png = () => new File(["x"], "us.png", { type: "image/png" });
        const first = await setCouplePhoto(couple, weddingId, png());
        expect(await getCouplePhotoUrl(couple, first)).toMatch(/^https:/);
        const second = await setCouplePhoto(couple, weddingId, png());
        const exists = async (path: string) =>
          (
            await couple.storage
              .from(IDEA_PHOTOS_BUCKET)
              .list(weddingId, { search: path.split("/").pop() })
          ).data?.length === 1;
        expect(await exists(first.photo_path!)).toBe(false);
        expect(await exists(second.photo_path!)).toBe(true);

        await expect(removeCouplePhoto(helper, weddingId)).rejects.toThrow();
        await removeCouplePhoto(couple, weddingId);
        expect((await getWedding(couple, weddingId)).photo_path).toBeNull();
        expect(await exists(second.photo_path!)).toBe(false);
      });

      it("can change a helper to planner and back", async () => {
        const helperMember = (await getMembers(couple, weddingId)).find(
          (m) => m.role === "helper",
        )!;
        expect(
          (await updateMember(couple, helperMember.id, { role: "planner" }))
            .role,
        ).toBe("planner");
        expect(
          (await updateMember(couple, helperMember.id, { role: "helper" }))
            .role,
        ).toBe("helper");
      });
    });

    describe("invite flow", () => {
      it("lets a new person preview, join with the invite's role, and leave", async () => {
        const invite = await createInvite(couple, weddingId, "helper");
        const preview = await getInvitePreview(newClient(), invite.token);
        expect(preview).toMatchObject({
          partner1Name: "Maya",
          role: "helper",
          expired: false,
        });

        expect(await acceptInvite(outsider, invite.token, "Guest Helper")).toBe(
          weddingId,
        );
        expect(await acceptInvite(outsider, invite.token)).toBe(weddingId);
        const me = (await getMyMembership(outsider, weddingId))!;
        expect(me).toMatchObject({
          role: "helper",
          display_name: "Guest Helper",
        });

        await removeMember(outsider, me.id);
        expect(await getMyMembership(outsider, weddingId)).toBeNull();
        await deleteInvite(couple, invite.id);
      });

      it("only lets the invited email accept, and only once", async () => {
        const invite = await createInvite(couple, weddingId, "helper", {
          email: ` ${OUTSIDER.toUpperCase()} `,
        });
        expect(invite.email).toBe(OUTSIDER);
        expect(await getInvitePreview(newClient(), invite.token)).toMatchObject(
          { email: OUTSIDER, accepted: false },
        );

        const forHelper = await createInvite(couple, weddingId, "planner", {
          email: "someone-else@demo.wedding",
        });
        await expect(acceptInvite(outsider, forHelper.token)).rejects.toThrow(
          /sent to someone-else@demo.wedding/,
        );
        await deleteInvite(couple, forHelper.id);

        expect(await acceptInvite(outsider, invite.token)).toBe(weddingId);
        expect(await acceptInvite(outsider, invite.token)).toBe(weddingId);
        expect(await getInvitePreview(newClient(), invite.token)).toMatchObject(
          { accepted: true },
        );
        await expect(acceptInvite(helper, invite.token)).rejects.toThrow(
          /already been used/,
        );
        expect(
          (await listInvites(couple, weddingId)).some(
            (i) => i.id === invite.id,
          ),
        ).toBe(false);

        const me = (await getMyMembership(outsider, weddingId))!;
        await removeMember(couple, me.id);
        await deleteInvite(couple, invite.id);
      });

      it("rejects unknown and expired invites", async () => {
        expect(
          await getInvitePreview(newClient(), crypto.randomUUID()),
        ).toBeNull();
        await expect(
          acceptInvite(outsider, crypto.randomUUID()),
        ).rejects.toThrow(/not valid/);
        const expired = await createInvite(couple, weddingId, "helper", {
          expiresInDays: -1,
        });
        await expect(acceptInvite(outsider, expired.token)).rejects.toThrow(
          /expired/,
        );
        await deleteInvite(couple, expired.id);
      });
    });

    describe("a wedding someone else set up (spec 002 row 6b)", () => {
      it("makes the creator a planner, who can invite the couple until one joins", async () => {
        const created = await createWedding(planner, {
          partner1Name: "Test Partner",
          displayName: "Test Planner",
          role: "planner",
        });
        try {
          expect(await getMyMembership(planner, created.id)).toMatchObject({
            role: "planner",
            display_name: "Test Planner",
          });

          const coupleInvite = await createInvite(
            planner,
            created.id,
            "couple",
          );
          expect(await acceptInvite(outsider, coupleInvite.token)).toBe(
            created.id,
          );
          expect(await getMyMembership(outsider, created.id)).toMatchObject({
            role: "couple",
          });

          // A couple exists now: inviting as couple is theirs alone again.
          await expect(
            createInvite(planner, created.id, "couple"),
          ).rejects.toThrow();
          const extra = await createInvite(outsider, created.id, "couple");
          await deleteInvite(outsider, extra.id);
        } finally {
          await admin.from("weddings").delete().eq("id", created.id);
        }
      });

      it("refuses a helper as the creator's role", async () => {
        await expect(
          planner.rpc("create_wedding", {
            _partner1_name: "Test Partner",
            _role: "helper",
          }),
        ).resolves.toMatchObject({ error: expect.anything() });
      });
    });

    describe("custom checklist (spec 003)", () => {
      it("starts a new wedding empty, adds picked suggestions once, with due dates", async () => {
        const created = await createWedding(planner, {
          partner1Name: "Test Partner",
          weddingDate: "2030-06-01",
          role: "planner",
        });
        try {
          expect(await getTasks(planner, created.id)).toHaveLength(0);

          const templates = (await getChecklistTemplates(planner)).slice(0, 2);
          const ids = templates.map((t) => t.id);
          const added = await addTemplateTasks(planner, created.id, ids);
          expect(added.map((t) => t.template_id).sort()).toEqual(
            [...ids].sort(),
          );
          expect(added.every((t) => t.due_date !== null)).toBe(true);

          // Picking the same ones again adds nothing.
          expect(await addTemplateTasks(planner, created.id, ids)).toHaveLength(
            0,
          );
          expect(await getTasks(planner, created.id)).toHaveLength(2);
        } finally {
          await admin.from("weddings").delete().eq("id", created.id);
        }
      });

      it("dates past suggestions on the viewer's today, within a day of the database's", async () => {
        const day = (offset: number) =>
          new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
        // A wedding next week: every year-out suggestion is already past.
        const created = await createWedding(planner, {
          partner1Name: "Test Partner",
          weddingDate: day(7),
          role: "planner",
        });
        try {
          const [a, b] = (await getChecklistTemplates(planner)).filter(
            (t) => Number(t.months_before) >= 12,
          );
          const [yesterday] = await addTemplateTasks(
            planner,
            created.id,
            [a.id],
            day(-1),
          );
          expect(yesterday.due_date).toBe(day(-1));
          // A date far from the database's is ignored.
          const [ignored] = await addTemplateTasks(
            planner,
            created.id,
            [b.id],
            "2001-01-01",
          );
          expect(ignored.due_date).toBe(day(0));
        } finally {
          await admin.from("weddings").delete().eq("id", created.id);
        }
      });

      it("won't let a helper or an outsider add suggestions", async () => {
        const [first] = await getChecklistTemplates(helper);
        await expect(
          addTemplateTasks(helper, weddingId, [first.id]),
        ).rejects.toThrow();
        await expect(
          addTemplateTasks(outsider, weddingId, [first.id]),
        ).rejects.toThrow();
      });
    });

    describe("email notifications (spec 008)", () => {
      it("lets a helper toggle only their own preference and blocks direct updates to last_digest_sent_at", async () => {
        expect(await setEmailNotifications(helper, weddingId, false)).toBe(
          false,
        );
        expect(
          (await getMyMembership(helper, weddingId))?.email_notifications,
        ).toBe(false);
        expect(await setEmailNotifications(helper, weddingId, true)).toBe(true);
        expect(
          (await getMyMembership(helper, weddingId))?.email_notifications,
        ).toBe(true);

        await expect(
          setEmailNotifications(outsider, weddingId, false),
        ).rejects.toThrow();

        const coupleRow = await getMyMembership(couple, weddingId);
        const { error } = await couple
          .from("members")
          .update({ last_digest_sent_at: new Date().toISOString() })
          .eq("id", coupleRow!.id);
        expect(error).not.toBeNull();
      });
    });
  },
);
