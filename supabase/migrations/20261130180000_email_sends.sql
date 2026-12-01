-- Spec 004, steps 2 and 3: invites that send themselves, and the inbox on two domains.
--
-- email_sends: one row per email Together sends (invites now, replies later). The daily cap
-- counts a wedding's rows from the last 24 hours; an invite's newest row is its "last sent";
-- a bounced row blocks that address for that wedding; a complained row pauses the wedding's
-- sending until the builder changes its status in the Supabase dashboard.
-- Per person too (AC28, AC29): at most 30 sends in 24 hours across all their weddings, and a
-- spam report on anything they sent pauses their sending in every wedding, cleared the same way.
--
-- emails.message_id: the received email's Message-ID header, so one message delivered twice
-- (sent to a wedding on both inbox domains) is saved once. Old rows stay null.

-- email_sends -----------------------------------------------------------------

create table public.email_sends (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings (id) on delete cascade,
  invite_id uuid references public.invites (id) on delete set null,
  to_address text not null check (to_address = lower(to_address)),
  sent_by uuid references auth.users (id) on delete set null default auth.uid(),
  provider_id text unique,
  status text not null default 'sent' check (status in ('sent', 'bounced', 'complained')),
  created_at timestamptz not null default now()
);
create index email_sends_wedding_id_created_at_idx
  on public.email_sends (wedding_id, created_at desc);
create index email_sends_wedding_id_to_address_idx
  on public.email_sends (wedding_id, to_address);
create index email_sends_invite_id_idx on public.email_sends (invite_id);
create index email_sends_sent_by_idx on public.email_sends (sent_by);

alter table public.email_sends enable row level security;

-- The couple and planners of the wedding can read its sends.
create policy "editors can read" on public.email_sends
  for select to authenticated
  using ((select private.can_edit(wedding_id)));

-- Everyone can read the sends they made themselves, in any wedding, so their own cap and
-- pause count across weddings (including ones they've since left).
create policy "senders can read their own sends" on public.email_sends
  for select to authenticated
  using (sent_by = (select auth.uid()));

-- The couple and planners record their own sends, as 'sent', for an invite in the same
-- wedding (or none). Nobody signed in can update or delete; the bounce and spam-report
-- webhook updates status with the service role.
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
  );

revoke all on public.email_sends from anon;
revoke insert, update, delete, truncate on public.email_sends from authenticated;
-- Members name only these columns: id, status and created_at always take their defaults, so a
-- row can't be dated ahead to fill the cap, or arrive already bounced or complained.
grant insert (wedding_id, invite_id, to_address, sent_by, provider_id)
  on public.email_sends to authenticated;

-- emails.message_id -------------------------------------------------------------

alter table public.emails add column message_id text;

-- One copy per message per wedding. Also stops two deliveries that arrive at the same moment.
create unique index emails_wedding_id_message_id_key
  on public.emails (wedding_id, message_id)
  where message_id is not null;
