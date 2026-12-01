"use client";

import { Check, CircleAlert, Copy, Send } from "lucide-react";
import {
  useActionState,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  acceptInviteAction,
  createInviteAction,
  sendInviteAgainAction,
  type FormState,
  type InviteFormState,
  type SendInviteState,
} from "@/app/actions";
import { ROLE_INFO } from "@/components/wedding/roles";
import {
  Field,
  FormMessage,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/wedding/ui";
import { inviteUrl } from "@/lib/db/invites";
import type { MemberRole } from "@/lib/db/weddings";
import { inviteResultPanel } from "@/components/wedding/invite-state";
import { INVITE_MESSAGES } from "@/lib/email/invite-messages";

/** The site's origin in the browser, "" while rendering on the server. */
function useOrigin() {
  return useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "",
  );
}

type InviteState = InviteFormState & {
  /** Counts Invite taps, so the fields and the result panel remount for each one. */
  attempt?: number;
};

/** Errors about the address itself send focus back to the email box (design 5). */
const ROLE_ERRORS: string[] = [
  INVITE_MESSAGES.coupleNotAllowed,
  INVITE_MESSAGES.notAllowed,
];

export function InviteForm({
  weddingId,
  roles,
  defaultRole = "helper",
  paused = false,
}: {
  weddingId: string;
  roles: MemberRole[];
  defaultRole?: MemberRole;
  /** Sending is paused for the wedding (known on load): no Send again. */
  paused?: boolean;
}) {
  const [state, action, pending] = useActionState<InviteState, FormData>(
    async (prev, form) => {
      const attempt = (prev.attempt ?? 0) + 1;
      try {
        return { ...(await createInviteAction(prev, form)), attempt };
      } catch {
        // The request itself failed (offline). Keep what they typed.
        const role = roles.find((r) => r === form.get("role")) ?? defaultRole;
        return {
          error: INVITE_MESSAGES.offline,
          values: { email: String(form.get("email") ?? ""), role },
          attempt,
        };
      }
    },
    {},
  );
  const emailRef = useRef<HTMLInputElement>(null);
  const attempt = state.attempt ?? 0;
  const addressError =
    state.error && !ROLE_ERRORS.includes(state.error) ? state.error : undefined;
  const kept = state.error ? state.values : undefined;

  useEffect(() => {
    if (addressError) emailRef.current?.focus();
  }, [attempt, addressError]);

  return (
    <div className="mt-4 space-y-5" data-tour="invite-form">
      <form
        action={action}
        aria-busy={pending || undefined}
        className="grid gap-4 sm:grid-cols-[1.4fr_1fr_auto]"
      >
        <input type="hidden" name="weddingId" value={weddingId} />
        <Field label="Their email">
          <input
            // Remount with what they typed: React resets the form after its action runs.
            key={`email-${attempt}`}
            ref={emailRef}
            name="email"
            type="email"
            required
            autoComplete="off"
            defaultValue={kept?.email ?? ""}
            aria-invalid={addressError ? true : undefined}
            aria-describedby={state.error ? "invite-error" : undefined}
            className={inputClass}
            placeholder="aunt.linda@example.com"
          />
        </Field>
        <Field label="What they can do">
          <select
            key={`role-${attempt}`}
            name="role"
            defaultValue={kept?.role ?? defaultRole}
            className={inputClass}
          >
            {roles.map((r) => (
              <option key={r} value={r}>
                {ROLE_INFO[r].label}
              </option>
            ))}
          </select>
        </Field>
        <div className="flex items-end">
          <button
            type="submit"
            disabled={pending}
            className={`${primaryButtonClass} w-full`}
          >
            {pending ? "Sending..." : "Invite"}
          </button>
        </div>
      </form>
      <ul className="space-y-1 text-base text-[#695b60]">
        {roles.map((r) => (
          <li key={r}>
            <span className="font-semibold text-[#4b2734]">
              {ROLE_INFO[r].label}:
            </span>{" "}
            {ROLE_INFO[r].description}
          </li>
        ))}
      </ul>
      <div id="invite-error">
        <FormMessage error={state.error} />
      </div>
      {state.invite && !pending && (
        <InviteResult
          key={attempt}
          invite={state.invite}
          sent={state.sent === true}
          notSent={state.notSent}
          paused={paused}
        />
      )}
    </div>
  );
}

