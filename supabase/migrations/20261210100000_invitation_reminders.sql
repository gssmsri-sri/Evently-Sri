-- Remind (RSVP-2). A reminder reaches:
--   * people with an account: an in-app notification, once a day;
--   * invitees with an email address: an email with a fresh invitation link.
-- Invitations store only a hash of the link (SEC-3), so the email carries a new link and the
-- old one stops working. A worker (Edge Function send-invitation-reminders) does the sending.

create table public.invitation_reminders (
  id             uuid primary key default gen_random_uuid(),
  invitation_id  uuid not null references public.invitations (id) on delete cascade,
  event_id       uuid not null references public.events (id) on delete cascade,
  to_email       text not null,
  created_at     timestamptz not null default now(),
  sent_at        timestamptz,
  attempts       int not null default 0,
  error          text
);
create index invitation_reminders_pending on public.invitation_reminders (created_at) where sent_at is null;
alter table public.invitation_reminders enable row level security;
revoke all on public.invitation_reminders from anon, authenticated;

-- The old function returned a boolean. The new one says why a reminder was not sent.
drop function public.remind_member(uuid);

create function public.remind_member(p_member uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare ev uuid; v_user uuid; inv public.invitations;
begin
  perform private.require_user();
  select event_id, user_id into ev, v_user from public.event_members
  where id = p_member and left_at is null and opted_out_at is null;
  if ev is null or not (private.can_invite(ev) or (private.is_manager(ev) and private.is_writable(ev))) then
    perform private.deny();
  end if;

  -- Only people who have not answered yet need a reminder.
  if not exists (select 1 from public.rsvps r where r.member_id = p_member and r.status in ('pending', 'maybe')) then
    return 'already_replied';
  end if;

  select * into inv from public.invitations where member_id = p_member;
  if inv.id is not null and inv.last_reminded_at > now() - interval '1 day' then
    return 'reminded_today';
  end if;

  if v_user is null and inv.email is null then
    return 'no_contact';            -- phone only, and no account to notify
  end if;

  if v_user is not null then
    if exists (select 1 from public.notifications n
               where n.user_id = v_user and n.dedupe_key = 'rsvp_reminder:' || p_member || ':' || current_date) then
      return 'reminded_today';
    end if;
    insert into public.notifications (user_id, event_id, type, link, data, dedupe_key)
    values (v_user, ev, 'rsvp_reminder', '/events/' || ev, '{}', 'rsvp_reminder:' || p_member || ':' || current_date);
  end if;

  if inv.id is not null and inv.email is not null then
    insert into public.invitation_reminders (invitation_id, event_id, to_email) values (inv.id, ev, inv.email);
    update public.invitations set last_reminded_at = now() where id = inv.id;
  end if;
  return 'sent';
end $$;

revoke execute on function public.remind_member(uuid) from public, anon;
grant execute on function public.remind_member(uuid) to authenticated;

-- Worker functions: only the service role may call these.
create function public.claim_invitation_reminders(p_limit int default 20)
returns table (id uuid, invitation_id uuid, to_email text, invitee_name text, event_title text)
language sql security definer set search_path = '' as $$
  with picked as (
    select r.id from public.invitation_reminders r
    where r.sent_at is null and r.attempts < 5
    order by r.created_at
    limit greatest(p_limit, 1)
    for update skip locked
  ), claimed as (
    update public.invitation_reminders r set attempts = r.attempts + 1
    from picked where r.id = picked.id
    returning r.*
  )
  select c.id, c.invitation_id, c.to_email, m.invited_name, e.title
  from claimed c
  join public.events e on e.id = c.event_id
  join public.invitations i on i.id = c.invitation_id
  join public.event_members m on m.id = i.member_id;
$$;

-- Gives the invitation a new link (the hash of the new token). Revoked invitations stay revoked.
create function public.set_invitation_token(p_invitation uuid, p_token_hash text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare done boolean;
begin
  update public.invitations set token_hash = p_token_hash
  where id = p_invitation and revoked_at is null
  returning true into done;
  return coalesce(done, false);
end $$;

create function public.finish_invitation_reminder(p_id uuid, p_ok boolean, p_error text default null)
returns void language sql security definer set search_path = '' as $$
  update public.invitation_reminders
  set sent_at = case when p_ok then now() else null end,
      error = case when p_ok then null else left(p_error, 500) end
  where id = p_id;
$$;

revoke all on function public.claim_invitation_reminders(int) from public, anon, authenticated;
revoke all on function public.set_invitation_token(uuid, text) from public, anon, authenticated;
revoke all on function public.finish_invitation_reminder(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.claim_invitation_reminders(int) to service_role;
grant execute on function public.set_invitation_token(uuid, text) to service_role;
grant execute on function public.finish_invitation_reminder(uuid, boolean, text) to service_role;

-- Run the worker every minute, using the same key and URL pattern as the email job.
select cron.schedule(
  'send-invitation-reminders',
  '* * * * *',
  replace(
    (select command from cron.job where jobname = 'send-email-notifications'),
    '/functions/v1/send-notifications',
    '/functions/v1/send-invitation-reminders'
  )
);
