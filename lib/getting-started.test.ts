import { describe, expect, it } from "vitest";
import { lessonsFor, type LessonRole } from "@/lib/getting-started";

const ROLES: LessonRole[] = ["couple", "planner", "helper"];

describe("guided lessons (spec 006)", () => {
  it("gives the couple and planners Invite then Checklist, and helpers Mine then Piper", () => {
    expect(lessonsFor("couple").map((l) => l.id)).toEqual([
      "invite",
      "checklist",
    ]);
    expect(lessonsFor("planner").map((l) => l.id)).toEqual([
      "invite",
      "checklist",
    ]);
    expect(lessonsFor("helper").map((l) => l.id)).toEqual(["mine", "piper"]);
  });

  it("only points at data-tour hooks, and every step can finish", () => {
    for (const role of ROLES)
      for (const lesson of lessonsFor(role))
        for (const step of lesson.steps) {
          const targets = Array.isArray(step.target)
            ? step.target
            : [step.target];
          for (const t of targets)
            expect(t).toMatch(/^\[data-tour="[a-z-]+"\]/);
          // A step moves on by itself (until) or with its own button, never neither.
          expect(Boolean(step.until) || Boolean(step.button)).toBe(true);
        }
  });

  it("keeps lesson ids short enough for finishLessonAction", () => {
    for (const role of ROLES)
      for (const lesson of lessonsFor(role))
        expect(lesson.id).toMatch(/^[a-z-]{1,32}$/);
  });
});
