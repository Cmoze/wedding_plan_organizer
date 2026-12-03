"use client";

import {
  Check,
  Compass,
  Hand,
  ListChecks,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import {
  finishLessonAction,
  hideGettingStartedAction,
  markWelcomedAction,
} from "@/app/actions";
import {
  lessonsFor,
  tourFor,
  type Lesson,
  type LessonRole,
  type LessonStep,
  type Section,
} from "@/lib/getting-started";

/**
 * Guided first steps (spec 006): the welcome card, the coach that walks someone through a
 * lesson on the real page, and Home's Getting started card. Lessons are data in
 * lib/getting-started.ts; each step lights up an element with a `data-tour` attribute and
 * moves on when the page shows the thing happened.
 */

const START_EVENT = "together:start-lesson";
const ICONS: Record<string, typeof Check> = {
  invite: UserPlus,
  checklist: ListChecks,
  mine: ListChecks,
  piper: Sparkles,
};

/** Starts a lesson from anywhere on the page (Home's card). */
export function startLesson(id: string) {
  window.dispatchEvent(new CustomEvent(START_EVENT, { detail: id }));
}

type Active = { lesson: string; step: number };
type Rect = { top: number; left: number; width: number; height: number };

const noSubscribe = () => () => {};

const storageKey = (weddingId: string) => `together:lesson:${weddingId}`;

function readActive(weddingId: string): Active | null {
  try {
    const raw = sessionStorage.getItem(storageKey(weddingId));
    return raw ? (JSON.parse(raw) as Active) : null;
  } catch {
    return null;
  }
}

function writeActive(weddingId: string, active: Active | null) {
  try {
    if (active)
      sessionStorage.setItem(storageKey(weddingId), JSON.stringify(active));
    else sessionStorage.removeItem(storageKey(weddingId));
  } catch {
    // Private windows can refuse storage; the lesson still works until a reload.
  }
}

/** Steps before this one that were skipped, so numbering doesn't jump ("Step 3", not "Step 4"). */
function skippedBefore(lesson: Lesson, index: number) {
  return lesson.steps.slice(0, index).filter((s) => !applies(s)).length;
}
const count = (selector: string) => document.querySelectorAll(selector).length;
const exists = (selector: string) => document.querySelector(selector) !== null;

/**
 * Whether an element is really drawn. Size alone isn't enough: Chrome gives links inside a
 * closed <details> a size even though nothing shows (the tour lit up blank space).
 */
function isShown(el: HTMLElement) {
  if (typeof el.checkVisibility === "function")
    return el.checkVisibility({ contentVisibilityAuto: true });
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

/** The first selector that matches something on screen (the sidebar is hidden on phones). */
function findTarget(step: LessonStep): HTMLElement | null {
  const selectors = Array.isArray(step.target) ? step.target : [step.target];
  for (const s of selectors)
    for (const el of document.querySelectorAll<HTMLElement>(s))
      if (isShown(el)) return el;
  return null;
}

/** What the card says when the tour had to unfold a menu to show something. */
const WHERE = {
  more: "You'll find it under More in the menu.",
  menu: "You'll find it in the menu, top left.",
};

/**
 * For a tour step: if its menu item is folded away (under More, or in the phone's menu),
 * unfolds the menus so the real link shows. Returns the menus it opened, to fold back later,
 * and which hint to show.
 */
function unfoldFor(step: LessonStep): {
  opened: HTMLDetailsElement[];
  where: keyof typeof WHERE | null;
} {
  const first = Array.isArray(step.target) ? step.target[0] : step.target;
  for (const el of document.querySelectorAll<HTMLElement>(first)) {
    if (isShown(el)) return { opened: [], where: null };
    const closed: HTMLDetailsElement[] = [];
    for (
      let d = el.parentElement?.closest("details");
      d;
      d = d.parentElement?.closest("details")
    )
      if (!d.open) closed.push(d as HTMLDetailsElement);
    if (closed.length === 0) continue;
    // Only unfold menus that are themselves on screen (not the hidden sidebar on a phone).
    const outer =
      closed[closed.length - 1].querySelector<HTMLElement>(":scope > summary");
    if (!outer || !isShown(outer)) continue;
    for (const d of closed) d.open = true;
    const inPhoneMenu = closed.some((d) =>
      d.querySelector(':scope > summary[data-tour="nav-menu"]'),
    );
    return { opened: closed, where: inPhoneMenu ? "menu" : "more" };
  }
  return { opened: [], where: null };
}

/** Whether a step applies right now (its skipIf / onlyIf conditions). */
function applies(step: LessonStep) {
  if (step.skipIf && exists(step.skipIf)) return false;
  if (step.onlyIf && !exists(step.onlyIf)) return false;
  return true;
}

function untilMet(step: LessonStep, baseline: number) {
  const u = step.until;
  if (!u) return false;
  if ("appear" in u) return exists(u.appear);
  if ("disappear" in u) return !exists(u.disappear);
  if ("increase" in u) return count(u.increase) > baseline;
  return count(u.decrease) < baseline;
}

function baselineFor(step: LessonStep) {
  const u = step.until;
  if (!u) return 0;
  if ("increase" in u) return count(u.increase);
  if ("decrease" in u) return count(u.decrease);
  return 0;
}

export function GuidedLessons({
  weddingId,
  role,
  firstName,
  coupleTitle,
  section,
  welcomed,
  done,
}: {
  weddingId: string;
  role: LessonRole;
  firstName: string;
  coupleTitle: string;
  /** The section on screen now. */
  section: Section | string;
  welcomed: boolean;
  done: string[];
}) {
  const router = useRouter();
  const lessons = useMemo(() => lessonsFor(role), [role]);
  const all = useMemo(() => [...lessons, tourFor(role)], [lessons, role]);
  // False during the server render, true in the browser (portals need document.body).
  const mounted = useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
  const [active, setActive] = useState<Active | null>(null);
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [finished, setFinished] = useState<string | null>(null);
  // Lessons finished on this page, before the refreshed `done` arrives from the server.
  const [doneHere, setDoneHere] = useState<string[]>([]);
  const doneNow = [...new Set([...done, ...doneHere])];
  const [rect, setRect] = useState<Rect | null>(null);
  const [shake, setShake] = useState(0);
  const [narrow, setNarrow] = useState(false);
  // The lit-up element's data-tour, when it's a fallback ("More", the phone menu).
  const [where, setWhere] = useState<keyof typeof WHERE | null>(null);
  // Menus the tour unfolded, folded back when the step changes or the tour ends.
  const unfolded = useRef<HTMLDetailsElement[]>([]);
  // The step being watched, with the count it started from (for increase / decrease).
  const watching = useRef<{ key: string; baseline: number } | null>(null);
  const scrolledFor = useRef<string | null>(null);

  // Pick up a lesson in progress (it survives moving between sections and reloads), or
  // show the welcome card. Read after the first paint: sessionStorage is browser-only.
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const saved = readActive(weddingId);
      if (saved && all.some((l) => l.id === saved.lesson)) setActive(saved);
      else if (!welcomed && done.length === 0) setWelcomeOpen(true);
    });
    return () => cancelAnimationFrame(id);
    // Only on mount: later changes come from this component itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const update = () => setNarrow(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const lesson: Lesson | undefined = active
    ? all.find((l) => l.id === active.lesson)
    : undefined;

  const go = useCallback(
    (next: Active | null) => {
      writeActive(weddingId, next);
      for (const d of unfolded.current) d.open = false;
      unfolded.current = [];
      setWhere(null);
      watching.current = null;
      setRect(null);
      setActive(next);
    },
    [weddingId],
  );

  const begin = useCallback(
    (id: string) => {
      const l = all.find((x) => x.id === id);
      if (!l) return;
      setWelcomeOpen(false);
      setFinished(null);
      if (!welcomed) void markWelcomedAction(weddingId);
      go({ lesson: id, step: 0 });
      // The tour points at the menu, so it runs wherever they are.
      if (l.kind !== "tour" && section !== l.section)
        router.push(`/?section=${l.section}`, { scroll: false });
    },
    [all, welcomed, weddingId, go, section, router],
  );

  useEffect(() => {
    const onStart = (e: Event) => begin((e as CustomEvent<string>).detail);
    window.addEventListener(START_EVENT, onStart);
    return () => window.removeEventListener(START_EVENT, onStart);
  }, [begin]);

  const finish = useCallback(
    (l: Lesson) => {
      go(null);
      if (l.kind === "tour") return; // Nothing to record or celebrate: they just looked.
      setDoneHere((d) => (d.includes(l.id) ? d : [...d, l.id]));
      setFinished(l.id);
      void finishLessonAction(weddingId, l.id);
    },
    [go, weddingId],
  );

  /** Moves to the next step that applies, or finishes the lesson. */
  const advance = useCallback(
    (from: number) => {
      if (!lesson) return;
      let i = from;
      while (i < lesson.steps.length && !applies(lesson.steps[i])) i++;
      if (i >= lesson.steps.length) finish(lesson);
      else go({ lesson: lesson.id, step: i });
    },
    [lesson, finish, go],
  );

  // Watch the page: settle which step applies, notice when it's done, and follow the target.
  useEffect(() => {
    if (!lesson || !active) return;
    const onPage =
      section === lesson.section ||
      lesson.section === "home" ||
      lesson.kind === "tour";
    if (!onPage) return;
    let frame = 0;
    let lastRect = "";

    const tick = () => {
      // Wait until the section's content has rendered before judging anything.
      if (!exists(`[data-tour-section="${section}"]`)) return;
      const step = lesson.steps[active.step];
      const key = `${lesson.id}:${active.step}`;
      if (watching.current?.key !== key) {
        if (!applies(step)) return advance(active.step + 1);
        watching.current = { key, baseline: baselineFor(step) };
        if (lesson.kind === "tour") {
          const { opened, where } = unfoldFor(step);
          unfolded.current = opened;
          setWhere(where);
        }
      }
      if (untilMet(step, watching.current.baseline))
        return advance(active.step + 1);

      const el = findTarget(step);
      if (!el) {
        if (lastRect !== "none") setRect(null);
        lastRect = "none";
        return;
      }
      if (scrolledFor.current !== key) {
        scrolledFor.current = key;
        const style = getComputedStyle(el);
        if (style.position !== "fixed")
          el.scrollIntoView({ block: "center", behavior: "smooth" });
      }
      const r = el.getBoundingClientRect();
      const next = `${r.top},${r.left},${r.width},${r.height}`;
      if (next !== lastRect) {
        lastRect = next;
        setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
      }
    };

    const loop = () => {
      tick();
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [lesson, active, section, advance]);

  if (!mounted) return null;

  const close = () => {
    setWelcomeOpen(false);
    void markWelcomedAction(weddingId);
  };

  if (welcomeOpen) {
    const helper = role === "helper";
    return createPortal(
      <Modal>
        <p className={eyebrow}>Welcome</p>
        <h2 className="font-heading mt-2 text-3xl leading-tight text-[#35151f] sm:text-4xl">
          {helper
            ? `Hi ${firstName}, glad you're here.`
            : `Welcome, ${firstName}. Let's get you set up.`}
        </h2>
        <p className="mt-3 text-base leading-7 text-[#695b60]">
          {helper
            ? `${coupleTitle} asked you to help. Two quick things and you'll know your way around.`
            : "Two quick things and Together will be working for you. You'll do each one for real, so nothing's wasted."}
        </p>
        <ul className="mt-5 space-y-2">
          {lessons.map((l) => {
            const Icon = ICONS[l.id] ?? Check;
            return (
              <li
                key={l.id}
                className="flex items-center gap-3 rounded-2xl border border-[#eadfe2] bg-white px-4 py-3 text-base"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#fbf3f5] text-[#6f1d37]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="flex-1 font-semibold text-[#35151f]">
                  {l.name}
                </span>
                <span className="text-sm text-[#695b60]">{l.minutes} min</span>
              </li>
            );
          })}
        </ul>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={close} className={linkButton}>
            I&apos;ll look around first
          </button>
          <button
            type="button"
            onClick={() => begin(lessons[0].id)}
            className={primaryButton}
          >
            Let&apos;s start
          </button>
        </div>
      </Modal>,
      document.body,
    );
  }

  if (finished) {
    const l = lessons.find((x) => x.id === finished);
    const next = lessons.find((x) => !doneNow.includes(x.id));
    return createPortal(
      <Modal>
        <p className={eyebrow}>
          {doneNow.length} of {lessons.length} done
        </p>
        <h2 className="font-heading mt-2 text-3xl text-[#35151f] sm:text-4xl">
          {next ? "Nice work." : "You're all set."}
        </h2>
        {l && (
          <p className="mt-3 flex gap-2 text-base leading-7 text-[#35151f]">
            <Check
              className="mt-1 h-5 w-5 shrink-0 text-[#24553f]"
              aria-hidden="true"
            />
            {l.done}
          </p>
        )}
        <p className="mt-3 text-base text-[#695b60]">
          {next ? (
            <>
              Next: <b className="text-[#35151f]">{next.name}</b> (
              {next.minutes} min).
            </>
          ) : (
            "Want a one-minute look at everything else? Nothing to do, just Next."
          )}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          {next ? (
            <button
              type="button"
              onClick={() => setFinished(null)}
              className={linkButton}
            >
              Later
            </button>
          ) : null}
          {!next && (
            <button
              type="button"
              onClick={() => setFinished(null)}
              className={linkButton}
            >
              I&apos;m good
            </button>
          )}
          <button
            type="button"
            onClick={() => begin(next ? next.id : "tour")}
            className={primaryButton}
          >
            {next ? "Keep going" : "Take a quick look around"}
          </button>
        </div>
      </Modal>,
      document.body,
    );
  }

  if (!lesson || !active) return null;
  const step = lesson.steps[active.step];
  const stop = () => {
    go(null);
    // Lessons return to the unfinished steps on Home; the tour closes where it began.
    if (lesson.kind !== "tour") router.push("/?section=home");
  };
  const skip = () => advance(active.step + 1);
  const tour = lesson.kind === "tour";
  const back = () =>
    go({ lesson: lesson.id, step: Math.max(0, active.step - 1) });

  return createPortal(
    <Coach
      rect={rect}
      narrow={narrow}
      shake={shake}
      onBlocked={() => setShake((n) => n + 1)}
    >
      <div className="flex items-center justify-between gap-3">
        <p className={eyebrow}>
          {tour
            ? `${lesson.name} · ${active.step + 1} of ${lesson.steps.length}`
            : `${lesson.name} · Step ${active.step + 1 - skippedBefore(lesson, active.step)}`}
        </p>
        <button type="button" onClick={stop} className={linkButton}>
          Stop
        </button>
      </div>
      <h2 className="font-heading mt-2 text-2xl leading-tight text-[#35151f]">
        {step.title}
      </h2>
      <p className="mt-2 text-base leading-6 text-[#695b60]">{step.body}</p>
      {where && (
        <p className="mt-2 text-sm font-bold text-[#6f1d37]">{WHERE[where]}</p>
      )}
      {!step.button && rect && (
        <p className="mt-3 flex items-center gap-2 text-sm font-bold text-[#6f1d37]">
          <Hand className="h-4 w-4" aria-hidden="true" />
          {narrow ? "Tap the lit-up spot" : "Use the lit-up spot"}
        </p>
      )}
      <div className="mt-4 flex items-center justify-between gap-3">
        {tour ? (
          active.step > 0 ? (
            <button type="button" onClick={back} className={linkButton}>
              Back
            </button>
          ) : (
            <span />
          )
        ) : step.button ? (
          <span />
        ) : (
          <button type="button" onClick={skip} className={linkButton}>
            Skip this step
          </button>
        )}
        {step.button && (
          <button type="button" onClick={skip} className={primaryButton}>
            {step.button}
          </button>
        )}
      </div>
    </Coach>,
    document.body,
  );
}

const eyebrow = "text-xs font-bold tracking-[0.14em] text-[#8a6f79] uppercase";
const primaryButton =
  "inline-flex min-h-11 items-center rounded-full bg-[#6f1d37] px-5 text-base font-bold text-white hover:bg-[#58172c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6f1d37]";
const linkButton =
  "min-h-11 text-base font-semibold text-[#695b60] underline-offset-4 hover:text-[#35151f] hover:underline";

function Modal({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[55] flex items-center justify-center bg-[#24151b]/55 p-4">
      <section
        role="dialog"
        aria-modal="true"
        className="w-full max-w-lg rounded-[1.75rem] bg-[#fffdfb] p-6 shadow-2xl sm:p-8"
      >
        {children}
      </section>
    </div>
  );
}

const PAD = 8;
const CARD_W = 360;

/**
 * Dims the page except the target, and blocks clicks outside it (four panels around a hole).
 * Sits under the app's confirm dialogs (z-60), so "Check off this task?" still works.
 */
function Coach({
  rect,
  narrow,
  shake,
  onBlocked,
  children,
}: {
  rect: Rect | null;
  narrow: boolean;
  shake: number;
  onBlocked: () => void;
  children: React.ReactNode;
}) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const dim = "fixed z-[55] bg-[#24151b]/45";
  // The card's real height, so it never lands on top of what it points at.
  const [h, setH] = useState(230);
  const measure = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const ro = new ResizeObserver(() => setH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const hole = rect && {
    top: Math.max(0, rect.top - PAD),
    left: Math.max(0, rect.left - PAD),
    right: Math.min(vw, rect.left + rect.width + PAD),
    bottom: Math.min(vh, rect.top + rect.height + PAD),
  };

  let card: React.CSSProperties;
  if (narrow) {
    // A sheet at the bottom, or the top when the target is low on the screen.
    const low = rect ? rect.top + rect.height / 2 > vh / 2 : false;
    card = low
      ? { top: 8, left: 8, right: 8 }
      : { bottom: 8, left: 8, right: 8 };
  } else if (!hole) {
    card = { top: vh / 2 - 100, left: vw / 2 - CARD_W / 2, width: CARD_W };
  } else {
    const gap = 16;
    let top: number;
    let left = hole.left;
    const fitsRight = hole.right + gap + CARD_W < vw - 12;
    // Beside the sidebar, centred on the item; elsewhere below, then above, then beside.
    if (hole.right < vw * 0.4 && fitsRight) {
      left = hole.right + gap;
      top = (hole.top + hole.bottom) / 2 - h / 2;
    } else if (hole.bottom + gap + h < vh) top = hole.bottom + gap;
    else if (hole.top - gap - h > 0) top = hole.top - gap - h;
    else if (hole.right + gap + CARD_W < vw) {
      left = hole.right + gap;
      top = hole.top;
    } else {
      left = hole.left - gap - CARD_W;
      top = hole.top;
    }
    card = {
      top: Math.max(12, Math.min(top, vh - h - 12)),
      left: Math.max(12, Math.min(left, vw - CARD_W - 12)),
      width: CARD_W,
    };
  }

  return (
    <>
      {hole ? (
        <>
          <div
            onClick={onBlocked}
            className={dim}
            style={{ top: 0, left: 0, right: 0, height: hole.top }}
          />
          <div
            onClick={onBlocked}
            className={dim}
            style={{ top: hole.bottom, left: 0, right: 0, bottom: 0 }}
          />
          <div
            onClick={onBlocked}
            className={dim}
            style={{
              top: hole.top,
              left: 0,
              width: hole.left,
              height: hole.bottom - hole.top,
            }}
          />
          <div
            onClick={onBlocked}
            className={dim}
            style={{
              top: hole.top,
              left: hole.right,
              right: 0,
              height: hole.bottom - hole.top,
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed z-[55] rounded-2xl ring-4 ring-white/90 transition-all duration-300"
            style={{
              top: hole.top,
              left: hole.left,
              width: hole.right - hole.left,
              height: hole.bottom - hole.top,
            }}
          />
        </>
      ) : (
        <div onClick={onBlocked} className={`${dim} inset-0`} />
      )}
      <section
        key={shake}
        ref={measure}
        role="dialog"
        aria-live="polite"
        aria-label="Getting started"
        className={`fixed z-[56] rounded-3xl bg-[#fffdfb] p-5 shadow-2xl ${shake ? "animate-[coach-shake_0.35s]" : ""}`}
        style={card}
      >
        {children}
      </section>
    </>
  );
}

/** Home's Getting started card: lessons not done yet, with Start buttons. */
export function GettingStartedCard({
  weddingId,
  role,
  done,
}: {
  weddingId: string;
  role: LessonRole;
  done: string[];
}) {
  const lessons = lessonsFor(role);
  const n = lessons.filter((l) => done.includes(l.id)).length;
  if (n === lessons.length) return null;
  return (
    <section
      data-tour="getting-started"
      className="rounded-[1.75rem] border-2 border-[#e3cbd2] bg-white p-5 shadow-sm sm:p-7"
    >
      <p className={eyebrow}>
        Getting started · {n} of {lessons.length} done
      </p>
      <h2 className="font-heading mt-2 text-2xl text-[#35151f] sm:text-3xl">
        {role === "helper"
          ? "Two quick things to find your way around"
          : "Set up the things that matter most"}
      </h2>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#f4e7eb]">
        <div
          className="h-full rounded-full bg-[#6f1d37]"
          style={{ width: `${(n / lessons.length) * 100}%` }}
        />
      </div>
      <ul className="mt-3 divide-y divide-[#f0e8ea]">
        {lessons.map((l) => {
          const isDone = done.includes(l.id);
          const Icon = isDone ? Check : (ICONS[l.id] ?? Check);
          return (
            <li key={l.id} className="flex flex-wrap items-center gap-4 py-3">
              <span
                className={`flex h-10 w-10 items-center justify-center rounded-xl ${isDone ? "bg-[#e5f1ea] text-[#24553f]" : "bg-[#fbf3f5] text-[#6f1d37]"}`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-semibold text-[#35151f]">
                  {l.name}
                </span>
                <span className="block text-base text-[#695b60]">
                  {isDone ? "Done" : `${l.sub} · ${l.minutes} min`}
                </span>
              </span>
              {!isDone && (
                <button
                  type="button"
                  onClick={() => startLesson(l.id)}
                  className={primaryButton}
                >
                  Start
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <form action={hideGettingStartedAction} className="mt-2 text-right">
        <input type="hidden" name="weddingId" value={weddingId} />
        <button type="submit" className={linkButton}>
          Hide for now
        </button>
      </form>
    </section>
  );
}

/** Header button: a one-minute look at every part of the app (spec 006, Quick tour). */
export function QuickTourButton() {
  return (
    <button
      type="button"
      onClick={() => startLesson("tour")}
      aria-label="Quick tour of Together"
      className="flex h-11 shrink-0 items-center gap-2 rounded-full border border-[#eadfe2] bg-white px-3 text-sm font-semibold text-[#6f1d37] hover:bg-[#fbf3f5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8c3c58] sm:h-12 sm:px-4"
    >
      <Compass className="h-5 w-5" aria-hidden="true" />
      <span className="hidden sm:inline">Quick tour</span>
    </button>
  );
}
