import type { MemberRole } from "@/lib/db/weddings";

/**
 * Client-safe Pilot Guide data, copy, and localStorage persistence helpers.
 * Never imports server-only modules or references `PILOT_GUIDE_*` allowlists.
 */

export type PilotGuideViewer = {
  weddingId: string;
  userId: string;
  role: MemberRole;
  /** Resolved server-side for couple/planner only; null when unset or helper. */
  inboxAddress: string | null;
};

export type PilotGuideProgress = {
  checked: string[];
  homeCardHidden: boolean;
};

export type PilotGuideTile = {
  title: string;
  body: string;
};

export type PilotGuideLinkAction =
  { kind: "section"; href: string } | { kind: "piper" };

export type PilotGuideChecklistLink = {
  label: string;
  action: PilotGuideLinkAction;
};

export type PilotGuideChecklistItem = {
  id: string;
  title: string;
  links?: readonly PilotGuideChecklistLink[];
};

export const PILOT_GUIDE_DRAWER_ID = "pilot-guide-drawer";
export const PILOT_GUIDE_DRAWER_TITLE_ID = "pilot-guide-drawer-title";
export const PILOT_GUIDE_CLOSE_BTN_ID = "pilot-guide-close-btn";

export const OPEN_PIPER_EVENT = "together:open-piper";
export const OPEN_PILOT_GUIDE_EVENT = "together:pilot-guide-open";
export const PILOT_GUIDE_DRAWER_STATE_EVENT =
  "together:pilot-guide-drawer-state";
export const PILOT_GUIDE_CHANGE_EVENT = "together:pilot-guide-change";

const DEFAULT_PROGRESS: PilotGuideProgress = {
  checked: [],
  homeCardHidden: false,
};

// In-memory fallback used only when browser `localStorage` is unavailable or throws.
const memoryFallback = new Map<string, PilotGuideProgress>();

const COUPLE_ITEM_IDS = ["c1", "c2", "c3", "c4", "c5"] as const;
const HELPER_ITEM_IDS = ["h1", "h2", "h3"] as const;

export function isCoupleOrPlanner(role: MemberRole): boolean {
  return role === "couple" || role === "planner";
}

export function pilotGuideStorageKey(
  weddingId: string,
  userId: string,
): string {
  return `together:pilot-guide:${weddingId}:${userId}`;
}

export function pilotGuideDomainFromAddress(
  inboxAddress: string | null,
): string | null {
  if (!inboxAddress) return null;
  const atIndex = inboxAddress.lastIndexOf("@");
  if (atIndex < 0) return null;
  const domain = inboxAddress.slice(atIndex + 1).trim();
  return domain || null;
}

export function pilotGuideItemIdsForRole(role: MemberRole): readonly string[] {
  return isCoupleOrPlanner(role) ? COUPLE_ITEM_IDS : HELPER_ITEM_IDS;
}

export function pilotGuideHomeTiles(
  role: MemberRole,
  inboxAddress: string | null,
): readonly PilotGuideTile[] {
  if (!isCoupleOrPlanner(role)) {
    return [
      {
        title: "See your tasks",
        body: "Open Tasks → Assigned to me (or My tasks on Home) and check one off.",
      },
      {
        title: "Ask Piper a question",
        body: "Tap Ask Piper in the corner instead of texting the couple for dates or details.",
      },
      {
        title: "Share ideas & notes",
        body: "Drop inspiration on Ideas or check the shared Calendar anytime.",
      },
    ];
  }

  const inboxDomain = pilotGuideDomainFromAddress(inboxAddress);
  return [
    {
      title: "Invite your team",
      body: "Add your partner or a helper on Team. If an invite hits Spam, use Copy link.",
    },
    {
      title: "Assign a to-do",
      body: "Give at least one task to someone helping so they see it under Assigned to me.",
    },
    {
      title: "Test your wedding Inbox",
      body: inboxDomain
        ? `Forward a vendor email to your @${inboxDomain} address and try Piper.`
        : "Forward a vendor email to your wedding Inbox address and try Piper.",
    },
  ];
}

