import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  getMyMembership: vi.fn(),
  getMembers: vi.fn(),
  isAddressBounced: vi.fn(),
  createInvite: vi.fn(),
  sendInviteEmail: vi.fn(),
  sendEmail: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: vi.fn(),
  headers: async () => new Headers({ host: "localhost:3001" }),
}));
vi.mock("@/lib/db/supabase/server", () => ({ createClient: async () => ({}) }));
vi.mock("@/lib/time-zone-server", () => ({ viewerTimeZone: vi.fn() }));
vi.mock("@/lib/db/auth", () => ({
  getCurrentUser: async () => ({ id: "user-1" }),
  signIn: vi.fn(),
  signOut: vi.fn(),
  signUp: vi.fn(),
}));
vi.mock("@/lib/db/weddings", async (original) => ({
  ...(await original<typeof import("@/lib/db/weddings")>()),
  getMyMembership: m.getMyMembership,
  getMembers: m.getMembers,
}));
vi.mock("@/lib/db/email-sends", () => ({
  isAddressBounced: m.isAddressBounced,
}));
vi.mock("@/lib/db/invites", async (original) => ({
  ...(await original<typeof import("@/lib/db/invites")>()),
  createInvite: m.createInvite,
}));
vi.mock("@/lib/email/send-invite", () => ({
  sendInviteEmail: m.sendInviteEmail,
}));
vi.mock("@/lib/email/resend", () => ({
  sendEmail: m.sendEmail,
  getSentEmailMessageId: vi.fn(),
}));

const { createInviteAction, sendInviteAgainAction } =
  await import("@/app/actions");
import { INVITE_MESSAGES } from "@/lib/email/invite-messages";

const WEDDING = "11111111-1111-4111-8111-111111111111";
const INVITE = "22222222-2222-4222-8222-222222222222";

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [k, v] of Object.entries(values)) data.set(k, v);
  return data;
}
const invite = (email: string, role = "helper") =>
  form({ weddingId: WEDDING, email, role });

beforeEach(() => {
  vi.stubEnv("INBOUND_EMAIL_DOMAIN", "mail.togetherwed.com");
  vi.stubEnv("INBOUND_EMAIL_OLD_DOMAINS", "jorauthook.resend.app");
  m.getMyMembership.mockResolvedValue({
    role: "planner",
    display_name: "Priya",
  });
  m.getMembers.mockResolvedValue([{ role: "couple" }, { role: "planner" }]);
  m.isAddressBounced.mockResolvedValue(false);
  m.createInvite.mockImplementation(async (_db, _w, role, { email }) => ({
    id: INVITE,
    token: "t",
    email,
    role,
    expires_at: "2026-12-14T15:00:00Z",
  }));
  m.sendInviteEmail.mockResolvedValue({ ok: true, sentAt: "now" });
});

afterEach(() => {
  vi.unstubAllEnvs();
  for (const mock of Object.values(m)) mock.mockReset();
});

