import { describe, expect, it } from "vitest";
import { buildUsageReport, formatUsageReport } from "@/lib/usage-report";

const weddings = [
  { id: "w1", partner1_name: "Ana", partner2_name: "Ben" },
  { id: "w2", partner1_name: "Test Alex", partner2_name: "Test Riley" },
];
const users = [
  { id: "u1", email: "ana@example.com", created_at: "2026-12-01T17:00:00Z" },
  { id: "u2", email: "sam@example.com", created_at: "2026-12-01T18:00:00Z" },
  { id: "u3", email: "qa@example.com", created_at: "2026-11-01T18:00:00Z" },
  {
    id: "u4",
    email: "couple@demo.wedding",
    created_at: "2026-11-01T18:00:00Z",
  },
];
const members = [
  { user_id: "u1", wedding_id: "w1", role: "couple", display_name: "Ana" },
  { user_id: "u2", wedding_id: "w1", role: "helper", display_name: "Sam" },
  { user_id: "u3", wedding_id: "w2", role: "couple", display_name: "QA" },
  { user_id: "u4", wedding_id: "w1", role: "planner", display_name: "Demo" },
];
const visit = (
  user_id: string,
  started_at: string,
  time_zone: string | null = "America/Denver",
) => ({
  user_id,
  wedding_id: "w1",
  started_at,
  last_seen_at: started_at,
  page_views: 3,
  time_zone,
});

describe("buildUsageReport", () => {
  it("counts a visit on a later local day as coming back", () => {
    const rows = buildUsageReport({
      users,
      members,
      weddings,
      visits: [
        visit("u1", "2026-12-01T17:05:00Z"),
        visit("u1", "2026-12-02T16:00:00Z"),
      ],
      edits: [{ actor_id: "u1", wedding_id: "w1" }],
    });
    const ana = rows.find((r) => r.name === "Ana")!;
    expect(ana).toMatchObject({
      visits: 2,
      daysActive: 2,
      pageViews: 6,
      edits: 1,
      cameBack: true,
      signedUp: "2026-12-01",
    });
  });

  it("uses the visitor's time zone, not UTC, to decide the day", () => {
    // Signed up 10am Denver; came back 8pm Denver the same day, which is the next day in UTC.
    const rows = buildUsageReport({
      users,
      members,
      weddings,
      visits: [visit("u2", "2026-12-02T03:00:00Z")],
      edits: [],
    });
    expect(rows.find((r) => r.name === "Sam")!.cameBack).toBe(false);
  });

  it("leaves out demo and test accounts unless asked", () => {
    const names = (all: boolean) =>
      buildUsageReport({ users, members, weddings, visits: [], edits: [], all })
        .map((r) => r.name)
        .sort();
    expect(names(false)).toEqual(["Ana", "Sam"]);
    expect(names(true)).toEqual(["Ana", "Demo", "QA", "Sam"]);
  });

  it("can limit the report to recent sign-ups", () => {
    const rows = buildUsageReport({
      users: [
        ...users,
        {
          id: "u5",
          email: "old@example.com",
          created_at: "2026-11-01T18:00:00Z",
        },
      ],
      members: [
        ...members,
        {
          user_id: "u5",
          wedding_id: "w1",
          role: "helper",
          display_name: "Old",
        },
      ],
      weddings,
      visits: [],
      edits: [],
      since: "2026-12-01",
    });
    expect(rows.map((r) => r.name).sort()).toEqual(["Ana", "Sam"]);
  });

  it("shows lessons finished out of the role's total", () => {
    const rows = buildUsageReport({
      users,
      members,
      weddings,
      visits: [],
      edits: [],
      lessons: [{ user_id: "u1", wedding_id: "w1", done: ["invite"] }],
      lessonTotals: { couple: 2, helper: 2 },
    });
    expect(rows.find((r) => r.name === "Ana")!.lessons).toBe("1/2");
    expect(rows.find((r) => r.name === "Sam")!.lessons).toBe("0/2");
  });

  it("shows people who never visited", () => {
    const rows = buildUsageReport({
      users,
      members,
      weddings,
      visits: [],
      edits: [],
    });
    expect(rows[0]).toMatchObject({
      visits: 0,
      lastSeen: null,
      cameBack: false,
    });
    expect(formatUsageReport(rows)).toContain("0 of 2 pilot people came back");
  });
});
