/** Shown when someone picks a wedding date before today (spec 010). */
export const PAST_WEDDING_DATE = "Pick today or a later date.";

/**
 * Checks a wedding date typed into a form against `today` (both `YYYY-MM-DD`, today in the
 * viewer's zone). Blank means "no date yet". Returns the date to save, or an error to show.
 */
export function checkWeddingDate(
  value: string | null | undefined,
  today: string,
): { date: string | null } | { error: string } {
  const date = (value ?? "").trim();
  if (date === "") return { date: null };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)))
    return { error: "Pick a date from the calendar." };
  // ISO dates compare correctly as strings.
  if (date < today) return { error: PAST_WEDDING_DATE };
  return { date };
}
