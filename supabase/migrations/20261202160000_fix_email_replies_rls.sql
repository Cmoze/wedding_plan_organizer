-- Avoid self-referencing public.emails inside its own insert policy (SQLSTATE 42P17),
-- matching private.is_member / private.can_edit on public.members.

create function private.email_in_wedding(_email_id uuid, _wedding_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.emails e
    where e.id = _email_id
      and e.wedding_id = _wedding_id
  );
$$;

grant execute on function private.email_in_wedding(uuid, uuid)
  to authenticated, service_role;

drop policy "editors save their own sent emails" on public.emails;
create policy "editors save their own sent emails" on public.emails
  for insert to authenticated
  with check (
    (select private.can_edit(wedding_id))
    and direction = 'sent'
    and sent_by = (select auth.uid())
    and (
      in_reply_to_email_id is null
      or (select private.email_in_wedding(in_reply_to_email_id, wedding_id))
    )
    and (
      thread_id is null
      or (select private.email_in_wedding(thread_id, wedding_id))
    )
  );
