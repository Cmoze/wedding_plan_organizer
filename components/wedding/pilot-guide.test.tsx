import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("@/app/actions", () => ({
  signOutAction: vi.fn(),
}));

import {
  PilotGuideDrawerContent,
  PilotGuideHomeCard,
} from "@/components/wedding/pilot-guide";
import { WorkspaceShell } from "@/components/workspace-shell";
import type { PilotGuideViewer } from "@/lib/pilot-guide-state";

const coupleViewer: PilotGuideViewer = {
  weddingId: "w-alex-riley",
  userId: "u-alex",
  role: "couple",
  inboxAddress: "alex-riley@mail.togetherwed.com",
};

const plannerViewer: PilotGuideViewer = {
  weddingId: "w-alex-riley",
  userId: "u-planner",
  role: "planner",
  inboxAddress: null,
};

const helperViewer: PilotGuideViewer = {
  weddingId: "w-alex-riley",
  userId: "u-helper",
  role: "helper",
  inboxAddress: null,
};

describe("Pilot Guide UI components (AC3, AC6–AC12, AC14, AC15)", () => {
  it("renders zero Pilot Guide markup in WorkspaceShell when pilotGuide is null (AC3)", () => {
    const html = renderToStaticMarkup(
      <WorkspaceShell
        activeSection="home"
        tour
        pilotGuide={null}
        account={{ weddingTitle: "Alex & Riley", userName: "Alex" }}
      >
        <div>Body</div>
      </WorkspaceShell>,
    );
    expect(html).not.toContain("Pilot guide");
    expect(html).not.toContain("pilot-guide-drawer");
    expect(html).toContain("Quick tour");
  });

  it("renders Pilot guide header button across sections with aria-expanded and 44px target (AC6, AC15)", () => {
    const html = renderToStaticMarkup(
      <WorkspaceShell
        activeSection="inbox"
        tour={false}
        pilotGuide={coupleViewer}
        account={{ weddingTitle: "Alex & Riley", userName: "Alex" }}
      >
        <div>Inbox</div>
      </WorkspaceShell>,
    );
    expect(html).toContain("Pilot guide");
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-controls="pilot-guide-drawer"');
    expect(html).toContain('aria-label="Open pilot guide"');
    expect(html).toContain("h-11 min-w-11");
    expect(html).not.toContain("Quick tour");
  });

  it("renders role-specific Home card for couple vs helper (AC7–AC10)", () => {
    const coupleHtml = renderToStaticMarkup(
      <PilotGuideHomeCard pilotGuide={coupleViewer} />,
    );
    expect(coupleHtml).toContain("Welcome to the pilot");
    expect(coupleHtml).toContain("Three things to try this week");
    expect(coupleHtml).toContain("0 of 5 tried");
    expect(coupleHtml).toContain("Open full pilot guide");
    expect(coupleHtml).toContain("Go to Team");
    expect(coupleHtml).toContain('href="/?section=team"');
    expect(coupleHtml).toContain("Hide card (keep in header)");
    expect(coupleHtml).toContain("@mail.togetherwed.com");

    const helperHtml = renderToStaticMarkup(
      <PilotGuideHomeCard pilotGuide={helperViewer} />,
    );
    expect(helperHtml).toContain("0 of 3 tried");
    expect(helperHtml).toContain("Go to Tasks");
    expect(helperHtml).toContain('href="/?section=tasks&amp;show=mine"');
    expect(helperHtml).toContain("See your tasks");
  });

  it("renders Couple/Planner drawer with spam heads-up, real inbox address, 5 items, Good to know, and feedback (AC8, AC10, AC11, AC14)", () => {
    const html = renderToStaticMarkup(
      <PilotGuideDrawerContent
        pilotGuide={coupleViewer}
        checkedIds={["c2"]}
        onToggleItem={() => {}}
        onClose={() => {}}
      />,
    );
    expect(html).toContain('id="pilot-guide-drawer-title"');
    expect(html).toContain("Heads-up on invite emails");
    expect(html).toContain("Copy link");
    expect(html).toContain("What to try during the pilot");
    expect(html).toContain("Couple:");
    expect(html).toContain("Planner:");
    expect(html).toContain("Helper:");
    expect(html).toContain("same email");
    expect(html).toMatch(
      /<code[^>]*>alex-riley@mail\.togetherwed\.com<\/code>/,
    );
    expect(html).toContain("A family or group");
    expect(html).toContain("Open Team →");
    expect(html).toContain("Open Ask Piper →");
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain("line-through");
    expect(html).toContain("Good to know");
    expect(html).toContain("Team → Email notifications");
    expect(html).toContain("Forgot password?");
    expect(html).toContain(
      "During the pilot, Together records when you visit and which sections you open (not what you type)",
    );
    expect(html).toContain("How to share feedback");
    expect(html).toContain(
      "would you reply to vendors from Together’s Inbox, or from your personal email?",
    );
  });

  it("falls back cleanly when INBOUND_EMAIL_DOMAIN is unset for planner (AC10)", () => {
    const html = renderToStaticMarkup(
      <PilotGuideDrawerContent
        pilotGuide={plannerViewer}
        checkedIds={[]}
        onToggleItem={() => {}}
        onClose={() => {}}
      />,
    );
    expect(html).toContain("Heads-up on invite emails");
    expect(html).toContain("your wedding Inbox address on the Inbox page");
    expect(html).not.toContain("maya-jordan@mail.togetherwed.com");
    expect(html).not.toContain("null");
    expect(html).not.toContain("undefined");
  });

  it("renders Helper drawer without spam callout and with 3 helper items (AC9, AC11)", () => {
    const html = renderToStaticMarkup(
      <PilotGuideDrawerContent
        pilotGuide={helperViewer}
        checkedIds={[]}
        onToggleItem={() => {}}
        onClose={() => {}}
      />,
    );
    expect(html).not.toContain("Heads-up on invite emails");
    expect(html).toContain("Your quick guide as a helper");
    expect(html).toContain("1. Find tasks assigned to you");
    expect(html).toContain("Open Assigned to me →");
    expect(html).toContain("2. Ask Piper before texting the couple");
    expect(html).toContain("3. Share ideas and check the calendar");
    expect(html).toContain("Good to know");
    expect(html).toContain("How to share feedback");
  });
});
