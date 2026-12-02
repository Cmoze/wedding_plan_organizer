"use client";

import { useActionState } from "react";
import { setEmailNotificationsAction, type FormState } from "@/app/actions";
import {
  Badge,
  FormMessage,
  secondaryButtonClass,
} from "@/components/wedding/ui";

/**
 * Lets any member toggle email notifications for themselves in this wedding (spec 008).
 */
export function EmailNotificationsToggle({
  weddingId,
  enabled,
}: {
  weddingId: string;
  enabled: boolean;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    setEmailNotificationsAction,
    {},
  );
  return (
    <form action={action} className="mt-4 space-y-3">
      <input type="hidden" name="weddingId" value={weddingId} />
      <input type="hidden" name="enabled" value={String(!enabled)} />
      <div className="flex flex-wrap items-center gap-3">
        <Badge tone={enabled ? "good" : "neutral"}>
          {enabled ? "On" : "Off"}
        </Badge>
        <button
          type="submit"
          disabled={pending}
          className={secondaryButtonClass}
        >
          {pending ? "Saving..." : enabled ? "Turn off" : "Turn on"}
        </button>
      </div>
      <FormMessage error={state.error} message={state.message} />
    </form>
  );
}
