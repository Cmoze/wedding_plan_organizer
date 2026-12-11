/** Where the getting-started coach card goes on a wide screen (spec 006). Pure, so it's testable. */

export type Hole = { top: number; left: number; right: number; bottom: number };
export type CardBox = { top: number; left: number; width: number };

export const CARD_W = 360;
/** Narrowest the card gets when it has to squeeze beside a big target. */
export const MIN_CARD_W = 240;
const GAP = 16;
const EDGE = 12;

/**
 * Beside the sidebar, centred on the item; elsewhere below, then above, then beside on the
 * side with more room (narrower if needed), so it never covers what it points at when any
 * side has room for it.
 */
export function placeCoachCard(
  hole: Hole,
  vw: number,
  vh: number,
  h: number,
): CardBox {
  let top: number;
  let left = hole.left;
  let width = CARD_W;
  const roomRight = vw - EDGE - (hole.right + GAP);
  const roomLeft = hole.left - GAP - EDGE;

  if (hole.right < vw * 0.4 && roomRight > CARD_W) {
    left = hole.right + GAP;
    top = (hole.top + hole.bottom) / 2 - h / 2;
  } else if (hole.bottom + GAP + h < vh) top = hole.bottom + GAP;
  else if (hole.top - GAP - h > 0) top = hole.top - GAP - h;
  else if (Math.max(roomRight, roomLeft) >= MIN_CARD_W) {
    // A tall target, like the invite form at 1280×800 (F1): beside it, shrinking to fit.
    top = hole.top;
    if (roomRight >= roomLeft) {
      width = Math.min(CARD_W, roomRight);
      left = hole.right + GAP;
    } else {
      width = Math.min(CARD_W, roomLeft);
      left = hole.left - GAP - width;
    }
  } else {
    // No room anywhere: the bottom or top edge of the screen, whichever covers less of it.
    const bottomTop = vh - h - EDGE;
    const coverBottom = Math.max(0, hole.bottom - bottomTop);
    const coverTop = Math.max(0, EDGE + h - hole.top);
    top = coverBottom <= coverTop ? bottomTop : EDGE;
  }

  return {
    top: Math.max(EDGE, Math.min(top, vh - h - EDGE)),
    left: Math.max(EDGE, Math.min(left, vw - width - EDGE)),
    width,
  };
}
