import { describe, expect, it } from "vitest";
import {
  memberJoinedEmail,
  shouldNotifyAddress,
  signUnsubscribeToken,
  taskAssignedEmail,
  unsubscribeUrl,
  verifyUnsubscribeToken,
  weeklyDigestEmail,
} from "@/lib/email/notifications";

const MEMBER = "11111111-1111-4111-8111-111111111111";
const WEDDING = "22222222-2222-4222-8222-222222222222";

describe("shouldNotifyAddress", () => {
  it("allows real emails when opted in and skips demo/resend/opted-out", () => {
    expect(shouldNotifyAddress("maya@example.com", true)).toBe(true);
    expect(shouldNotifyAddress("maya@example.com", false)).toBe(false);
    expect(shouldNotifyAddress("couple@demo.wedding", true)).toBe(false);
    expect(shouldNotifyAddress("delivered@resend.dev", true)).toBe(false);
    expect(shouldNotifyAddress(null, true)).toBe(false);
  });
});

describe("unsubscribe tokens", () => {
  it("signs and verifies a member+wedding token and rejects tampering", () => {
    const token = signUnsubscribeToken(MEMBER, WEDDING, "secret-123");
    expect(verifyUnsubscribeToken(token, "secret-123")).toEqual({
      memberId: MEMBER,
      weddingId: WEDDING,
    });
    expect(verifyUnsubscribeToken(token, "wrong-secret")).toBeNull();
    expect(verifyUnsubscribeToken(`${token}x`, "secret-123")).toBeNull();
    expect(verifyUnsubscribeToken("bad-token", "secret-123")).toBeNull();

    const url = unsubscribeUrl(
      "https://togetherwed.com",
      MEMBER,
      WEDDING,
      "secret-123",
    );
    expect(url).toContain(
      "https://togetherwed.com/notifications/unsubscribe?token=",
    );
  });
});

describe("notification email templates", () => {
  it("builds taskAssignedEmail as a complete plain HTML document without images", () => {
    const mail = taskAssignedEmail({
      weddingTitle: "Maya & Jordan",
      taskTitle: "Book florist",
      dueDate: "2027-03-01",
      assignerName: "Maya",
      origin: "https://togetherwed.com",
      unsubscribeUrl:
        "https://togetherwed.com/notifications/unsubscribe?token=abc",
    });
    expect(mail.subject).toBe("Maya assigned you a to-do (Maya & Jordan)");
    expect(mail.text).toContain("Book florist");
    expect(mail.text).toContain("https://togetherwed.com/?section=tasks");
    expect(mail.text).toContain(
      "https://togetherwed.com/notifications/unsubscribe?token=abc",
    );
    expect(mail.html).toContain("<!doctype html>");
    expect(mail.html).not.toContain("<img");
  });

  it("builds memberJoinedEmail and weeklyDigestEmail with previews", () => {
    const joined = memberJoinedEmail({
      weddingTitle: "Maya & Jordan",
      memberName: "Sam",
      role: "helper",
      origin: "https://togetherwed.com",
    });
    expect(joined.subject).toBe("Sam joined Maya & Jordan's wedding");
    expect(joined.text).toContain("https://togetherwed.com/?section=team");

    const digest = weeklyDigestEmail({
      weddingTitle: "Maya & Jordan",
      unreadEmails: 2,
      overdueTasks: [{ title: "Pay deposit" }],
      upcomingTasks: [
        { title: "A" },
        { title: "B" },
        { title: "C" },
        { title: "D" },
      ],
      origin: "https://togetherwed.com",
    });
    expect(digest.subject).toBe("This week for Maya & Jordan");
    expect(digest.text).toContain("2 unread emails in your wedding Inbox");
    expect(digest.text).toContain("1 overdue to-do: Pay deposit");
    expect(digest.text).toContain("4 to-dos due this week: A, B, C (+1 more)");
  });
});
