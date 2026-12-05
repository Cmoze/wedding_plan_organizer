import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  PILOT_GUIDE_CHANGE_EVENT,
  countPilotGuideDone,
  pilotGuideChecklistItems,
  pilotGuideDomainFromAddress,
  pilotGuideHomeTiles,
  pilotGuideItemIdsForRole,
  pilotGuideStorageKey,
  parsePilotGuideProgress,
  readPilotGuideProgress,
  sanitizePilotGuideProgress,
  togglePilotGuideItem,
  writePilotGuideProgress,
} from "@/lib/pilot-guide-state";

describe("pilot-guide-state (AC8–AC13, AC16)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("builds distinct localStorage keys per (weddingId, userId)", () => {
    const k1 = pilotGuideStorageKey("w1", "u1");
    const k2 = pilotGuideStorageKey("w1", "u2");
    const k3 = pilotGuideStorageKey("w2", "u1");
    expect(k1).toBe("together:pilot-guide:w1:u1");
    expect(new Set([k1, k2, k3]).size).toBe(3);
  });

  it("parses valid progress and ignores unknown, duplicate, or malformed values", () => {
    const valid = pilotGuideItemIdsForRole("couple");
    expect(parsePilotGuideProgress(null, valid)).toEqual({
      checked: [],
      homeCardHidden: false,
    });
    expect(parsePilotGuideProgress("{not-json", valid)).toEqual({
      checked: [],
      homeCardHidden: false,
    });
    expect(parsePilotGuideProgress("[]", valid)).toEqual({
      checked: [],
      homeCardHidden: false,
    });
    expect(
      parsePilotGuideProgress(
        JSON.stringify({
          checked: ["c1", "unknown", "c1", 42, "c3"],
          homeCardHidden: true,
        }),
        valid,
      ),
    ).toEqual({
      checked: ["c1", "c3"],
      homeCardHidden: true,
    });
  });

  it("reads and writes safely when localStorage is unavailable or throws", () => {
    const throwingStorage = {
      getItem() {
        throw new Error("SecurityError");
      },
      setItem() {
        throw new Error("QuotaExceededError");
      },
    };
    expect(
      readPilotGuideProgress("w1", "u1", "couple", throwingStorage),
    ).toEqual({
      checked: [],
      homeCardHidden: false,
    });
    expect(readPilotGuideProgress("w1", "u1", "couple", null)).toEqual({
      checked: [],
      homeCardHidden: false,
    });
    expect(() =>
      writePilotGuideProgress(
        "w1",
        "u1",
        { checked: ["c1"], homeCardHidden: true },
        throwingStorage,
      ),
    ).not.toThrow();
  });

  it("preserves in-memory progress and emits detail.progress when window.localStorage throws (B1)", () => {
    const dispatched: Array<{ type: string; detail: unknown }> = [];
    vi.stubGlobal("window", {
      localStorage: {
        getItem() {
          throw new Error("SecurityError");
        },
        setItem() {
          throw new Error("QuotaExceededError");
        },
      },
      dispatchEvent(event: CustomEvent) {
        dispatched.push({ type: event.type, detail: event.detail });
        return true;
      },
    });

    const next = { checked: ["c1", "c3"], homeCardHidden: true };
    writePilotGuideProgress("w-mem", "u-mem", next);

    expect(dispatched).toEqual([
      {
        type: PILOT_GUIDE_CHANGE_EVENT,
        detail: { weddingId: "w-mem", userId: "u-mem", progress: next },
      },
    ]);
    expect(readPilotGuideProgress("w-mem", "u-mem", "couple")).toEqual(next);
    expect(
      sanitizePilotGuideProgress(
        { checked: ["c1", "bogus", "c1"], homeCardHidden: "yes" },
        pilotGuideItemIdsForRole("couple"),
      ),
    ).toEqual({ checked: ["c1"], homeCardHidden: false });
  });

  it("isolates persisted state across weddings and users via storage", () => {
    const map = new Map<string, string>();
    const storage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
    };

    writePilotGuideProgress(
      "wedding-a",
      "user-1",
      { checked: ["c1", "c2"], homeCardHidden: true },
      storage,
    );

    expect(
      readPilotGuideProgress("wedding-a", "user-1", "couple", storage),
    ).toEqual({ checked: ["c1", "c2"], homeCardHidden: true });
    expect(
      readPilotGuideProgress("wedding-a", "user-2", "couple", storage),
    ).toEqual({ checked: [], homeCardHidden: false });
    expect(
      readPilotGuideProgress("wedding-b", "user-1", "couple", storage),
    ).toEqual({ checked: [], homeCardHidden: false });
  });

  it("toggles checklist items and computes role progress counts", () => {
    const valid = pilotGuideItemIdsForRole("helper");
    let state = { checked: [] as string[], homeCardHidden: false };
    state = togglePilotGuideItem(state, "h1", valid);
    state = togglePilotGuideItem(state, "c1", valid); // ignored for helper
    expect(state.checked).toEqual(["h1"]);
    expect(countPilotGuideDone(state, "helper")).toEqual({ done: 1, total: 3 });

    state = togglePilotGuideItem(state, "h1", valid);
    expect(state.checked).toEqual([]);
    expect(countPilotGuideDone(state, "helper")).toEqual({ done: 0, total: 3 });
    expect(
      countPilotGuideDone(
        { checked: ["c1", "c4"], homeCardHidden: false },
        "planner",
      ),
    ).toEqual({
      done: 2,
      total: 5,
    });
  });

  it("formats wedding inbox domain or clean fallback for couple/planner home tiles", () => {
    expect(pilotGuideDomainFromAddress("alex-sam@mail.togetherwed.com")).toBe(
      "mail.togetherwed.com",
    );
    expect(pilotGuideDomainFromAddress(null)).toBeNull();

    const withDomain = pilotGuideHomeTiles(
      "couple",
      "alex-sam@mail.togetherwed.com",
    );
    expect(withDomain[2]?.body).toContain("@mail.togetherwed.com");

    const withoutDomain = pilotGuideHomeTiles("planner", null);
    expect(withoutDomain[2]?.body).toContain("your wedding Inbox address");
    expect(withoutDomain[2]?.body).not.toMatch(
      /null|undefined|maya-jordan@mail\.togetherwed\.com/,
    );
  });

  it("returns role-specific checklist items with expected navigation and Piper links", () => {
    const coupleItems = pilotGuideChecklistItems("couple");
    expect(coupleItems.map((i) => i.id)).toEqual([
      "c1",
      "c2",
      "c3",
      "c4",
      "c5",
    ]);
    expect(coupleItems[0]?.links).toEqual([
      {
        label: "Open Team →",
        action: { kind: "section", href: "/?section=team" },
      },
    ]);
    expect(coupleItems[3]?.links).toEqual([
      { label: "Open Ask Piper →", action: { kind: "piper" } },
    ]);

    const helperItems = pilotGuideChecklistItems("helper");
    expect(helperItems.map((i) => i.id)).toEqual(["h1", "h2", "h3"]);
    expect(helperItems[0]?.links).toEqual([
      {
        label: "Open Assigned to me →",
        action: { kind: "section", href: "/?section=tasks&show=mine" },
      },
    ]);
    expect(helperItems[1]?.links).toEqual([
      { label: "Open Ask Piper →", action: { kind: "piper" } },
    ]);
  });

  it("keeps lib/pilot-guide-state.ts strictly client-safe with no allowlist references", () => {
    const source = readFileSync(
      resolve(process.cwd(), "lib/pilot-guide-state.ts"),
      "utf8",
    );
    expect(source).not.toContain('import "server-only"');
    expect(source).not.toContain("PILOT_GUIDE_EMAILS");
    expect(source).not.toContain("PILOT_GUIDE_WEDDINGS");
  });
});
