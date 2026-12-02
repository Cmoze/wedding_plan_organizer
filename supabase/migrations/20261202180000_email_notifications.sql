-- Email notifications (spec 008): per-wedding opt-out on members and weekly digest tracking.

alter table public.members
  add column email_notifications boolean not null default true,
  add column last_digest_sent_at timestamptz;

-- Keep couple role/name updates working, while reserving email_notifications for each
-- member's own RPC and last_digest_sent_at for the service-role cron.
revoke update on public.members from authenticated;
grant update (role, display_name) on public.members to authenticated;

create function public.set_email_notifications(
  _wedding_id uuid,
  _enabled boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  _user_id uuid := (select auth.uid());
begin
  if _user_id is null or not (select private.is_member(_wedding_id)) then
    raise exception 'Not a member of this wedding' using errcode = '42501';
  end if;

  update public.members
  set email_notifications = _enabled
  where wedding_id = _wedding_id
    and user_id = _user_id;

  return _enabled;
end;
$$;

revoke all on function public.set_email_notifications(uuid, boolean) from public, anon;
grant execute on function public.set_email_notifications(uuid, boolean) to authenticated;
