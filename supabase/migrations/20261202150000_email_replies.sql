-- Spec 004, step 5: reply from the Inbox and thread conversations.
--
-- Adds in_reply_to_email_id and thread_id on public.emails so sent replies and vendor
-- follow-ups share one conversation thread.

alter table public.emails
  add column in_reply_to_email_id uuid references public.emails (id) on delete set null,
  add column thread_id uuid references public.emails (id) on delete set null;

create index emails_thread_id_received_at_idx
  on public.emails (thread_id, received_at asc)
  where thread_id is not null;

drop policy "editors save their own sent emails" on public.emails;
create policy "editors save their own sent emails" on public.emails
  for insert to authenticated
  with check (
    (select private.can_edit(wedding_id))
    and direction = 'sent'
    and sent_by = (select auth.uid())
    and (
      in_reply_to_email_id is null
      or exists (
        select 1 from public.emails parent
        where parent.id = in_reply_to_email_id
          and parent.wedding_id = emails.wedding_id
      )
    )
    and (
      thread_id is null
      or exists (
        select 1 from public.emails root
        where root.id = thread_id
          and root.wedding_id = emails.wedding_id
      )
    )
  );

grant insert (in_reply_to_email_id, thread_id, message_id)
  on public.emails to authenticated;
