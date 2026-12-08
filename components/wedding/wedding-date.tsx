"use client";

import { CalendarDays } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { updateWeddingDateAction, type FormState } from "@/app/actions";
import { formatDate } from "@/components/wedding/format";

const lightButton =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-60";

/**
 * The wedding date under the names on Home. The couple and planners can change or clear it
 * in place (spec 010); helpers just see it.
 */
export function WeddingDate({
  weddingId,
  weddingDate,
  today,
  canEdit,
}: {
  weddingId: string;
  /** `YYYY-MM-DD`, or null when there's no date yet. */
  weddingDate: string | null;
  /** `YYYY-MM-DD` in the viewer's zone: the earliest date the picker offers. */
  today: string;
  canEdit: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState<FormState, FormData>(
    updateWeddingDateAction,
    {},
  );
  // Close the form once a save goes through.
  const [seenState, setSeenState] = useState(state);
  if (seenState !== state) {
    setSeenState(state);
    if (state.message) setEditing(false);
  }

  // The last error stays in `state`; show it only if it came after this form opened.
  const [openedWith, setOpenedWith] = useState<FormState | null>(null);
  const error = state !== openedWith ? state.error : undefined;

  // Put focus back on the button when the form closes, so keyboard users don't lose their place.
  const button = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  useEffect(() => {
    if (wasEditing.current && !editing) button.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  const label = weddingDate
    ? formatDate(weddingDate)
    : "Choose your wedding date when you’re ready";

  if (editing) {
    return (
      <form
        action={action}
        onKeyDown={(e) => {
          if (e.key === "Escape") setEditing(false);
        }}
        className="mt-3 flex flex-wrap items-end gap-3"
      >
        <input type="hidden" name="weddingId" value={weddingId} />
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-[#f3e8ec]">
          Wedding date
          <input
            name="weddingDate"
            type="date"
            min={today}
            // A date that has passed can't be saved again, so start blank instead.
            defaultValue={
              weddingDate && weddingDate >= today ? weddingDate : ""
            }
            autoFocus
            disabled={pending}
            aria-describedby={error ? "wedding-date-error" : undefined}
            className="min-h-11 rounded-xl border border-white/40 bg-white px-3 text-base text-[#35151f]"
          />
        </label>
        <button
          type="submit"
          disabled={pending}
          className={`${lightButton} bg-white text-[#6f1d37] hover:bg-[#f3e8ec]`}
        >
          {pending ? "Saving..." : "Save"}
        </button>
        <button
          type="button"
          onClick={() => setEditing(false)}
          disabled={pending}
          className={`${lightButton} border border-white/35 text-white hover:bg-white/10`}
        >
          Cancel
        </button>
        <p className="w-full text-sm text-[#f0dce3]">
          Leave it blank if you haven’t picked one yet.
        </p>
        {error && (
          <p
            id="wedding-date-error"
            role="alert"
            className="w-full rounded-xl bg-white px-4 py-2 text-sm font-semibold text-[#9f1f3d]"
          >
            {error}
          </p>
        )}
      </form>
    );
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
      <p className="text-base text-[#f3e8ec] sm:text-lg">{label}</p>
      {canEdit && (
        <button
          ref={button}
          type="button"
          onClick={() => {
            setOpenedWith(state);
            setEditing(true);
          }}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-bold text-white underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <CalendarDays className="h-4 w-4" aria-hidden="true" />
          {weddingDate ? "Change date" : "Add date"}
        </button>
      )}
    </div>
  );
}
