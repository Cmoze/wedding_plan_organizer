import { ArrowLeft, Paperclip, Trash2 } from "lucide-react";
import Link from "next/link";
import { deleteEmailAction } from "@/app/actions";
import { userName, type WeddingContext } from "@/components/wedding/context";
import { weddingTitle } from "@/components/wedding/format";
import {
  CopyButton,
  EmailHtmlFrame,
  EmailSuggestions,
  InboxQuery,
  LocalDateTime,
} from "@/components/wedding/inbox-client";
import { NewEmailForm, ReplyForm } from "@/components/wedding/new-email-form";
import {
  Badge,
  Card,
  CardTitle,
  EmptyState,
  quietButtonClass,
  secondaryButtonClass,
} from "@/components/wedding/ui";
import {
  getEmail,
  getEmailAttachmentUrl,
  getEmails,
  getEmailThread,
  markEmailRead,
  type Email,
  type EmailDirection,
  type EmailSummary,
} from "@/lib/db/emails";
import { getBouncedEmailIds } from "@/lib/db/email-sends";
import { cleanEmailText } from "@/lib/email/display";
import { weddingInboxAddress } from "@/lib/email/domains";
import { replyRecipient, replySubject } from "@/lib/email/threading";

/** The couple and planners can send (spec 004, N1); everyone can read both tabs (N8). */
export async function InboxSection({
  ctx,
  emailId,
  tab,
}: {
  ctx: WeddingContext;
  emailId?: string;
  tab?: string;
}) {
  const address = weddingInboxAddress(ctx.wedding.email_slug);
  const bounced = await getBouncedEmailIds(ctx.db, ctx.wedding.id).catch(
    () => new Set<string>(),
  );
  if (emailId) {
    const email = await getEmail(ctx.db, emailId).catch(() => null);
    if (email && email.wedding_id === ctx.wedding.id) {
      const thread = await getEmailThread(ctx.db, ctx.wedding.id, email).catch(
        () => [email],
      );
      return (
        <EmailView ctx={ctx} email={email} thread={thread} bounced={bounced} />
      );
    }
  }
  const direction: EmailDirection = tab === "sent" ? "sent" : "received";
  const emails = await getEmails(ctx.db, ctx.wedding.id, direction);

  return (
    <div className="mt-10 space-y-6">
      <ForwardingCard address={address} canEdit={ctx.canEdit} />
      {ctx.canEdit && (
        <NewEmailForm
          weddingId={ctx.wedding.id}
          title={weddingTitle(ctx.wedding)}
        />
      )}
      <InboxTabs active={direction} />
      {direction === "sent" ? (
        <SentList ctx={ctx} emails={emails} bounced={bounced} />
      ) : (
        <ReceivedList ctx={ctx} emails={emails} />
      )}
    </div>
  );
}

