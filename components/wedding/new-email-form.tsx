"use client";

import { PenLine } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { sendNewEmailAction, type NewEmailFormState } from "@/app/actions";
import {
  Field,
  FormMessage,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/wedding/ui";
import {
  MESSAGE_MAX,
  NEW_EMAIL_MESSAGES,
  SUBJECT_MAX,
} from "@/lib/email/new-email";

/**
 * New email on the Inbox (spec 004, step 6a). Only rendered for the couple and planners (N1).
 * A refused or failed send keeps everything typed and moves focus to the field at fault (N6).
 */
export function NewEmailForm({
  weddingId,
  title,
}: {
  weddingId: string;
  /** The couple's names, which the email goes out under. */
  title: string;
}) {
  const [open, setOpen] = useState(false);
  const [sentNote, setSentNote] = useState<string | undefined>();
  const [state, formAction, pending] = useActionState<
    NewEmailFormState,
    FormData
  >(async (prev, form) => {
    try {
      const next = await sendNewEmailAction(prev, form);
      // A send that worked closes the form and says where it went (N5).
      if (next.sentTo) {
        setOpen(false);
        setSentNote(next.message);
      }
      return next;
    } catch {
      return {
        error: NEW_EMAIL_MESSAGES.offline,
        values: {
          to: String(form.get("to") ?? ""),
          subject: String(form.get("subject") ?? ""),
          message: String(form.get("message") ?? ""),
        },
      };
    }
  }, {});
  const toRef = useRef<HTMLInputElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);

  // After a send that worked, focus returns to New email; an error focuses its field.
  useEffect(() => {
    if (state.sentTo) {
      openRef.current?.focus();
    } else if (state.field) {
      ({ to: toRef, subject: subjectRef, message: messageRef })[
        state.field
      ].current?.focus();
    }
  }, [state]);

  if (!open)
    return (
      <div className="space-y-3">
        <button
          ref={openRef}
          type="button"
          onClick={() => {
            setSentNote(undefined);
            setOpen(true);
          }}
          className={primaryButtonClass}
        >
          <PenLine className="mr-2 h-5 w-5" aria-hidden="true" />
          New email
        </button>
        <FormMessage message={sentNote} />
      </div>
    );

  const values = state.sentTo ? undefined : state.values;
  const invalid = (field: NewEmailFormState["field"]) =>
    state.field === field ? true : undefined;

  return (
    <form
      action={formAction}
      className="space-y-4 rounded-[24px] border border-[#ead9de] bg-white p-5 sm:p-6"
      aria-labelledby="new-email-title"
    >
      <h2 id="new-email-title" className="text-xl font-bold text-[#35151f]">
        New email
      </h2>
      <p className="text-base text-[#695b60]">
        It goes out from {title} at your wedding address, so their reply lands
        here for everyone helping you.
      </p>
      <input type="hidden" name="weddingId" value={weddingId} />
      <Field label="To">
        <input
          ref={toRef}
          name="to"
          type="email"
          required
          autoComplete="off"
          placeholder="hello@bloomflorals.example.com"
          defaultValue={values?.to}
          aria-invalid={invalid("to")}
          className={inputClass}
        />
      </Field>
      <Field label="Subject">
        <input
          ref={subjectRef}
          name="subject"
          required
          maxLength={SUBJECT_MAX}
          defaultValue={values?.subject}
          aria-invalid={invalid("subject")}
          className={inputClass}
        />
      </Field>
      <Field label="Message">
        <textarea
          ref={messageRef}
          name="message"
          required
          rows={8}
          maxLength={MESSAGE_MAX}
          defaultValue={values?.message}
          aria-invalid={invalid("message")}
          className={`${inputClass} py-3 leading-relaxed`}
        />
      </Field>
      <FormMessage error={state.sentTo ? undefined : state.error} />
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "Sending..." : "Send"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className={secondaryButtonClass}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
