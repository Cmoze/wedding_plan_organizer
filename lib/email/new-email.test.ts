import { describe, expect, it } from "vitest";
import {
  checkNewEmail,
  MESSAGE_MAX,
  NEW_EMAIL_MESSAGES,
  newEmail,
  SUBJECT_MAX,
} from "@/lib/email/new-email";

const domains = ["mail.togetherwed.com", "jorauthook.resend.app"];
const good = {
  to: "hello@bloomflorals.example.com",
  subject: "June 12",
  message: "Hi,\n\nDo you have June 12 open?",
};

describe("checkNewEmail (spec 004, N2 and N4)", () => {
  it("accepts a good form, lowercasing and trimming the address", () => {
    expect(
      checkNewEmail(
        { ...good, to: "  Hello@BloomFlorals.example.com " },
        domains,
      ),
    ).toEqual({ email: { ...good } });
  });

  it("refuses an empty, broken or wedding-inbox address", () => {
    expect(checkNewEmail({ ...good, to: " " }, domains)).toEqual({
      error: "toEmpty",
    });
    expect(checkNewEmail({ ...good, to: "not-an-email" }, domains)).toEqual({
      error: "toInvalid",
    });
    for (const to of [
      "maya-jordan@mail.togetherwed.com",
      "Maya-Jordan@JORAUTHOOK.resend.app",
    ])
      expect(checkNewEmail({ ...good, to }, domains)).toEqual({
        error: "toInbox",
      });
  });

  it("requires a subject and a message, within their limits", () => {
    expect(checkNewEmail({ ...good, subject: "  " }, domains)).toEqual({
      error: "subjectEmpty",
    });
    expect(
      checkNewEmail({ ...good, subject: "x".repeat(SUBJECT_MAX + 1) }, domains),
    ).toEqual({ error: "subjectLong" });
    expect(checkNewEmail({ ...good, message: "\n \n" }, domains)).toEqual({
      error: "messageEmpty",
    });
    expect(
      checkNewEmail({ ...good, message: "x".repeat(MESSAGE_MAX + 1) }, domains),
    ).toEqual({ error: "messageLong" });
  });

  it("puts a subject on one line and keeps the message's line breaks", () => {
    const result = checkNewEmail(
      { ...good, subject: "June\n12", message: "One\r\nTwo\r\n\r\nThree" },
      domains,
    );
    expect(result).toEqual({
      email: { ...good, subject: "June 12", message: "One\nTwo\n\nThree" },
    });
  });

  it("has a message for every reason a send can be refused", () => {
    for (const key of [
      "toEmpty",
      "toInvalid",
      "toInbox",
      "subjectEmpty",
      "subjectLong",
      "messageEmpty",
      "messageLong",
      "bounced",
      "cap",
      "paused",
      "senderPaused",
      "failed",
      "notAllowed",
    ] as const)
      expect(NEW_EMAIL_MESSAGES[key]).toMatch(/\.$/);
  });
});

describe("newEmail (spec 004, N3)", () => {
  it("sends the message as plain text and simple, escaped HTML paragraphs", () => {
    const email = newEmail({
      subject: "Tom & Jerry's <date>",
      message: "Hi <b>there</b>,\nline two\n\nNew paragraph & more",
    });
    expect(email.subject).toBe("Tom & Jerry's <date>");
    expect(email.text).toBe(
      "Hi <b>there</b>,\nline two\n\nNew paragraph & more",
    );
    expect(email.html).toContain("<!doctype html>");
    expect(email.html).toContain(
      "<title>Tom &amp; Jerry&#39;s &lt;date&gt;</title>",
    );
    expect(email.html).toContain(
      "<p>Hi &lt;b&gt;there&lt;/b&gt;,<br>line two</p>\n<p>New paragraph &amp; more</p>",
    );
    expect(email.html).not.toMatch(/<img|<style|<script|<a /i);
  });
});