function InboxTabs({ active }: { active: EmailDirection }) {
  const tabs: { key: EmailDirection; label: string; href: string }[] = [
    { key: "received", label: "Received", href: "/?section=inbox" },
    { key: "sent", label: "Sent", href: "/?section=inbox&tab=sent" },
  ];
  return (
    <nav aria-label="Inbox" className="flex gap-2">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === active ? "page" : undefined}
          className={`inline-flex min-h-12 items-center rounded-xl px-5 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8c3c58] ${
            t.key === active
              ? "bg-[#6f1d37] text-white"
              : "border border-[#ddcbd1] bg-white text-[#6f1d37] hover:bg-[#fbf3f5]"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

function SentList({
  ctx,
  emails,
  bounced,
}: {
  ctx: WeddingContext;
  emails: EmailSummary[];
  bounced: Set<string>;
}) {
  if (emails.length === 0)
    return (
      <EmptyState title="Nothing sent yet">
        {ctx.canEdit
          ? "Emails you write with New email show up here, so everyone helping can see them."
          : "Emails the couple or a planner write from here will show up in this list."}
      </EmptyState>
    );
  return (
    <Card>
      <CardTitle>Sent</CardTitle>
      <ul className="mt-3 divide-y divide-[#f0e8ea]">
        {emails.map((e) => (
          <li key={e.id}>
            <Link
              href={`/?section=inbox&email=${e.id}`}
              className="-mx-3 flex flex-wrap items-baseline gap-x-4 gap-y-1 rounded-xl px-3 py-4 hover:bg-[#f6f7f3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8c3c58]"
            >
              <span className="min-w-0 flex-1 text-lg text-[#35151f]">
                {e.subject || "(no subject)"}
                <span className="block text-base break-words text-[#695b60]">
                  To {e.to_address}
                  {userName(ctx, e.sent_by) &&
                    ` · Sent by ${userName(ctx, e.sent_by)}`}
                </span>
                {bounced.has(e.id) && (
                  <span className="mt-1 block">
                    <Badge tone="warn">Didn&apos;t go through</Badge>
                  </span>
                )}
              </span>
              <span className="text-base text-[#806c74]">
                <LocalDateTime iso={e.received_at} timeZone={ctx.timeZone} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function ReceivedList({
  ctx,
  emails,
}: {
  ctx: WeddingContext;
  emails: EmailSummary[];
}) {
  const unread = emails.filter((e) => !e.is_read).length;
  return (
    <>
      {emails.length === 0 ? (
        <EmptyState title="No emails yet">
          Forward a vendor email to your wedding address above and it will show
          up here.
        </EmptyState>
      ) : (
        <>
          {ctx.canEdit && (
            <InboxQuery
              weddingId={ctx.wedding.id}
              emailSubjects={Object.fromEntries(
                emails.map((e) => [e.id, e.subject]),
              )}
            />
          )}
          <Card>
            <CardTitle>
              Emails{" "}
              {unread > 0 && (
                <span className="ml-1 align-middle">
                  <Badge tone="info">{unread} new</Badge>
                </span>
              )}
            </CardTitle>
            <ul className="mt-3 divide-y divide-[#f0e8ea]">
              {emails.map((e) => (
                <li key={e.id}>
                  <Link
                    href={`/?section=inbox&email=${e.id}`}
                    className="-mx-3 flex flex-wrap items-baseline gap-x-4 gap-y-1 rounded-xl px-3 py-4 hover:bg-[#f6f7f3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8c3c58]"
                  >
                    <span
                      className={`min-w-0 flex-1 text-lg ${e.is_read ? "text-[#65555c]" : "font-bold text-[#35151f]"}`}
                    >
                      {!e.is_read && <span className="sr-only">New: </span>}
                      {e.subject || "(no subject)"}
                      <span className="block text-base font-normal text-[#695b60]">
                        {e.from_name || e.from_address}
                      </span>
                    </span>
                    <span className="text-base text-[#806c74]">
                      <LocalDateTime
                        iso={e.received_at}
                        timeZone={ctx.timeZone}
                      />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
    </>
  );
}

async function EmailView({
  ctx,
  email,
  thread,
  bounced,
}: {
  ctx: WeddingContext;
  email: Email;
  thread: Email[];
  bounced: Set<string>;
}) {
  const fromSentTab = email.direction === "sent";
  if (ctx.canEdit) {
    await Promise.all(
      thread
        .filter((m) => !m.is_read && m.direction === "received")
        .map((m) => markEmailRead(ctx.db, m.id).catch(() => undefined)),
    );
  }

  const messages = await Promise.all(
    thread.map(async (message) => {
      const paths = Array.isArray(message.attachments)
        ? message.attachments.filter((p): p is string => typeof p === "string")
        : [];
      const attachments = await Promise.all(
        paths.map(async (path) => ({
          name: path
            .split("/")
            .pop()!
            .replace(/^[0-9a-f-]{36}-/, ""),
          url: await getEmailAttachmentUrl(ctx.db, path).catch(() => null),
        })),
      );
      // There's no vendors screen yet, so a vendor link is shown without a link.
      const links = [
        message.linked_budget_item_id && { label: "Budget", section: "budget" },
        message.linked_task_id && { label: "Checklist", section: "tasks" },
        message.linked_vendor_id && { label: "Vendors" },
      ].filter((l): l is { label: string; section?: string } => !!l);
      return { message, attachments, links };
    }),
  );

  const latest = thread[thread.length - 1] ?? email;
  const suggestEmail =
    email.direction === "received"
      ? email
      : [...thread].reverse().find((m) => m.direction === "received");

  return (
    <div className="mt-10 space-y-6">
      <Link
        href={fromSentTab ? "/?section=inbox&tab=sent" : "/?section=inbox"}
        className={secondaryButtonClass}
      >
        <ArrowLeft className="mr-2 h-5 w-5" aria-hidden="true" />
        {fromSentTab ? "Sent emails" : "All emails"}
      </Link>

      {messages.map(({ message, attachments, links }, index) => {
        const isSent = message.direction === "sent";
        return (
          <Card key={message.id}>
            <div className="flex flex-wrap items-start gap-4">
              <div className="min-w-0 flex-1">
                {index === 0 ? (
                  <h2 className="text-2xl font-bold text-[#35151f]">
                    {message.subject || "(no subject)"}
                  </h2>
                ) : (
                  <p className="text-lg font-bold text-[#35151f]">
                    {message.subject || "(no subject)"}
                  </p>
                )}
                {isSent ? (
                  <p className="mt-2 text-base break-words text-[#695b60]">
                    To{" "}
                    <span className="font-semibold text-[#4b2734]">
                      {message.to_address}
                    </span>
                    {userName(ctx, message.sent_by) &&
                      ` · Sent by ${userName(ctx, message.sent_by)}`}
                  </p>
                ) : (
                  <p className="mt-2 text-base text-[#695b60]">
                    From{" "}
                    <span className="font-semibold text-[#4b2734]">
                      {message.from_name
                        ? `${message.from_name} <${message.from_address}>`
                        : message.from_address}
                    </span>
                  </p>
                )}
                <p className="text-base text-[#806c74]">
                  <LocalDateTime
                    iso={message.received_at}
                    timeZone={ctx.timeZone}
                  />
                </p>
              </div>
              {ctx.canEdit && (
                <form action={deleteEmailAction}>
                  <input type="hidden" name="emailId" value={message.id} />
                  <button
                    type="submit"
                    aria-label="Delete this email"
                    className={quietButtonClass}
                  >
                    <Trash2 className="h-5 w-5" aria-hidden="true" />
                  </button>
                </form>
              )}
            </div>

            {links.length > 0 && (
              <p className="mt-4 flex flex-wrap items-center gap-2 text-base text-[#695b60]">
                Added to:
                {links.map((l) =>
                  l.section ? (
                    <Link key={l.label} href={`/?section=${l.section}`}>
                      <Badge tone="good">{l.label}</Badge>
                    </Link>
                  ) : (
                    <Badge key={l.label} tone="good">
                      {l.label}
                    </Badge>
                  ),
                )}
              </p>
            )}

            {bounced.has(message.id) && (
              <p
                role="status"
                className="mt-4 rounded-xl bg-[#f8e7dc] px-4 py-3 text-base text-[#8a3f1d]"
              >
                This address didn&apos;t accept your email. Check the address
                with them.
              </p>
            )}

            <div className="mt-6 border-t border-[#f0e8ea] pt-6">
              <EmailBody email={message} />
            </div>

            {attachments.length > 0 && (
              <ul className="mt-6 flex flex-wrap gap-3 border-t border-[#f0e8ea] pt-6">
                {attachments.map((a) => (
                  <li key={a.name}>
                    {a.url ? (
                      <a
                        href={a.url}
                        target="_blank"
                        rel="noreferrer"
                        className={secondaryButtonClass}
                      >
                        <Paperclip
                          className="mr-2 h-5 w-5"
                          aria-hidden="true"
                        />
                        {a.name}
                      </a>
                    ) : (
                      <span className="text-base text-[#806c74]">{a.name}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        );
      })}

      {ctx.canEdit && (
        <ReplyForm
          weddingId={ctx.wedding.id}
          emailId={latest.id}
          title={weddingTitle(ctx.wedding)}
          defaultTo={replyRecipient(thread, email)}
          defaultSubject={replySubject(latest.subject || email.subject)}
          draftEmailId={suggestEmail ? latest.id : undefined}
        />
      )}

      {ctx.canEdit && suggestEmail && (
        <EmailSuggestions
          weddingId={ctx.wedding.id}
          emailId={suggestEmail.id}
        />
      )}
    </div>
  );
}

/**
 * The HTML version when there is one, so logos and layout look like the sender meant them; otherwise
 * the plain text, tidied of image placeholders and tracking links.
 */
function EmailBody({ email }: { email: Email }) {
  if (email.body_html?.trim()) return <EmailHtmlFrame html={email.body_html} />;
  const text = cleanEmailText(email.body_text ?? "");
  if (text)
    return (
      <div className="text-lg leading-relaxed break-words whitespace-pre-wrap text-[#4b2734]">
        {text}
      </div>
    );
  return <p className="text-base text-[#806c74]">This email has no text.</p>;
}

function ForwardingCard({
  address,
  canEdit,
}: {
  address: string | null;
  canEdit: boolean;
}) {
  const at = address?.lastIndexOf("@") ?? -1;
  return (
    <Card className="bg-[#f6f7f1]">
      <CardTitle>Your wedding email address</CardTitle>
      {address ? (
        <>
          <p className="mt-2 text-base text-[#695b60]">
            Forward any vendor email here, or give it to vendors directly.
            Forward registry &quot;someone bought you a gift&quot; emails too,
            and Piper can add them to your gift list. Everyone on your wedding
            team will see them in this inbox.
            {canEdit &&
              " When someone replies to an invite you sent from Team, their reply shows up here too."}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <code className="rounded-xl border border-[#ddcbd1] bg-white px-4 py-3 text-lg font-semibold wrap-anywhere text-[#35151f]">
              {/* Wraps at the "@" on a phone: "maya-jordan" / "@mail.togetherwed.com". */}
              {at > 0 ? (
                <>
                  {address.slice(0, at)}
                  <wbr />
                  {address.slice(at)}
                </>
              ) : (
                address
              )}
            </code>
            <CopyButton text={address} />
          </div>
          <ol className="mt-5 list-decimal space-y-1 pl-6 text-base text-[#65555c]">
            <li>Open the email from your vendor.</li>
            <li>
              Choose <strong>Forward</strong>.
            </li>
            <li>Paste this address in the &quot;To&quot; box and send.</li>
          </ol>
        </>
      ) : (
        <p className="mt-2 text-base text-[#695b60]">
          The wedding inbox isn&apos;t set up yet.
        </p>
      )}
    </Card>
  );
}
