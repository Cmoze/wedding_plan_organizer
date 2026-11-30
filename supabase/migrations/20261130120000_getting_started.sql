-- Guided first steps (spec 006): one row per person per wedding, remembering whether they've
-- seen the welcome card, hidden the Getting started card, and which lessons they've finished.
-- Each person reads and writes only their own row, and only for a wedding they belong to.

create table public.getting_started (
  wedding_id uuid not null references public.weddings (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  welcomed_at timestamptz,
  hidden_at timestamptz,
  done text[] not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (wedding_id, user_id)
);
create index getting_started_user_id_idx on public.getting_started (user_id);

alter table public.getting_started enable row level security;

create policy "own row: read" on public.getting_started
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "own row: add" on public.getting_started
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_member(wedding_id)));

create policy "own row: change" on public.getting_started
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (select private.is_member(wedding_id)));

revoke all on public.getting_started from anon;
grant select, insert, update on public.getting_started to authenticated;
