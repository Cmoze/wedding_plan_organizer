import { describe, expect, it } from "vitest";
import {
  CARD_W,
  MIN_CARD_W,
  placeCoachCard,
  type CardBox,
  type Hole,
} from "@/lib/coach-placement";

function overlaps(card: CardBox, h: number, hole: Hole) {
  return (
    card.left < hole.right &&
    card.left + card.width > hole.left &&
    card.top < hole.bottom &&
    card.top + h > hole.top
  );
}

describe("placeCoachCard (spec 006)", () => {
  it("puts the card below a short target", () => {
    const hole = { top: 100, left: 300, right: 900, bottom: 200 };
    expect(placeCoachCard(hole, 1280, 800, 230)).toEqual({
      top: 216,
      left: 300,
      width: CARD_W,
    });
  });

  it("puts the card beside a sidebar item, centred on it", () => {
    const hole = { top: 300, left: 8, right: 250, bottom: 340 };
    const card = placeCoachCard(hole, 1280, 800, 230);
    expect(card.left).toBe(266);
    expect(overlaps(card, 230, hole)).toBe(false);
  });

  it("never covers a tall invite form at 1280×800 (F1)", () => {
    // The form fills the screen's height, so neither below nor above fits,
    // and the room on the left (beside the sidebar) is narrower than the card.
    const hole = { top: 96, left: 332, right: 1240, bottom: 792 };
    const card = placeCoachCard(hole, 1280, 800, 260);
    expect(overlaps(card, 260, hole)).toBe(false);
    expect(card.width).toBeGreaterThanOrEqual(MIN_CARD_W);
    expect(card.width).toBeLessThanOrEqual(CARD_W);
    expect(card.left).toBeGreaterThanOrEqual(12);
  });

  it("uses the side with more room for a tall target", () => {
    const hole = { top: 20, left: 40, right: 800, bottom: 780 };
    const card = placeCoachCard(hole, 1280, 800, 230);
    expect(card.left).toBe(816);
    expect(card.width).toBe(CARD_W);
    expect(overlaps(card, 230, hole)).toBe(false);
  });

  it("stays on screen when no side has room", () => {
    const hole = { top: 20, left: 20, right: 1260, bottom: 700 };
    const card = placeCoachCard(hole, 1280, 800, 230);
    expect(card.top).toBeGreaterThanOrEqual(12);
    expect(card.top + 230).toBeLessThanOrEqual(788);
    expect(card.left + card.width).toBeLessThanOrEqual(1268);
  });
});
