-- Usage tracking for the Sprint 6 pilot (spec 005).
--
-- One row per visit: who, which wedding, when it started and was last seen, how many
-- sections they opened and which. A visit ends after 30 minutes with no activity; the next
-- one starts a new row. Nothing about what's on the page is stored.
--
-- RLS is on with no policies, so nobody reads or writes the table through the app. Only
-- record_visit (security definer) writes it, and only the service role (npm run usage) reads it.

create table public.usage_visits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  wedding_id uuid references public.weddings (id) on delete set null,
  started_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  page_views integer not null default 1 check (page_views > 0),
  sections text[] not null default '{}',
  time_zone text
);
create index usage_visits_user_id_started_at_idx on public.usage_visits (user_id, started_at desc);
create index usage_visits_wedding_id_idx on public.usage_visits (wedding_id);

alter table public.usage_visits enable row level security;
revoke all on public.usage_visits from anon, authenticated;

create function public.record_visit(
  _wedding_id uuid default null,
  _section text default null,
  _time_zone text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  _user_id uuid := (select auth.uid());
  _wedding uuid;
  _section_clean text := nullif(left(coalesce(_section, ''), 32), '');
  _tz text := nullif(left(coalesce(_time_zone, ''), 64), '');
  _visit_id uuid;
begin
  if _user_id is null then
    return;
  end if;
  -- Keep the wedding only if they belong to it.
  if _wedding_id is not null and (select private.is_member(_wedding_id)) then
    _wedding := _wedding_id;
  end if;

  select v.id into _visit_id
  from public.usage_visits v
  where v.user_id = _user_id
    and v.wedding_id is not distinct from _wedding
    and v.last_seen_at > now() - interval '30 minutes'
  order by v.last_seen_at desc
  limit 1;

  if _visit_id is null then
    insert into public.usage_visits (user_id, wedding_id, sections, time_zone)
    values (
      _user_id,
      _wedding,
      case when _section_clean is null then '{}' else array[_section_clean] end,
      _tz
    );
  else
    update public.usage_visits v
    set last_seen_at = now(),
        page_views = v.page_views + 1,
        sections = case
          when _section_clean is null or _section_clean = any (v.sections) then v.sections
          else v.sections || _section_clean
        end,
        time_zone = coalesce(_tz, v.time_zone)
    where v.id = _visit_id;
  end if;
end;
$$;

revoke all on function public.record_visit(uuid, text, text) from public, anon;
grant execute on function public.record_visit(uuid, text, text) to authenticated;