describe("createInviteAction", () => {
  it("saves the invite, then emails it with links to this site", async () => {
    const state = await createInviteAction(
      {},
      invite(" Aunt.Linda@Example.com "),
    );
    expect(m.createInvite).toHaveBeenCalledWith({}, WEDDING, "helper", {
      email: "aunt.linda@example.com",
    });
    expect(m.sendInviteEmail).toHaveBeenCalledWith({}, INVITE, {
      sender: m.sendEmail,
      origin: "http://localhost:3001",
      domains: {
        primary: "mail.togetherwed.com",
        all: ["mail.togetherwed.com", "jorauthook.resend.app"],
      },
    });
    expect(state).toMatchObject({ sent: true });
    expect(state.invite?.email).toBe("aunt.linda@example.com");
  });

  it.each([
    ["", INVITE_MESSAGES.empty],
    ["linda@", INVITE_MESSAGES.invalid],
    ["maya-jordan@mail.togetherwed.com", INVITE_MESSAGES.inbox],
    ["maya-jordan@jorauthook.resend.app", INVITE_MESSAGES.inbox],
  ])(
    "refuses %j before saving and keeps what was typed",
    async (email, error) => {
      const state = await createInviteAction({}, invite(email, "planner"));
      expect(state).toEqual({ error, values: { email, role: "planner" } });
      expect(m.createInvite).not.toHaveBeenCalled();
      expect(m.sendInviteEmail).not.toHaveBeenCalled();
    },
  );

  it("refuses a helper before saving", async () => {
    m.getMyMembership.mockResolvedValue({ role: "helper" });
    const state = await createInviteAction({}, invite("a@example.com"));
    expect(state.error).toBe(INVITE_MESSAGES.notAllowed);
    expect(m.createInvite).not.toHaveBeenCalled();
  });

  it("refuses a planner's Couple invite when the wedding has a couple", async () => {
    const state = await createInviteAction(
      {},
      invite("a@example.com", "couple"),
    );
    expect(state.error).toBe(INVITE_MESSAGES.coupleNotAllowed);
    expect(m.createInvite).not.toHaveBeenCalled();
  });

  it("lets a planner invite the couple while there is none", async () => {
    m.getMembers.mockResolvedValue([{ role: "planner" }]);
    expect(
      (await createInviteAction({}, invite("a@example.com", "couple"))).sent,
    ).toBe(true);
  });

  it("refuses an address that bounced before, with nothing saved", async () => {
    m.isAddressBounced.mockResolvedValue(true);
    const state = await createInviteAction({}, invite("A@example.com"));
    expect(state.error).toBe(INVITE_MESSAGES.bouncedNew);
    expect(m.isAddressBounced).toHaveBeenCalledWith(
      {},
      WEDDING,
      "a@example.com",
    );
    expect(m.createInvite).not.toHaveBeenCalled();
  });

  it("keeps the invite and reports a failed send when there's no site URL", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const state = await createInviteAction({}, invite("a@example.com"));
    expect(state).toMatchObject({
      sent: false,
      notSent: INVITE_MESSAGES.failed,
    });
    expect(state.invite?.id).toBe(INVITE);
    expect(m.sendInviteEmail).not.toHaveBeenCalled();
  });

  it.each([
    ["failed", INVITE_MESSAGES.failed],
    ["cap", INVITE_MESSAGES.cap],
    ["paused", INVITE_MESSAGES.paused],
    ["senderPaused", INVITE_MESSAGES.senderPaused],
  ])("keeps the invite when the send is %s", async (reason, notSent) => {
    m.sendInviteEmail.mockResolvedValue({ ok: false, reason });
    const state = await createInviteAction({}, invite("a@example.com"));
    expect(state).toMatchObject({ sent: false, notSent });
    expect(state.invite?.id).toBe(INVITE);
  });
});

describe("sendInviteAgainAction", () => {
  it("says it was sent again", async () => {
    expect(await sendInviteAgainAction({}, form({ inviteId: INVITE }))).toEqual(
      {
        message: INVITE_MESSAGES.sentAgain,
      },
    );
  });

  it("flags a bounced address so the row can drop Send again", async () => {
    m.sendInviteEmail.mockResolvedValue({ ok: false, reason: "bounced" });
    expect(await sendInviteAgainAction({}, form({ inviteId: INVITE }))).toEqual(
      {
        error: INVITE_MESSAGES.bouncedAgain,
        bounced: true,
      },
    );
  });

  it("refuses a missing or malformed invite id without sending", async () => {
    expect(
      (await sendInviteAgainAction({}, form({ inviteId: "nope" }))).error,
    ).toBe(INVITE_MESSAGES.notAllowed);
    expect(m.sendInviteEmail).not.toHaveBeenCalled();
  });

  it("passes on who isn't allowed", async () => {
    m.sendInviteEmail.mockResolvedValue({ ok: false, reason: "notAllowed" });
    expect(
      (await sendInviteAgainAction({}, form({ inviteId: INVITE }))).error,
    ).toBe(INVITE_MESSAGES.notAllowed);
  });
});
