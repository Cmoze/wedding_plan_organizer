"use client";

import { AlertTriangle, Check, HelpCircle, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  countPilotGuideDone,
  isCoupleOrPlanner,
  OPEN_PILOT_GUIDE_EVENT,
  openAskPiper,
  PILOT_GUIDE_CHANGE_EVENT,
  PILOT_GUIDE_CLOSE_BTN_ID,
  PILOT_GUIDE_DRAWER_ID,
  PILOT_GUIDE_DRAWER_STATE_EVENT,
  PILOT_GUIDE_DRAWER_TITLE_ID,
  pilotGuideChecklistItems,
  pilotGuideHomeTiles,
  pilotGuideItemIdsForRole,
  pilotGuideStorageKey,
  readPilotGuideProgress,
  sanitizePilotGuideProgress,
  togglePilotGuideItem,
  writePilotGuideProgress,
  type PilotGuideProgress,
  type PilotGuideViewer,
} from "@/lib/pilot-guide-state";

type CloseReason =
  "close-button" | "escape" | "backdrop" | "toggle" | "navigate" | "piper";

const DEFAULT_PROGRESS: PilotGuideProgress = {
  checked: [],
  homeCardHidden: false,
};

function usePilotGuideProgress(
  weddingId: string,
  userId: string,
  role: PilotGuideViewer["role"],
) {
  const [progress, setProgress] =
    useState<PilotGuideProgress>(DEFAULT_PROGRESS);
  const progressRef = useRef<PilotGuideProgress>(DEFAULT_PROGRESS);

  useEffect(() => {
    const refresh = () => {
      const latest = readPilotGuideProgress(weddingId, userId, role);
      progressRef.current = latest;
      setProgress(latest);
    };
    refresh();

    const expectedKey = pilotGuideStorageKey(weddingId, userId);
    const onCustomChange = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          weddingId?: string;
          userId?: string;
          progress?: unknown;
        }>
      ).detail;
      if (!detail) {
        refresh();
        return;
      }
      if (detail.weddingId === weddingId && detail.userId === userId) {
        if (detail.progress !== undefined) {
          const next = sanitizePilotGuideProgress(
            detail.progress,
            pilotGuideItemIdsForRole(role),
          );
          progressRef.current = next;
          setProgress(next);
        } else {
          refresh();
        }
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === expectedKey) {
        refresh();
      }
    };

    window.addEventListener(PILOT_GUIDE_CHANGE_EVENT, onCustomChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(PILOT_GUIDE_CHANGE_EVENT, onCustomChange);
      window.removeEventListener("storage", onStorage);
    };
  }, [weddingId, userId, role]);

  const update = useCallback(
    (updater: (prev: PilotGuideProgress) => PilotGuideProgress) => {
      const next = updater(progressRef.current);
      progressRef.current = next;
      setProgress(next);
      writePilotGuideProgress(weddingId, userId, next);
    },
    [weddingId, userId],
  );

  return { progress, update };
}

/**
 * Header trigger button + slide-over drawer portal for designated pilot participants.
 */
