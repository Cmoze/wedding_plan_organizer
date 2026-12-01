import { describe, expect, it } from "vitest";
import {
  inviteEmail,
  inviterLabel,
  type InviteEmailInput,
} from "@/lib/email/invite-email";

const base: InviteEmailInput = {
  title: "Maya & Jordan",
  inviter: { name: "Jordan", role: "couple" },
  role: "helper",
  url: "https://togetherwedding.vercel.app/invite/3f6c0000-0000-4000-8000-000000000000",
  to: "aunt.linda@example.com",
  expiresAt: "2026-12-14T15:00:00.000Z",
};

describe("inviteEmail", () => {
  it("writes the helper invite from the design word for word", () => {
    const email = inviteEmail(base);
    expect(email.subject).toBe(
      "You're invited to help plan Maya & Jordan's wedding",
    );
    expect(email.text).toBe(
      [
        "Hi,",
        "",
        "Jordan invited you to help plan Maya & Jordan's wedding on Together, a wedding planning app.",
        "",
        "As a helper, you can add ideas and photos, comment, and update tasks assigned to you.",
        "",
        "Join here:",
        base.url,
        "",
        "Sign up or log in with aunt.linda@example.com, the address this email came to, so the invite works.",
        "",
        "The link works until Mon, Dec 14, 2026.",
        "",
        "Not expecting this? You can ignore it, or reply to this email to ask Maya & Jordan.",
      ].join("\n"),
    );
  });

  it("says what a planner can do", () => {
    expect(inviteEmail({ ...base, role: "planner" }).text).toContain(
      "As a planner, you can add and change everything: tasks, budget, calendar, ideas and invites.",
    );
  });

  it("writes the couple invite", () => {
    const email = inviteEmail({
      ...base,
      role: "couple",
      inviter: { name: "Priya", role: "planner" },
    });
    expect(email.subject).toBe(
      "Your wedding plan for Maya & Jordan is ready on Together",
    );
    expect(email.text).toContain(
      "Priya, your planner set up your wedding plan for Maya & Jordan on Together, a wedding planning app, and invited you to join.",
    );
    expect(email.text).toContain(
      "You'll have full control, including who is on the team.",
    );
    expect(email.text).toContain(
      "Not expecting this? You can ignore it, or reply to this email to ask about it.",
    );
  });

  it("has HTML with the same words, the full link as its text, no images", () => {
    const { html } = inviteEmail(base);
    expect(html).toContain(`<a href="${base.url}">${base.url}</a>`);
    expect(html).toContain("<p>Hi,</p>");
    expect(html).toContain("Maya &amp; Jordan&#39;s wedding");
    expect(html).not.toMatch(/<img|style=|<button/i);
  });

  it("sends the HTML as a complete document titled with the subject (B1)", () => {
    const { html, subject } = inviteEmail(base);
    expect(html).toMatch(
      /^<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>You&#39;re invited to help plan Maya &amp; Jordan&#39;s wedding<\/title>\n<\/head>\n<body>\n<p>Hi,<\/p>/,
    );
    expect(html.endsWith("</body>\n</html>")).toBe(true);
    expect(subject).toBe("You're invited to help plan Maya & Jordan's wedding");
    // Still no styling, images or scripts.
    expect(html).not.toMatch(/<style|style=|<img|<script/i);
  });

  it("escapes names in the HTML", () => {
    const { html, text } = inviteEmail({
      ...base,
      title: 'Sam "Sammy" & <b>Lee</b>',
      inviter: { name: "<script>x</script>", role: "couple" },
    });
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<b>");
    expect(html).toContain(
      "<title>You&#39;re invited to help plan Sam &quot;Sammy&quot; &amp; &lt;b&gt;Lee&lt;/b&gt;&#39;s wedding</title>",
    );
    expect(html).toContain("&lt;script&gt;x&lt;/script&gt;");
    expect(html).toContain(
      "Sam &quot;Sammy&quot; &amp; &lt;b&gt;Lee&lt;/b&gt;",
    );
    // Plain text keeps names as typed.
    expect(text).toContain('Sam "Sammy" & <b>Lee</b>');
  });
});

describe("inviterLabel", () => {
  const label = (
    name: string | null,
    inviterRole: InviteEmailInput["inviter"]["role"],
    role: InviteEmailInput["role"],
  ) => inviterLabel({ ...base, inviter: { name, role: inviterRole }, role });

  it("follows the design's table", () => {
    expect(label("Jordan", "couple", "helper")).toBe("Jordan");
    expect(label("Priya", "planner", "helper")).toBe(
      "Priya, Maya & Jordan's planner",
    );
    expect(label("Priya", "planner", "couple")).toBe("Priya, your planner");
    expect(label(null, "couple", "planner")).toBe("Maya & Jordan");
    expect(label(" ", "planner", "couple")).toBe("Your planner");
    expect(label(null, "planner", "helper")).toBe("Maya & Jordan's planner");
  });
});
