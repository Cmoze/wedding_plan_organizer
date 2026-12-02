import {
  deleteInviteAction,
  removeMemberAction,
  switchWeddingAction,
} from "@/app/actions";
import {
  DeleteWeddingButton,
  RoleSelect,
} from "@/components/wedding/client-forms";
import { CircleAlert } from "lucide-react";
import type { WeddingContext } from "@/components/wedding/context";
import { formatDate, weddingTitle } from "@/components/wedding/format";
import { LocalDateTime } from "@/components/wedding/inbox-client";
import { inviteRowState } from "@/components/wedding/invite-state";
import {
  InviteForm,
  InviteRowActions,
} from "@/components/wedding/invite-forms";
import { EmailNotificationsToggle } from "@/components/wedding/notification-toggle";
import {
  hasCouple,
  invitableRoles,
  ROLE_INFO,
} from "@/components/wedding/roles";
import {
  Badge,
  Card,
  CardTitle,
  quietButtonClass,
  secondaryButtonClass,
} from "@/components/wedding/ui";
import {
  getLatestInviteSends,
  isSenderPaused,
  isSendingPaused,
} from "@/lib/db/email-sends";
import { listInvites } from "@/lib/db/invites";
import type { MemberRole, Wedding } from "@/lib/db/weddings";

const ROLES: MemberRole[] = ["couple", "planner", "helper"];