/** The panel under the form after Invite: sent, or saved but not sent (design 2.5). */
function InviteResult({
  invite,
  sent,
  notSent,
  paused,
}: {
  invite: { id: string; token: string; email: string | null };
  sent: boolean;
  notSent?: string;
  paused: boolean;
}) {
  const [retry, retryAction, retrying] = useActionState<
    SendInviteState,
    FormData
  >(sendAgain, {});

  const panel = inviteResultPanel({ sent, notSent, retry, paused });

  if (panel.kind === "sent") {
    return (
      <div
        role="status"
        data-tour="invite-sent"
        className="space-y-3 rounded-2xl bg-[#f4e7eb] px-5 py-4 text-[#6f1d37]"
      >
        <p className="flex items-start gap-2 text-base font-semibold wrap-anywhere">
          <Check className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="min-w-0">Invite sent to {invite.email}.</span>
        </p>
        <p className="text-base">
          If they reply, you&apos;ll see it in your Inbox. Want to text it too?
        </p>
        <div className="flex flex-wrap gap-2">
          <CopyLinkButton token={invite.token} />
        </div>
      </div>
    );
  }

  return (
    <div
      role="alert"
      data-tour="invite-not-sent"
      className="space-y-3 rounded-2xl bg-[#f8e7dc] px-5 py-4 text-[#8a3f1d]"
    >
      <div className="flex items-start gap-2 text-base wrap-anywhere">
        <CircleAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <div className="min-w-0 space-y-1">
          {panel.lines.map((line, i) => (
            <p key={line} className={i === 0 ? "font-semibold" : undefined}>
              {line}
            </p>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {panel.sendAgain && (
          <form action={retryAction}>
            <input type="hidden" name="inviteId" value={invite.id} />
            <button
              type="submit"
              disabled={retrying}
              className={secondaryButtonClass}
            >
              <Send className="mr-2 h-5 w-5" aria-hidden="true" />
              {retrying ? "Sending..." : "Send again"}
            </button>
          </form>
        )}
        <CopyLinkButton token={invite.token} />
      </div>
    </div>
  );
}

/** Send again, turning a failed request (offline) into the design's message. */
async function sendAgain(
  prev: SendInviteState,
  form: FormData,
): Promise<SendInviteState> {
  try {
    return await sendInviteAgainAction(prev, form);
  } catch {
    return { error: INVITE_MESSAGES.offline };
  }
}

/**
 * Copy link, with "Copied" for 2 s. If the browser refuses the clipboard, the link shows as
 * text to copy by hand (design 3.2).
 */
export function CopyLinkButton({
  token,
  label,
}: {
  token: string;
  /** For rows, which repeat the button: names the address. */
  label?: string;
}) {
  const origin = useOrigin();
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const link = origin ? inviteUrl(origin, token) : "";

  return (
    <div className="min-w-0">
      <button
        type="button"
        aria-label={label}
        disabled={!origin}
        className={secondaryButtonClass}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(link);
            setFailed(false);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            setFailed(true);
          }
        }}
      >
        {copied ? (
          <Check className="mr-2 h-5 w-5" aria-hidden="true" />
        ) : (
          <Copy className="mr-2 h-5 w-5" aria-hidden="true" />
        )}
        <span aria-live="polite">{copied ? "Copied" : "Copy link"}</span>
      </button>
      {failed && (
        <div className="mt-2 space-y-1 text-base">
          <p className="font-mono text-sm break-all text-[#35151f] select-all">
            {link}
          </p>
          <p className="text-[#8a3f1d]">
            Couldn&apos;t copy. Press and hold the link to copy it.
          </p>
        </div>
      )}
    </div>
  );
}

/**
 * Send again and Copy link on a "Waiting to join" row (design 2.2, 3.3). `cancel` is the
 * row's Cancel invite form, kept last in the button row.
 */
export function InviteRowActions({
  invite,
  canSendAgain,
  cancel,
}: {
  invite: { id: string; token: string; email: string | null };
  canSendAgain: boolean;
  cancel: ReactNode;
}) {
  const [state, action, pending] = useActionState<SendInviteState, FormData>(
    sendAgain,
    {},
  );
  const copyRef = useRef<HTMLDivElement>(null);
  const showSendAgain = canSendAgain && !!invite.email && !state.bounced;

  useEffect(() => {
    // Send again just disappeared (bounced): keep focus in the row, on Copy link.
    if (state.bounced) copyRef.current?.querySelector("button")?.focus();
  }, [state.bounced]);

  return (
    <div className="min-w-0 space-y-2">
      <div className="flex flex-wrap items-start gap-2">
        {showSendAgain && (
          <form action={action}>
            <input type="hidden" name="inviteId" value={invite.id} />
            <button
              type="submit"
              disabled={pending}
              aria-label={`Send the invite to ${invite.email} again`}
              className={secondaryButtonClass}
            >
              <Send className="mr-2 h-5 w-5" aria-hidden="true" />
              {pending ? "Sending..." : "Send again"}
            </button>
          </form>
        )}
        <div ref={copyRef}>
          <CopyLinkButton
            token={invite.token}
            label={
              invite.email
                ? `Copy the invite link for ${invite.email}`
                : "Copy the invite link"
            }
          />
        </div>
        {cancel}
      </div>
      {!pending && (
        <div className="wrap-anywhere">
          <FormMessage error={state.error} message={state.message} />
        </div>
      )}
    </div>
  );
}

export function AcceptInviteForm({
  token,
  suggestedName,
}: {
  token: string;
  suggestedName: string;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    async (prev, form) => {
      const next = await acceptInviteAction(prev, form);
      // Navigate here, not in an effect: joining re-renders this page into its
      // "already joined" view, which unmounts the form.
      if (next.redirectTo) window.location.assign(next.redirectTo);
      return next;
    },
    {},
  );

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="invite" value={token} />
      <Field label="Your name" hint="How the rest of the team will see you.">
        <input
          name="displayName"
          defaultValue={suggestedName}
          autoComplete="name"
          className={inputClass}
        />
      </Field>
      <FormMessage error={state.error} />
      <button
        type="submit"
        disabled={pending || !!state.redirectTo}
        className={`${primaryButtonClass} w-full`}
      >
        {pending || state.redirectTo ? "Joining..." : "Join the wedding"}
      </button>
    </form>
  );
}