export function pilotGuideChecklistItems(
  role: MemberRole,
): readonly PilotGuideChecklistItem[] {
  if (!isCoupleOrPlanner(role)) {
    return [
      {
        id: "h1",
        title: "1. Find tasks assigned to you",
        links: [
          {
            label: "Open Assigned to me →",
            action: { kind: "section", href: "/?section=tasks&show=mine" },
          },
        ],
      },
      {
        id: "h2",
        title: "2. Ask Piper before texting the couple",
        links: [{ label: "Open Ask Piper →", action: { kind: "piper" } }],
      },
      {
        id: "h3",
        title: "3. Share ideas and check the calendar",
      },
    ];
  }

  return [
    {
      id: "c1",
      title: "1. Invite your partner & at least one helper",
      links: [
        {
          label: "Open Team →",
          action: { kind: "section", href: "/?section=team" },
        },
      ],
    },
    {
      id: "c2",
      title: "2. Build a starter checklist & assign a task",
      links: [
        {
          label: "Open Tasks →",
          action: { kind: "section", href: "/?section=tasks" },
        },
      ],
    },
    {
      id: "c3",
      title: "3. Forward or send a vendor email in Inbox",
      links: [
        {
          label: "Open Inbox →",
          action: { kind: "section", href: "/?section=inbox" },
        },
      ],
    },
    {
      id: "c4",
      title: "4. Ask Piper a question about your plan",
      links: [{ label: "Open Ask Piper →", action: { kind: "piper" } }],
    },
    {
      id: "c5",
      title: "5. Try Guests, Budget, Calendar, Ideas, or Registry",
      links: [
        {
          label: "Open Guests →",
          action: { kind: "section", href: "/?section=guests" },
        },
        {
          label: "Open Budget →",
          action: { kind: "section", href: "/?section=budget" },
        },
      ],
    },
  ];
}

export function sanitizePilotGuideProgress(
  value: unknown,
  validIds: readonly string[],
): PilotGuideProgress {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return DEFAULT_PROGRESS;
  }
  const obj = value as { checked?: unknown; homeCardHidden?: unknown };
  const validSet = new Set(validIds);
  const seen = new Set<string>();
  const checked: string[] = [];
  if (Array.isArray(obj.checked)) {
    for (const item of obj.checked) {
      if (typeof item === "string" && validSet.has(item) && !seen.has(item)) {
        seen.add(item);
        checked.push(item);
      }
    }
  }
  return {
    checked,
    homeCardHidden: obj.homeCardHidden === true,
  };
}

export function parsePilotGuideProgress(
  raw: string | null,
  validIds: readonly string[],
): PilotGuideProgress {
  if (!raw) return DEFAULT_PROGRESS;
  try {
    return sanitizePilotGuideProgress(JSON.parse(raw), validIds);
  } catch {
    return DEFAULT_PROGRESS;
  }
}

export function readPilotGuideProgress(
  weddingId: string,
  userId: string,
  role: MemberRole,
  storage?: Pick<Storage, "getItem"> | null,
): PilotGuideProgress {
  const validIds = pilotGuideItemIdsForRole(role);
  const key = pilotGuideStorageKey(weddingId, userId);
  try {
    const store =
      storage !== undefined
        ? storage
        : typeof window !== "undefined"
          ? window.localStorage
          : null;
    if (!store) {
      return storage === undefined
        ? sanitizePilotGuideProgress(memoryFallback.get(key), validIds)
        : DEFAULT_PROGRESS;
    }
    return parsePilotGuideProgress(store.getItem(key), validIds);
  } catch {
    return storage === undefined
      ? sanitizePilotGuideProgress(memoryFallback.get(key), validIds)
      : DEFAULT_PROGRESS;
  }
}

export function writePilotGuideProgress(
  weddingId: string,
  userId: string,
  progress: PilotGuideProgress,
  storage?: Pick<Storage, "setItem"> | null,
): void {
  const key = pilotGuideStorageKey(weddingId, userId);
  let persisted = false;
  try {
    const store =
      storage !== undefined
        ? storage
        : typeof window !== "undefined"
          ? window.localStorage
          : null;
    if (store) {
      store.setItem(key, JSON.stringify(progress));
      persisted = true;
    }
  } catch {
    // Private windows or disabled storage: fall back to session memory below.
  }
  if (!persisted && storage === undefined) {
    memoryFallback.set(key, progress);
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(PILOT_GUIDE_CHANGE_EVENT, {
        detail: { weddingId, userId, progress },
      }),
    );
  }
}

export function togglePilotGuideItem(
  progress: PilotGuideProgress,
  itemId: string,
  validIds: readonly string[],
): PilotGuideProgress {
  if (!validIds.includes(itemId)) return progress;
  const exists = progress.checked.includes(itemId);
  const checked = exists
    ? progress.checked.filter((id) => id !== itemId)
    : [...progress.checked, itemId];
  return { ...progress, checked };
}

export function countPilotGuideDone(
  progress: PilotGuideProgress,
  role: MemberRole,
): { done: number; total: number } {
  const validIds = pilotGuideItemIdsForRole(role);
  const validSet = new Set(validIds);
  const done = new Set(progress.checked.filter((id) => validSet.has(id))).size;
  return { done, total: validIds.length };
}

export function openAskPiper(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OPEN_PIPER_EVENT));
  }
}
