import { describe, expect, it } from "vitest";
import { PAST_WEDDING_DATE, checkWeddingDate } from "./wedding-date";

describe("checkWeddingDate", () => {
  const today = "2026-12-07";

  it("treats blank as no date yet", () => {
    expect(checkWeddingDate("", today)).toEqual({ date: null });
    expect(checkWeddingDate("  ", today)).toEqual({ date: null });
    expect(checkWeddingDate(undefined, today)).toEqual({ date: null });
  });

  it("accepts today and later days", () => {
    expect(checkWeddingDate("2026-12-07", today)).toEqual({
      date: "2026-12-07",
    });
    expect(checkWeddingDate("2027-06-06", today)).toEqual({
      date: "2027-06-06",
    });
  });

  it("rejects a day that has passed", () => {
    expect(checkWeddingDate("2026-06-06", today)).toEqual({
      error: PAST_WEDDING_DATE,
    });
    expect(checkWeddingDate("2026-12-06", today)).toEqual({
      error: PAST_WEDDING_DATE,
    });
  });

  it("rejects text that isn't a date", () => {
    expect(checkWeddingDate("next June", today)).toHaveProperty("error");
    expect(checkWeddingDate("2027-13-45", today)).toHaveProperty("error");
  });
});
