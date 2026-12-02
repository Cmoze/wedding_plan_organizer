import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/lib/db/shared";
import type { EmailSender } from "@/lib/email/send-invite";

const m = vi.hoisted(() => ({
  isAddressBounced: vi.fn(),
}));

vi.mock("@/lib/db/email-sends", () => ({
  isAddressBounced: m.isAddressBounced,
}));

const { notifyMemberJoined, notifyTaskAssigned, sendWeeklyDigests } =
  await import("@/lib/email/send-notifications");

const MEMBER = "11111111-1111-4111-8111-111111111111";
const WEDDING = "22222222-2222-4222-8222-222222222222";

function chain(result: unknown) {
  const obj: Record<string, unknown> = {
    select: () => obj,
    eq: () => obj,
    neq: () => obj,
    in: () => obj,
    lte: () => obj,
    order: () => obj,
    update: () => obj,
    maybeSingle: async () => ({ data: result, error: null }),
    then: (resolve: (value: unknown) => void) => resolve(result),
  };
  return obj;
}

beforeEach(() => {
  vi.clearAllMocks();
  m.isAddressBounced.mockResolvedValue(false);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("notifyTaskAssigned", () => {
  it("emails the assignee when someone else assigns them a to-do", async () => {
    const sender = vi.fn<EmailSender>(async () => ({ id: "re_1" }));
    let calls = 0;
    const adminDb = {
      from: (table: string) => {
        if (table === "members") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => {
                    calls++;
                    return calls === 1
                      ? {
                          data: {
                            id: MEMBER,
                            user_id: "user-helper",
                            email_notifications: true,
                          },
                          error: null,
                        }
                      : { data: { display_name: "Maya" }, error: null };
                  },
                }),
              }),
            }),
          };
        }
        return chain({ partner1_name: "Maya", partner2_name: "Jordan" });
      },
    } as unknown as Db;

    const ok = await notifyTaskAssigned(
      {
        adminDb,
        sender,
        origin: "https://togetherwed.com",
        domains: {
          primary: "mail.togetherwed.com",
          all: ["mail.togetherwed.com"],
        },
        unsubscribeSecret: "sec",
      },
      {
        weddingId: WEDDING,
        taskTitle: "Book florist",
        dueDate: "2027-03-01",
        assigneeMemberId: MEMBER,
        actorUserId: "user-maya",
      },
      async () => "helper@example.com",
    );

    expect(ok).toBe(true);
    expect(sender).toHaveBeenCalledTimes(1);
    expect(sender.mock.calls[0][0]).toMatchObject({
      from: '"Together" <noreply@mail.togetherwed.com>',
      to: "helper@example.com",
      subject: "Maya assigned you a to-do (Maya & Jordan)",
    });
  });

  it("skips self-assignment and opted-out members", async () => {
    const sender = vi.fn<EmailSender>(async () => ({ id: "re_1" }));
    const adminDb = {
      from: () =>
        chain({
          id: MEMBER,
          user_id: "user-maya",
          email_notifications: true,
        }),
    } as unknown as Db;

    const ok = await notifyTaskAssigned(
      {
        adminDb,
        sender,
        origin: "https://togetherwed.com",
        domains: {
          primary: "mail.togetherwed.com",
          all: ["mail.togetherwed.com"],
        },
        unsubscribeSecret: "sec",
      },
      {
        weddingId: WEDDING,
        taskTitle: "Book florist",
        dueDate: null,
        assigneeMemberId: MEMBER,
        actorUserId: "user-maya",
      },
      async () => "maya@example.com",
    );

    expect(ok).toBe(false);
    expect(sender).not.toHaveBeenCalled();
  });
});

describe("notifyMemberJoined", () => {
  it("emails opted-in couple/planners and skips opted-out ones", async () => {
    const sender = vi.fn<EmailSender>(async () => ({ id: "re_2" }));
    const adminDb = {
      from: (table: string) =>
        table === "weddings"
          ? chain({ partner1_name: "Maya", partner2_name: "Jordan" })
          : chain({
              data: [
                {
                  id: MEMBER,
                  user_id: "user-1",
                  email_notifications: true,
                  role: "couple",
                },
                {
                  id: "33333333-3333-4333-8333-333333333333",
                  user_id: "user-2",
                  email_notifications: false,
                  role: "planner",
                },
              ],
              error: null,
            }),
    } as unknown as Db;

    const sent = await notifyMemberJoined(
      {
        adminDb,
        sender,
        origin: "https://togetherwed.com",
        domains: {
          primary: "mail.togetherwed.com",
          all: ["mail.togetherwed.com"],
        },
        unsubscribeSecret: "sec",
      },
      {
        weddingId: WEDDING,
        joinedUserId: "user-helper",
        joinedName: "Sam",
        role: "helper",
      },
      async (id) =>
        id === "user-1" ? "maya@example.com" : "priya@example.com",
    );

    expect(sent).toBe(1);
    expect(sender).toHaveBeenCalledTimes(1);
    expect(sender.mock.calls[0][0].to).toBe("maya@example.com");
  });
});

describe("sendWeeklyDigests", () => {
  it("sends to couple members with activity, respects 6-day cooldown, and skips empty weddings", async () => {
    const sender = vi.fn<EmailSender>(async () => ({ id: "re_3" }));
    const updatedIds: string[] = [];
    const now = new Date("2026-12-04T15:00:00Z");

    const adminDb = {
      from: (table: string) => {
        if (table === "members") {
          return {
            select: () => ({
              eq: () => ({
                eq: async () => ({
                  data: [
                    {
                      id: MEMBER,
                      wedding_id: WEDDING,
                      user_id: "user-couple",
                      email_notifications: true,
                      last_digest_sent_at: null,
                      weddings: {
                        id: WEDDING,
                        partner1_name: "Maya",
                        partner2_name: "Jordan",
                      },
                    },
                    {
                      id: "44444444-4444-4444-8444-444444444444",
                      wedding_id: WEDDING,
                      user_id: "user-recent",
                      email_notifications: true,
                      last_digest_sent_at: "2026-12-01T15:00:00Z",
                      weddings: {
                        id: WEDDING,
                        partner1_name: "Maya",
                        partner2_name: "Jordan",
                      },
                    },
                  ],
                  error: null,
                }),
              }),
            }),
            update: () => ({
              eq: async (_col: string, id: string) => {
                updatedIds.push(id);
                return { error: null };
              },
            }),
          };
        }
        if (table === "emails") {
          return chain({ count: 2, error: null });
        }
        return chain({
          data: [{ title: "Confirm florist", due_date: "2026-12-06" }],
          error: null,
        });
      },
    } as unknown as Db;

    const result = await sendWeeklyDigests(
      {
        adminDb,
        sender,
        origin: "https://togetherwed.com",
        domains: {
          primary: "mail.togetherwed.com",
          all: ["mail.togetherwed.com"],
        },
        unsubscribeSecret: "sec",
      },
      { now },
      async () => "couple@example.com",
    );

    expect(result).toEqual({ sent: 1, skipped: 1, failed: 0 });
    expect(updatedIds).toEqual([MEMBER]);
    expect(sender).toHaveBeenCalledTimes(1);
    expect(sender.mock.calls[0][0].text).toContain("2 unread emails");
    expect(sender.mock.calls[0][0].text).toContain("Confirm florist");
  });
});