export function PilotGuideTrigger({
  pilotGuide,
}: {
  pilotGuide: PilotGuideViewer;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const headerButtonRef = useRef<HTMLButtonElement>(null);
  const returnFocusElRef = useRef<HTMLElement | null>(null);
  const restoreFocusRef = useRef(true);
  const wasOpenRef = useRef(false);

  const { progress, update } = usePilotGuideProgress(
    pilotGuide.weddingId,
    pilotGuide.userId,
    pilotGuide.role,
  );

  const closeDrawer = useCallback(
    (reason: CloseReason, href?: string) => {
      restoreFocusRef.current = reason !== "navigate" && reason !== "piper";
      setOpen(false);
      if (reason === "navigate" && href) {
        router.push(href);
      } else if (reason === "piper") {
        openAskPiper();
      }
    },
    [router],
  );

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent(PILOT_GUIDE_DRAWER_STATE_EVENT, { detail: { open } }),
    );
    if (wasOpenRef.current && !open && restoreFocusRef.current) {
      returnFocusElRef.current?.focus();
    }
    wasOpenRef.current = open;
  }, [open]);

  useEffect(() => {
    const onOpenRequest = (event: Event) => {
      const detail = (
        event as CustomEvent<{ trigger?: HTMLElement | null } | undefined>
      ).detail;
      returnFocusElRef.current =
        detail?.trigger ??
        (document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null);
      restoreFocusRef.current = true;
      setOpen(true);
    };
    window.addEventListener(OPEN_PILOT_GUIDE_EVENT, onOpenRequest);
    return () =>
      window.removeEventListener(OPEN_PILOT_GUIDE_EVENT, onOpenRequest);
  }, []);

  const handleHeaderClick = () => {
    if (open) {
      returnFocusElRef.current = headerButtonRef.current;
      closeDrawer("toggle");
    } else {
      returnFocusElRef.current = headerButtonRef.current;
      restoreFocusRef.current = true;
      setOpen(true);
    }
  };

  const handleToggleItem = useCallback(
    (itemId: string) => {
      const validIds = pilotGuideItemIdsForRole(pilotGuide.role);
      update((prev) => togglePilotGuideItem(prev, itemId, validIds));
    },
    [pilotGuide.role, update],
  );

  return (
    <>
      <button
        ref={headerButtonRef}
        type="button"
        onClick={handleHeaderClick}
        aria-expanded={open}
        aria-controls={PILOT_GUIDE_DRAWER_ID}
        aria-label={open ? "Close pilot guide" : "Open pilot guide"}
        className={`flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-full border px-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8c3c58] sm:h-12 sm:px-4 ${
          open
            ? "border-[#6f1d37] bg-[#6f1d37] text-white hover:bg-[#58172c]"
            : "border-[#d6b6c1] bg-[#fbf3f5] text-[#6f1d37] hover:bg-[#f4e7eb]"
        }`}
      >
        <HelpCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">Pilot guide</span>
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <PilotGuideDrawer
            pilotGuide={pilotGuide}
            checkedIds={progress.checked}
            onToggleItem={handleToggleItem}
            onClose={closeDrawer}
          />,
          document.body,
        )}
    </>
  );
}

/**
 * Compact Home card (`Welcome to the pilot`) with 3 role tiles, live progress badge,
 * quick-jump action, and hide/restore persistence.
 */
