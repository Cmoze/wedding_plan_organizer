"use client";

import { PenLine, Reply, Sparkles } from "lucide-react";
import {
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  sendNewEmailAction,
  sendReplyEmailAction,
  type NewEmailFormState,
} from "@/app/actions";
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
import { DraftRequestGuard } from "@/lib/ai/draft-field";

type ComposerAction = (
  prev: NewEmailFormState,
  form: FormData,
) => Promise<NewEmailFormState>;

function EmailComposer({
  weddingId,
  title,
  action,
  buttonLabel,
  heading,
  icon,
  defaultTo,
  defaultSubject,
  draftEmailId,
  extraFields,
}: {
  weddingId: string;
  title: string;
  action: ComposerAction;
  buttonLabel: string;
  heading: string;
  icon: ReactNode;
  defaultTo?: string;
  defaultSubject?: string;
  draftEmailId?: string;
  extraFields?: ReactNode;
}) {
  const headingId = useId();
  const [open, setOpen] = useState(false);
  const [sentNote, setSentNote] = useState<string | undefined>();
  const [messageValue, setMessageValue] = useState("");
  const [drafting, setDrafting] = useState(false);
  const [draftStatus, setDraftStatus] = useState("");
  const [draftError, setDraftError] = useState("");
  const [state, formAction, pending] = useActionState<
    NewEmailFormState,
    FormData
  >(async (prev, form) => {
    try {
      const next = await action(prev, form);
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
  const draftGuard = useRef(new DraftRequestGuard());
  const messageId = useId();

  async function draftWithPiper() {
    const message = messageRef.current;
    if (
      !draftEmailId ||
      !message ||
      message.value !== "" ||
      !draftGuard.current.start()
    )
      return;

    setDrafting(true);
    setDraftStatus("");
    setDraftError("");
    try {
      const response = await fetch("/api/ai/email-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emailId: draftEmailId }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data.reply !== "string" || !data.reply.trim())
        throw new Error("Piper couldn't draft a reply.");

      const result = draftGuard.current.apply(
        messageRef.current?.value ?? "",
        data.reply,
      );
      if (!result.added) {
        setMessageValue(result.value);
        setDraftStatus(
          result.value === "" && draftGuard.current.inputChanged()
            ? "Your reply changed while Piper was working."
            : "Your reply stayed as you wrote it.",
        );
        return;
      }
      message.value = result.value;
      setMessageValue(result.value);
      setDraftStatus("Draft added to your reply.");
    } catch {
      setDraftError("Piper couldn't draft a reply. You can write it yourself.");
    } finally {
      draftGuard.current.finish();
      setDrafting(false);
    }
  }

  // After a send that worked, focus returns to the trigger; an error focuses its field.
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
            setMessageValue(state.sentTo ? "" : (state.values?.message ?? ""));
            setDraftStatus("");
            setDraftError("");
            setOpen(true);
          }}
          className={primaryButtonClass}
        >
          {icon}
          {buttonLabel}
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
      aria-labelledby={headingId}
    >
      <h2 id={headingId} className="text-xl font-bold text-[#35151f]">
        {heading}
      </h2>
      <p className="text-base text-[#695b60]">
        It goes out from {title} at your wedding address, so their reply lands
        here for everyone helping you.
      </p>
      <input type="hidden" name="weddingId" value={weddingId} />
      {extraFields}
      <Field label="To">
        <input
          ref={toRef}
          name="to"
          type="email"
          required
          autoComplete="off"
          placeholder="hello@bloomflorals.example.com"
          defaultValue={values?.to ?? defaultTo}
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
          defaultValue={values?.subject ?? defaultSubject}
          aria-invalid={invalid("subject")}
          className={inputClass}
        />
      </Field>
      <div>
        <label
          htmlFor={messageId}
          className="mb-1.5 block text-base font-semibold text-[#4b2734]"
        >
          Message
        </label>
        {draftEmailId && (
          <div className="mb-2">
            <button
              type="button"
              onClick={draftWithPiper}
              disabled={drafting || messageValue !== ""}
              aria-busy={drafting || undefined}
              aria-describedby={
                messageValue !== "" ? `${messageId}-hint` : undefined
              }
              className={`${secondaryButtonClass} w-full justify-start sm:w-auto`}
            >
              <Sparkles className="mr-2 h-5 w-5" aria-hidden="true" />
              {drafting ? "Piper is drafting..." : "Draft with Piper"}
            </button>
            {messageValue !== "" && (
              <p
                id={`${messageId}-hint`}
                className="mt-1 text-sm text-[#806c74]"
              >
                Clear your reply to ask Piper for a draft.
              </p>
            )}
          </div>
        )}
        <textarea
          ref={messageRef}
          id={messageId}
          name="message"
          required
          rows={8}
          maxLength={MESSAGE_MAX}
          value={messageValue}
          onChange={(event) => {
            draftGuard.current.noteInputChange();
            setMessageValue(event.target.value);
          }}
          aria-invalid={invalid("message")}
          className={`${inputClass} py-3 leading-relaxed`}
        />
      </div>
      {draftEmailId && (
        <>
          {draftError && (
            <p
              role="alert"
              className="rounded-xl bg-[#f8e7dc] px-4 py-3 text-base text-[#8a3f1d]"
            >
              {draftError}
            </p>
          )}
          <p role="status" aria-live="polite" className="sr-only">
            {draftStatus}
          </p>
        </>
      )}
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
  return (
    <EmailComposer
      weddingId={weddingId}
      title={title}
      action={sendNewEmailAction}
      buttonLabel="New email"
      heading="New email"
      icon={<PenLine className="mr-2 h-5 w-5" aria-hidden="true" />}
    />
  );
}

/**
 * Reply form on an email page (spec 004, step 5). Couple and planners only.
 */
export function ReplyForm({
  weddingId,
  emailId,
  title,
  defaultTo,
  defaultSubject,
  draftEmailId,
}: {
  weddingId: string;
  emailId: string;
  title: string;
  defaultTo: string;
  defaultSubject: string;
  draftEmailId?: string;
}) {
  return (
    <EmailComposer
      weddingId={weddingId}
      title={title}
      action={sendReplyEmailAction}
      buttonLabel="Reply"
      heading="Reply"
      icon={<Reply className="mr-2 h-5 w-5" aria-hidden="true" />}
      defaultTo={defaultTo}
      defaultSubject={defaultSubject}
      draftEmailId={draftEmailId}
      extraFields={<input type="hidden" name="emailId" value={emailId} />}
    />
  );
}
