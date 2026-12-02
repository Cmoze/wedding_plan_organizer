-- Spec 004, step 6a: write a new email from the Inbox (approved by the builder 2026-12-02).
--
-- A sent email is saved in `emails` next to received mail, so everyone in the wedding can read
-- what was sent (the Inbox's Sent tab). Received mail is still saved only by the inbound
-- webhook with the service role; members may add only their own sent emails.

-- emails: which way it went, and who sent it ------------------------------------

alter table public.emails
  add column direction text not null default 'received'
    check (direction in ('received', 'sent')),
  add column sent_by uuid references auth.users (id) on delete set null;

create index emails_wedding_id_direction_received_at_idx
  on public.emails (wedding_id, direction, received_at desc);

-- The couple and planners save the email they just sent, as themselves.
create policy "editors save their own sent emails" on public.emails
  for insert to authenticated
  with check (
    (select private.can_edit(wedding_id))
    and direction = 'sent'
    and sent_by = (select auth.uid())
  );

-- Members name only the columns a sent email needs; everything else takes its default.
revoke insert on public.emails from authenticated;
grant insert (wedding_id, from_address, from_name, to_address, subject, body_text,
  body_html, direction, sent_by, is_read)
  on public.emails to authenticated;

-- email_sends: point at the sent email, so a bounce shows on it ----------------

alter table public.email_sends
  add column email_id uuid references public.emails (id) on delete set null;
create index email_sends_email_id_idx on public.email_sends (email_id);

-- Same rule as before, plus: a linked email must be a sent email in the same wedding.
drop policy "editors record their own sends" on public.email_sends;
create policy "editors record their own sends" on public.email_sends
  for insert to authenticated
  with check (
    (select private.can_edit(wedding_id))
    and sent_by = (select auth.uid())
    and status = 'sent'
    and (
      invite_id is null
      or exists (
        select 1 from public.invites i
        where i.id = invite_id and i.wedding_id = email_sends.wedding_id
      )
    )
    and (
      email_id is null
      or exists (
        select 1 from public.emails e
        where e.id = email_id
          and e.wedding_id = email_sends.wedding_id
          and e.direction = 'sent'
      )
    )
  );

grant insert (email_id) on public.email_sends to authenticated;
