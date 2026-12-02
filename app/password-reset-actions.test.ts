import { beforeEach, describe, expect, it, vi } from "vitest";
import { DbError } from "@/lib/db/shared";

const m = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  updatePassword: vi.fn(),
  generateLink: vi.fn(),
  sendEmail: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  refresh: vi.fn(),
  revalidatePath: m.revalidatePath,
}));
vi.mock("next/navigation", () => ({ redirect: m.redirect }));
vi.mock("next/headers", () => ({
  cookies: vi.fn(),
  headers: async () => new Headers({ host: "localhost:3001" }),
}));
vi.mock("@/lib/db/supabase/server", () => ({
  createClient: async () => ({}),
}));
vi.mock("@/lib/db/supabase/admin", () => ({
  createAdminClient: () => ({
    auth: { admin: { generateLink: m.generateLink } },
  }),
}));
vi.mock("@/lib/time-zone-server", () => ({ viewerTimeZone: vi.fn() }));
vi.mock("@/lib/db/auth", () => ({
  getCurrentUser: m.getCurrentUser,
  signIn: vi.fn(),
  signOut: vi.fn(),
  signUp: vi.fn(),
  updatePassword: m.updatePassword,
}));
vi.mock("@/lib/email/resend", () => ({
  sendEmail: m.sendEmail,
  getSentEmailMessageId: vi.fn(),
}));

const { requestPasswordResetAction, updatePasswordAction } =
  await import("@/app/actions");

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [k, v] of Object.entries(values)) data.set(k, v);
  return data;
}

beforeEach(() => {
  vi.stubEnv("INBOUND_EMAIL_DOMAIN", "mail.togetherwed.com");
  vi.clearAllMocks();
});

describe("requestPasswordResetAction", () => {
  it("returns the same neutral confirmation whether or not the account exists", async () => {
    m.generateLink.mockResolvedValueOnce({
      data: { properties: null, user: null },
      error: { code: "user_not_found", status: 404, message: "Not found" },
    });
    expect(
      await requestPasswordResetAction(
        {},
        form({ email: "ghost@example.com" }),
      ),
    ).toEqual({
      message:
        "If there's an account for ghost@example.com, we sent a link to reset your password.",
    });
    expect(m.sendEmail).not.toHaveBeenCalled();

    m.generateLink.mockResolvedValueOnce({
      data: { properties: { hashed_token: "tok-1" }, user: {} },
      error: null,
    });
    m.sendEmail.mockResolvedValueOnce({ id: "resend-1" });
    expect(
      await requestPasswordResetAction({}, form({ email: "Real@Example.com" })),
    ).toEqual({
      message:
        "If there's an account for real@example.com, we sent a link to reset your password.",
    });
    expect(m.sendEmail).toHaveBeenCalledTimes(1);
  });

  it("rejects a wedding inbox address", async () => {
    expect(
      await requestPasswordResetAction(
        {},
        form({ email: "maya-jordan@mail.togetherwed.com" }),
      ),
    ).toEqual({
      error: "That's a wedding inbox address. Enter your account email.",
    });
    expect(m.generateLink).not.toHaveBeenCalled();
  });
});

describe("updatePasswordAction", () => {
  it("requires an active recovery session and at least 6 characters", async () => {
    m.getCurrentUser.mockResolvedValueOnce(null);
    expect(
      await updatePasswordAction({}, form({ password: "newpassword" })),
    ).toEqual({
      error: "Your reset link expired. Request a new one.",
    });

    m.getCurrentUser.mockResolvedValue({ id: "user-1", email: "a@b.com" });
    expect(await updatePasswordAction({}, form({ password: "123" }))).toEqual({
      error: "Use a password of at least 6 characters.",
    });
    expect(m.updatePassword).not.toHaveBeenCalled();
  });

  it("surfaces Supabase password errors cleanly", async () => {
    m.getCurrentUser.mockResolvedValue({ id: "user-1" });
    m.updatePassword.mockRejectedValueOnce(
      new DbError("New password should be different from the old password."),
    );
    expect(
      await updatePasswordAction({}, form({ password: "same-password" })),
    ).toEqual({
      error: "New password should be different from the old password.",
    });
  });

  it("updates the password, clears cached pages, and redirects back to an invite or home", async () => {
    m.getCurrentUser.mockResolvedValue({ id: "user-1" });
    m.updatePassword.mockResolvedValueOnce({});

    await expect(
      updatePasswordAction(
        {},
        form({
          password: "new-password",
          invite: "22222222-2222-4222-8222-222222222222",
        }),
      ),
    ).rejects.toThrow(
      "NEXT_REDIRECT:/invite/22222222-2222-4222-8222-222222222222",
    );

    expect(m.updatePassword).toHaveBeenCalledWith({}, "new-password");
    expect(m.revalidatePath).toHaveBeenCalledWith("/", "layout");

    m.updatePassword.mockResolvedValueOnce({});
    await expect(
      updatePasswordAction({}, form({ password: "new-password" })),
    ).rejects.toThrow("NEXT_REDIRECT:/");
  });
});