export function PilotGuideHomeCard({
  pilotGuide,
}: {
  pilotGuide: PilotGuideViewer;
}) {
  const openButtonRef = useRef<HTMLButtonElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { progress, update } = usePilotGuideProgress(
    pilotGuide.weddingId,
    pilotGuide.userId,
    pilotGuide.role,
  );

  useEffect(() => {
    const onDrawerState = (event: Event) => {
      const detail = (event as CustomEvent<{ open?: boolean } | undefined>)
        .detail;
      if (typeof detail?.open === "boolean") {
        setDrawerOpen(detail.open);
      }
    };
    window.addEventListener(PILOT_GUIDE_DRAWER_STATE_EVENT, onDrawerState);
    return () =>
      window.removeEventListener(PILOT_GUIDE_DRAWER_STATE_EVENT, onDrawerState);
  }, []);

  if (progress.homeCardHidden) {
    return (
      <div className="flex flex-wrap items-center justify-end gap-x-1 text-right text-[13px] text-[#75666c]">
        <span>Pilot guide hidden from Home —</span>
        <button
          type="button"
          onClick={() => update((prev) => ({ ...prev, homeCardHidden: false }))}
          className="inline-flex min-h-11 items-center rounded-lg px-1 font-semibold text-[#6f1d37] underline underline-offset-4 hover:text-[#4c172c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8c3c58]"
        >
          Show it again
        </button>
        <span>or open Pilot guide in the header anytime.</span>
      </div>
    );
  }

  const coupleOrPlanner = isCoupleOrPlanner(pilotGuide.role);
  const tiles = pilotGuideHomeTiles(pilotGuide.role, pilotGuide.inboxAddress);
  const { done, total } = countPilotGuideDone(progress, pilotGuide.role);

  return (
    <section
      aria-labelledby="pilot-guide-home-title"
      className="rounded-[1.75rem] border-2 border-[#dfbec9] bg-gradient-to-b from-[#fffdfb] to-[#fbf3f5] p-5 shadow-sm sm:p-7"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold tracking-[0.15em] text-[#956779] uppercase">
            Welcome to the pilot
          </p>
          <h2
            id="pilot-guide-home-title"
            className="font-heading mt-2 text-2xl text-[#35151f] sm:text-3xl"
          >
            Three things to try this week
          </h2>
        </div>
        <span className="inline-flex items-center rounded-full bg-[#f4e7eb] px-3 py-1 text-xs font-bold text-[#6f1d37]">
          {done} of {total} tried
        </span>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        {tiles.map((tile, index) => (
          <div
            key={tile.title}
            className="rounded-2xl border border-[#eadfe2] bg-white p-3.5"
          >
            <div className="flex items-center gap-2">
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f4e7eb] text-xs font-bold text-[#6f1d37]">
                {index + 1}
              </span>
              <h3 className="text-sm font-bold text-[#35151f]">{tile.title}</h3>
            </div>
            <p className="mt-2 text-sm leading-6 text-[#695b60]">{tile.body}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            ref={openButtonRef}
            type="button"
            aria-expanded={drawerOpen}
            aria-controls={PILOT_GUIDE_DRAWER_ID}
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent(OPEN_PILOT_GUIDE_EVENT, {
                  detail: { trigger: openButtonRef.current },
                }),
              )
            }
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#6f1d37] px-5 text-sm font-bold text-white transition-colors hover:bg-[#58172c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8c3c58]"
          >
            Open full pilot guide
          </button>
          <Link
            href={
              coupleOrPlanner ? "/?section=team" : "/?section=tasks&show=mine"
            }
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#ddcbd1] bg-white px-4 text-sm font-bold text-[#6f1d37] transition-colors hover:bg-[#fbf3f5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8c3c58]"
          >
            {coupleOrPlanner ? "Go to Team" : "Go to Tasks"}
          </Link>
        </div>

        <button
          type="button"
          onClick={() => update((prev) => ({ ...prev, homeCardHidden: true }))}
          className="inline-flex min-h-11 items-center rounded-lg px-1 text-[13px] font-semibold text-[#75666c] underline underline-offset-4 hover:text-[#35151f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8c3c58]"
        >
          Hide card (keep in header)
        </button>
      </div>
    </section>
  );
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const candidates = container.querySelectorAll<HTMLElement>(
    'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
  );
  return Array.from(candidates).filter(
    (el) => el.getClientRects().length > 0 && !el.hasAttribute("disabled"),
  );
}

function PilotGuideDrawer({
  pilotGuide,
  checkedIds,
  onToggleItem,
  onClose,
}: {
  pilotGuide: PilotGuideViewer;
  checkedIds: readonly string[];
  onToggleItem: (itemId: string) => void;
  onClose: (reason: CloseReason, href?: string) => void;
}) {
  const drawerRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeButtonRef.current?.focus();

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose("escape");
        return;
      }
      if (event.key !== "Tab" || !drawerRef.current) return;

      const focusable = getFocusableElements(drawerRef.current);
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey) {
        if (active === first || !drawerRef.current.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !drawerRef.current.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  return (
    <div
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose("backdrop");
        }
      }}
      className="fixed inset-0 z-50 flex justify-end bg-[#35151f]/42"
    >
      <section
        ref={drawerRef}
        id={PILOT_GUIDE_DRAWER_ID}
        role="dialog"
        aria-modal="true"
        aria-labelledby={PILOT_GUIDE_DRAWER_TITLE_ID}
        className="flex h-full w-full flex-col bg-[#fffdfb] shadow-2xl sm:max-w-[620px] sm:border-l sm:border-[#eadfe2]"
      >
        <PilotGuideDrawerContent
          pilotGuide={pilotGuide}
          checkedIds={checkedIds}
          closeButtonRef={closeButtonRef}
          onToggleItem={onToggleItem}
          onClose={onClose}
        />
      </section>
    </div>
  );
}

/**
 * Pure inner layout for the Pilot Guide drawer, exported separately so unit tests can
 * render and verify role-specific copy, inbox address formatting, and accessibility markup.
 */
