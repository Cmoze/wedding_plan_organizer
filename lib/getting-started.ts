/**
 * Guided first steps (spec 006): the lessons each role gets, and their steps. Plain data with
 * no imports, so the usage report script can load it under plain Node too.
 *
 * Each step lights up `target` (a CSS selector, matched against `data-tour` attributes in the
 * real screens) and moves on when `until` happens: an element appears or disappears, or the
 * number of matching elements goes up or down. Watching the page, not the click, means a
 * failed save doesn't skip ahead.
 */

export type LessonRole = "couple" | "planner" | "helper";
export type Section = "home" | "tasks" | "team";

export type Until =
  | { appear: string }
  | { disappear: string }
  | { increase: string }
  | { decrease: string };

export type LessonStep = {
  /** What to light up. The first match is used; a list tries each selector in turn. */
  target: string | string[];
  title: string;
  body: string;
  /** Moves on when this happens. Without it, the step has a `button` to move on. */
  until?: Until;
  /** For steps that finish outside Together (sending an email): a button that moves on. */
  button?: string;
  /** Skip the step when this selector matches something. */
  skipIf?: string;
  /** Only show the step when this selector matches something. */
  onlyIf?: string;
};

export type Lesson = {
  id: string;
  name: string;
  /** One line under the name on Home. */
  sub: string;
  minutes: number;
  section: Section;
  steps: LessonStep[];
  /** Shown after it's done: what they did, in their words. */
  done: string;
};

const ROW = '[data-tour="task-row"]';
const OPEN_ROW = `${ROW}[data-open="true"]`;

const INVITE: Lesson = {
  id: "invite",
  name: "Invite someone helping you",
  sub: "A parent, a friend, or a planner, with their own sign-in",
  minutes: 1,
  section: "team",
  steps: [
    {
      target: '[data-tour="invite-form"]',
      title: "Bring in your people",
      body: "Type the email of someone helping you, like a parent, a friend, or your planner, and choose what they can do. Then tap Invite.",
      until: { appear: '[data-tour="invite-ready"]' },
    },
    {
      target: '[data-tour="invite-ready"]',
      title: "Send it from your email",
      body: "Your email app opened with the invite written for you. Press send there. Or copy the link and text it to them.",
      button: "I sent it",
    },
  ],
  done: "Your invite is on its way. You'll see them on Team as soon as they join.",
};

const CHECKLIST: Lesson = {
  id: "checklist",
  name: "Start your checklist",
  sub: "Pick your first to-dos, give one to someone, check one off",
  minutes: 2,
  section: "tasks",
  steps: [
    {
      target: '[data-tour="suggestions"]',
      skipIf: ROW,
      title: "Start with suggestions",
      body: "Tick a few to-dos that matter now, then add them. Nothing's added until you say so.",
      until: { appear: ROW },
    },
    {
      target: [`${OPEN_ROW}[data-assigned="false"]`, OPEN_ROW],
      onlyIf: OPEN_ROW,
      title: "Give it to someone",
      body: "Every to-do can have a name on it. Tap Edit task, choose who's handling it under Assigned to, and save. Someone you've invited counts, even before they join.",
      until: { increase: `${ROW}[data-assigned="true"]` },
    },
    {
      target: OPEN_ROW,
      onlyIf: OPEN_ROW,
      title: "Check one off",
      body: "Done one of these already? Tap its box. Everyone helping sees it right away.",
      until: { decrease: OPEN_ROW },
    },
  ],
  done: "Your checklist is started, and everyone helping can see who's doing what.",
};

const MINE: Lesson = {
  id: "mine",
  name: "Find what's yours",
  sub: "See the to-dos with your name on them, and check one off",
  minutes: 1,
  section: "tasks",
  steps: [
    {
      target: '[data-tour="filter-mine"]',
      title: "This is the whole wedding's list",
      body: "Everyone's to-dos are here. Tap Assigned to me to see just yours.",
      until: { appear: '[data-tour="task-list"][data-filter="mine"]' },
    },
    {
      target: OPEN_ROW,
      onlyIf: OPEN_ROW,
      title: "Done something? Check it off",
      body: "Your own to-dos have a box you can tap. The couple sees it right away.",
      until: { decrease: OPEN_ROW },
    },
    {
      target: '[data-tour="task-list"]',
      skipIf: OPEN_ROW,
      title: "Nothing's yours yet",
      body: "When the couple gives you a to-do, it shows up here, and on Home under My tasks.",
      button: "Got it",
    },
  ],
  done: "Now you know where your to-dos live: Tasks, then Assigned to me.",
};

const PIPER: Lesson = {
  id: "piper",
  name: "Ask Piper",
  sub: "Your planning helper knows the whole plan",
  minutes: 1,
  section: "home",
  steps: [
    {
      target: '[data-tour="piper-open"]',
      title: "Meet Piper",
      body: "Piper knows the whole plan: dates, to-dos, the budget, who's coming. Tap Ask Piper.",
      until: { appear: '[data-tour="piper-panel"]' },
    },
    {
      target: '[data-tour="piper-panel"]',
      title: "Ask in plain words",
      body: "Tap one of the suggested questions, or type your own.",
      until: { appear: '[data-tour="piper-answer"]' },
    },
    {
      target: '[data-tour="piper-yes"]',
      onlyIf: '[data-tour="piper-yes"]',
      title: "Nothing changes until you say so",
      body: "Piper suggests, you decide. Tap Yes, do it, or No thanks.",
      until: { disappear: '[data-tour="piper-yes"]' },
    },
    {
      target: '[data-tour="piper-panel"]',
      skipIf: '[data-tour="piper-done"]',
      title: "Piper suggests, you decide",
      body: "When Piper offers to change something, it shows a Yes, do it button. Nothing changes until you tap it.",
      button: "Got it",
    },
  ],
  done: "Piper's in the corner of every page whenever you need it.",
};

/** The lessons for a role, in order. The inbox lesson comes in phase 2 (spec 006). */
export function lessonsFor(role: LessonRole): Lesson[] {
  return role === "helper" ? [MINE, PIPER] : [INVITE, CHECKLIST];
}

export function findLesson(role: LessonRole, id: string): Lesson | undefined {
  return lessonsFor(role).find((l) => l.id === id);
}
