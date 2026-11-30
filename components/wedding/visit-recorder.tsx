"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/db/supabase/browser";
import { recordVisit } from "@/lib/db/usage";

/**
 * Records a visit for the pilot usage report (spec 005): when a section opens, and when the
 * tab comes back into view (someone returning to a tab they left open). Never blocks or
 * shows anything; a failed write is only logged.
 */
export function VisitRecorder({
  weddingId,
  section,
}: {
  weddingId: string;
  section: string;
}) {
  useEffect(() => {
    const db = createClient();
    const record = () => {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      recordVisit(db, { weddingId, section, timeZone }).catch((error) =>
        console.warn("Couldn't record visit", error),
      );
    };
    record();
    const onVisible = () => {
      if (document.visibilityState === "visible") record();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [weddingId, section]);
  return null;
}