export function PilotGuideDrawerContent({
  pilotGuide,
  checkedIds,
  closeButtonRef,
  onToggleItem,
  onClose,
}: {
  pilotGuide: PilotGuideViewer;
  checkedIds: readonly string[];
  closeButtonRef?: React.RefObject<HTMLButtonElement | null>;
  onToggleItem: (itemId: string) => void;
  onClose: (reason: CloseReason, href?: string) => void;
}) {
  const coupleOrPlanner = isCoupleOrPlanner(pilotGuide.role);
  const items = pilotGuideChecklistItems(pilotGuide.role);
  const checkedSet = new Set(checkedIds);

  return (
    <>
      <header className="flex items-start justify-between gap-3 border-b border-[#eadfe2] bg-white px-4 py-4 sm:px-6 sm:pt-5 sm:pb-4">
        <div className="min-w-0">
          <p className="text-xs font-bold tracking-[0.15em] text-[#956779] uppercase">
            Together Pilot · Dec 2026
          </p>
          <h2
            id={PILOT_GUIDE_DRAWER_TITLE_ID}
            className="font-heading mt-1 text-2xl text-[#35151f] sm:text-3xl"
          >
            Pilot guide
          </h2>
          <p className="mt-1 text-sm leading-6 text-[#695b60]">
            A quick checklist of what to try and what to expect while testing
            Together.
          </p>
        </div>
        <button
          ref={closeButtonRef}
          id={PILOT_GUIDE_CLOSE_BTN_ID}
          type="button"
          onClick={() => onClose("close-button")}
          aria-label="Close pilot guide"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#eadfe2] bg-white text-[#35151f] transition-colors hover:bg-[#fbf3f5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8c3c58]"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </header>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
        {coupleOrPlanner && (
          <div className="flex items-start gap-3 rounded-2xl bg-[#f8e7dc] p-3.5 text-sm leading-6 text-[#8a3f1d]">
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="font-bold">Heads-up on invite emails</p>
              <p className="mt-0.5">
                Our email domain is brand new, so invite emails can land in
                Spam. Let your partner or helper know to check Spam—or tap Copy
                link after inviting and text it to them.
              </p>
            </div>
          </div>
        )}

        <section className="rounded-[20px] border border-[#eadfe2] bg-white p-4.5">
          <h3 className="text-base font-bold text-[#35151f]">
            {coupleOrPlanner
              ? "What to try during the pilot"
              : "Your quick guide as a helper"}
          </h3>

          <ul className="mt-3 divide-y divide-[#f2eaec]">
            {items.map((item) => {
              const isChecked = checkedSet.has(item.id);
              const titleId = `pilot-guide-item-${item.id}`;
              return (
                <li
                  key={item.id}
                  className="flex items-start gap-2 py-3.5 first:pt-1 last:pb-1"
                >
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={isChecked}
                    aria-labelledby={titleId}
                    onClick={() => onToggleItem(item.id)}
                    className="-mt-1.5 -ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8c3c58]"
                  >
                    <span
                      className={`flex h-[22px] w-[22px] items-center justify-center rounded-md border transition-colors ${
                        isChecked
                          ? "border-[#6f1d37] bg-[#6f1d37] text-white"
                          : "border-[#cbaeb8] bg-white text-transparent"
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </button>

                  <div className="min-w-0 flex-1">
                    <span
                      id={titleId}
                      className={`block text-base font-semibold ${
                        isChecked
                          ? "text-[#75666c] line-through"
                          : "text-[#35151f]"
                      }`}
                    >
                      {item.title}
                    </span>

                    <p className="mt-1 text-sm leading-6 text-[#5e4f55]">
                      {renderItemBody(item.id, pilotGuide.inboxAddress)}
                    </p>

                    {item.id === "c1" && (
                      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-[#5e4f55]">
                        <li>
                          <strong className="text-[#35151f]">Couple:</strong>{" "}
                          full access, including team settings.
                        </li>
                        <li>
                          <strong className="text-[#35151f]">Planner:</strong>{" "}
                          add and change tasks, budget, calendar, ideas, and
                          invites.
                        </li>
                        <li>
                          <strong className="text-[#35151f]">Helper:</strong>{" "}
                          add ideas, comment, and check off tasks assigned to
                          them.
                        </li>
                      </ul>
                    )}

                    {item.links && item.links.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {item.links.map((link) => {
                          const action = link.action;
                          return (
                            <button
                              key={link.label}
                              type="button"
                              onClick={() =>
                                action.kind === "piper"
                                  ? onClose("piper")
                                  : onClose("navigate", action.href)
                              }
                              className="inline-flex min-h-11 items-center rounded-full border border-[#ddcbd1] bg-white px-4 text-sm font-bold text-[#6f1d37] transition-colors hover:bg-[#fbf3f5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8c3c58]"
                            >
                              {link.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="rounded-[20px] border border-[#eadfe2] bg-white p-4.5">
          <h3 className="text-base font-bold text-[#35151f]">Good to know</h3>
          <div className="mt-3 space-y-2.5">
            <div className="rounded-2xl bg-[#faf7f4] p-3.5 text-sm leading-6 text-[#5e4f55]">
              <p className="font-bold text-[#35151f]">
                Quiet email notifications
              </p>
              <p className="mt-0.5">
                You only get an email when someone assigns you a to-do, someone
                joins the wedding, or (for the couple) a Friday roundup if
                anything needs attention. Turn them off anytime under{" "}
                <strong className="text-[#35151f]">
                  Team → Email notifications
                </strong>
                .
              </p>
            </div>
            <div className="rounded-2xl bg-[#faf7f4] p-3.5 text-sm leading-6 text-[#5e4f55]">
              <p className="font-bold text-[#35151f]">Forgot password?</p>
              <p className="mt-0.5">
                There’s a{" "}
                <strong className="text-[#35151f]">Forgot password?</strong>{" "}
                link on the login screen if anyone gets locked out.
              </p>
            </div>
            <div className="rounded-2xl bg-[#faf7f4] p-3.5 text-sm leading-6 text-[#5e4f55]">
              <p className="font-bold text-[#35151f]">
                What Together records (privacy)
              </p>
              <p className="mt-0.5">
                During the pilot, Together records when you visit and which
                sections you open (not what you type) so we know if the app is
                genuinely useful to come back to.
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-[18px] border border-[#e2c8d1] bg-[#fbf3f5] p-4 text-sm leading-6 text-[#492734]">
          <p className="font-bold text-[#35151f]">How to share feedback</p>
          <p className="mt-0.5">
            Text Carter anytime if something is confusing, broken, or missing.
            One thing we’d especially love to know:{" "}
            <em>
              would you reply to vendors from Together’s Inbox, or from your
              personal email?
            </em>
          </p>
        </section>
      </div>
    </>
  );
}

function renderItemBody(
  itemId: string,
  inboxAddress: string | null,
): ReactNode {
  switch (itemId) {
    case "c1":
      return (
        <>
          Go to <strong className="text-[#35151f]">Team</strong>, enter their
          email, and pick their role. Ask them to sign up using the{" "}
          <strong className="text-[#35151f]">same email</strong> you invited.
        </>
      );
    case "c2":
      return (
        <>
          Add a few tasks (from suggestions or your own) and pick someone under{" "}
          <strong className="text-[#35151f]">Assigned to</strong>. They&apos;ll
          see it on their own login right away.
        </>
      );
    case "c3":
      return (
        <>
          {inboxAddress ? (
            <>
              Copy your{" "}
              <code className="rounded bg-[#f4e7eb] px-1.5 py-0.5 font-mono text-[13px] break-all text-[#6f1d37]">
                {inboxAddress}
              </code>{" "}
              address
            </>
          ) : (
            "Copy your wedding Inbox address on the Inbox page"
          )}{" "}
          and forward a vendor message—or compose/reply right from{" "}
          <strong className="text-[#35151f]">Inbox</strong>. Try Piper&apos;s
          suggestions to turn an email into a task, date, or budget item.
        </>
      );
    case "c4":
      return (
        <>
          Tap <strong className="text-[#35151f]">Ask Piper</strong> in the
          bottom corner on any page. Piper only makes changes after you tap{" "}
          <strong className="text-[#35151f]">Yes, do it</strong>.
        </>
      );
    case "c5":
      return (
        <>
          Try adding a household under{" "}
          <strong className="text-[#35151f]">Guests</strong> (
          <em>A family or group</em>) or logging a deposit under{" "}
          <strong className="text-[#35151f]">Budget</strong>.
        </>
      );
    case "h1":
      return (
        <>
          Check <strong className="text-[#35151f]">My tasks</strong> on Home, or
          go to <strong className="text-[#35151f]">Tasks</strong> and tap{" "}
          <strong className="text-[#35151f]">Assigned to me</strong>. Tap a
          checkbox when you finish one—the couple sees it right away.
        </>
      );
    case "h2":
      return (
        <>
          Tap <strong className="text-[#35151f]">Ask Piper</strong> to look up
          dates, guest counts, or what&apos;s left to do without waiting on a
          reply.
        </>
      );
    case "h3":
      return (
        <>
          Save photos or links on{" "}
          <strong className="text-[#35151f]">Ideas</strong>, leave comments, and
          check <strong className="text-[#35151f]">Calendar</strong> for
          upcoming tastings or due dates.
        </>
      );
    default:
      return null;
  }
}