export async function TeamSection({
  ctx,
  weddings,
}: {
  ctx: WeddingContext;
  weddings: (Wedding & { role: MemberRole })[];
}) {
  const [invites, sends, weddingPaused, iAmPaused] = ctx.canEdit
    ? await Promise.all([
        listInvites(ctx.db, ctx.wedding.id),
        getLatestInviteSends(ctx.db, ctx.wedding.id),
        isSendingPaused(ctx.db, ctx.wedding.id),
        // A spam report on anything they sent pauses them everywhere (AC29).
        isSenderPaused(ctx.db, ctx.me.user_id),
      ])
    : [[], new Map(), false, false];
  const paused = weddingPaused || iAmPaused;
  const isCouple = ctx.me.role === "couple";
  const weddingHasCouple = hasCouple(ctx.members);
  const title = weddingTitle(ctx.wedding);
  const now = new Date().toISOString();

  return (
    <div className="mt-10 space-y-6">
      {ctx.canEdit ? (
        <Card>
          <CardTitle>
            {weddingHasCouple ? "Invite someone" : "Invite the couple"}
          </CardTitle>
          <p className="mt-1 text-base text-[#695b60]">
            {weddingHasCouple
              ? "Add their email and choose what they can do."
              : "Neither partner has joined yet. Invite them as Couple and they'll have full control once they join."}{" "}
            We&apos;ll email the invite for you, from {title}.
          </p>
          {paused && (
            <p className="mt-3 flex items-start gap-2 rounded-xl bg-[#f8e7dc] px-4 py-3 text-base text-[#8a3f1d]">
              <CircleAlert
                className="mt-0.5 h-5 w-5 shrink-0"
                aria-hidden="true"
              />
              <span>
                {weddingPaused
                  ? "Sending is paused for this wedding while we look into a problem. Invites are still saved, and you can copy the link and text it."
                  : "Sending is paused for you while we look into a problem. Your invites are still saved, and you can copy the link and text it."}
              </span>
            </p>
          )}
          <InviteForm
            weddingId={ctx.wedding.id}
            roles={invitableRoles(ctx.me.role, weddingHasCouple)}
            defaultRole={weddingHasCouple ? "helper" : "couple"}
            paused={paused}
          />
        </Card>
      ) : (
        <Card>
          <CardTitle>Want to bring someone in?</CardTitle>
          <p className="mt-1 text-base text-[#695b60]">
            Ask {title} or a planner to send them an invite.
          </p>
        </Card>
      )}

      {ctx.canEdit && invites.length > 0 && (
        <Card>
          <CardTitle>Waiting to join</CardTitle>
          <ul className="mt-4 divide-y divide-[#f0e8ea]">
            {invites.map((invite) => {
              const expired = invite.expires_at < now;
              const last = sends.get(invite.id);
              const row = inviteRowState({
                expired,
                email: invite.email,
                lastStatus: last?.status,
                paused,
              });
              const cancel = (
                <form action={deleteInviteAction}>
                  <input type="hidden" name="inviteId" value={invite.id} />
                  <button
                    type="submit"
                    aria-label={
                      invite.email
                        ? row.remove
                          ? `Remove the expired invite to ${invite.email}`
                          : `Cancel the invite to ${invite.email}`
                        : undefined
                    }
                    className={quietButtonClass}
                  >
                    {row.remove ? "Remove" : "Cancel invite"}
                  </button>
                </form>
              );
              return (
                <li
                  key={invite.id}
                  className="flex flex-col gap-3 py-4 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-lg font-semibold break-all text-[#35151f]">
                      {invite.email ?? "Anyone with the link"}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2 text-base text-[#806c74]">
                      <Badge>{ROLE_INFO[invite.role].label}</Badge>
                      {expired ? (
                        <Badge tone="warn">Expired</Badge>
                      ) : (
                        <>
                          {last && row.showSent && (
                            <span>
                              Sent{" "}
                              <LocalDateTime
                                iso={last.created_at}
                                timeZone={ctx.timeZone}
                              />
                            </span>
                          )}
                          <span>
                            Link works until {formatDate(invite.expires_at)}
                          </span>
                        </>
                      )}
                    </p>
                    {row.bounced && (
                      <div className="mt-2 text-base text-[#8a3f1d]">
                        <p className="flex items-start gap-2 font-semibold">
                          <CircleAlert
                            className="mt-0.5 h-5 w-5 shrink-0"
                            aria-hidden="true"
                          />
                          This address didn&apos;t accept your email.
                        </p>
                        <p className="mt-1 text-sm">
                          Check the address with them, or copy the link and text
                          it.
                        </p>
                      </div>
                    )}
                  </div>
                  {!row.copyLink ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {cancel}
                    </div>
                  ) : (
                    <InviteRowActions
                      invite={{
                        id: invite.id,
                        token: invite.token,
                        email: invite.email,
                      }}
                      canSendAgain={row.sendAgain}
                      cancel={cancel}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <Card>
        <CardTitle>Who&apos;s planning</CardTitle>
        <ul className="mt-4 divide-y divide-[#f0e8ea]">
          {ctx.members.map((m) => {
            const isMe = m.id === ctx.me.id;
            return (
              <li
                key={m.id}
                className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-lg font-semibold text-[#35151f]">
                    {m.display_name || "Unnamed"}
                    {isMe && (
                      <span className="ml-2 text-base font-normal text-[#806c74]">
                        (you)
                      </span>
                    )}
                  </p>
                  <p className="mt-1 text-base text-[#806c74]">
                    {ROLE_INFO[m.role].description}
                  </p>
                </div>
                {isCouple && !isMe ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <RoleSelect
                      memberId={m.id}
                      memberName={m.display_name || "this person"}
                      role={m.role}
                      options={ROLES.map((r) => ({
                        value: r,
                        label: ROLE_INFO[r].label,
                      }))}
                    />
                    <form action={removeMemberAction}>
                      <input type="hidden" name="memberId" value={m.id} />
                      <button type="submit" className={quietButtonClass}>
                        Remove
                      </button>
                    </form>
                  </div>
                ) : (
                  <Badge tone={m.role === "helper" ? "neutral" : "good"}>
                    {ROLE_INFO[m.role].label}
                  </Badge>
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      {!ctx.me.id.startsWith("admin-") && (
        <Card>
          <CardTitle>Email notifications</CardTitle>
          <p className="mt-1 text-base text-[#695b60]">
            {ctx.me.role === "couple"
              ? "Get an email when someone assigns you a to-do or joins the wedding, plus a short Friday summary when something needs a look."
              : ctx.me.role === "planner"
                ? "Get an email when someone assigns you a to-do or joins the wedding."
                : "Get an email when someone assigns you a to-do."}
          </p>
          <EmailNotificationsToggle
            weddingId={ctx.wedding.id}
            enabled={ctx.me.email_notifications}
          />
        </Card>
      )}

      {weddings.length > 1 && (
        <Card>
          <CardTitle>Your weddings</CardTitle>
          <p className="mt-1 text-base text-[#695b60]">
            You&apos;re on more than one wedding team. Switch between them here.
          </p>
          <ul className="mt-4 space-y-2">
            {weddings.map((w) => (
              <li key={w.id}>
                {w.id === ctx.wedding.id ? (
                  <p className="flex min-h-12 items-center gap-2 text-lg font-semibold text-[#35151f]">
                    {weddingTitle(w)} <Badge tone="good">Open now</Badge>
                  </p>
                ) : (
                  <form action={switchWeddingAction}>
                    <input type="hidden" name="weddingId" value={w.id} />
                    <button type="submit" className={secondaryButtonClass}>
                      Open {weddingTitle(w)}&apos;s wedding
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {isCouple && (
        <Card>
          <CardTitle>Danger zone</CardTitle>
          <p className="mt-1 text-base text-[#695b60]">
            Delete {title}&apos;s wedding and everything in it — guests, budget,
            tasks, the calendar, the inbox, all of it. This can&apos;t be
            undone.
          </p>
          <div className="mt-4">
            <DeleteWeddingButton weddingId={ctx.wedding.id} title={title} />
          </div>
        </Card>
      )}
    </div>
  );
}
