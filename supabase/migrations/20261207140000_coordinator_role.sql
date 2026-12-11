-- Coordinators are chosen by an admin from people who said yes, and cannot change their reply
-- while they hold the role. Removing the role (back to member) lets them reply again.

-- 1. An admin can only make someone a coordinator after they have said yes.
create function private.check_coordinator() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.role = 'coordinator' and new.role is distinct from old.role then
    if not exists (select 1 from public.rsvps r where r.member_id = new.id and r.status = 'accepted') then
      raise exception 'Only someone who has said yes can be made coordinator' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;

create trigger check_coordinator before update on public.event_members
  for each row execute function private.check_coordinator();

-- 2. A coordinator's reply is locked. Same function as before, plus that one check.
create or replace function public.respond_rsvp(p_function uuid, p_status public.rsvp_status, p_guest_count integer default 0)
returns public.rsvp_status language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user(); f public.event_functions; e public.events; me uuid; me_role public.member_role;
        result public.rsvp_status := p_status; used integer;
begin
  if p_status not in ('accepted','maybe','declined') then
    raise exception 'Reply with accepted, maybe or declined' using errcode = 'check_violation';
  end if;
  select * into f from public.event_functions where id = p_function;
  select * into e from public.events where id = f.event_id for update;   -- serialises capacity checks
  select id, role into me, me_role from public.event_members where event_id = e.id and user_id = uid and left_at is null;
  if me is null then perform private.deny('You are not invited to this event'); end if;
  if me_role = 'coordinator' then
    raise exception 'Coordinators cannot change their reply. Ask an admin to remove the coordinator role first.' using errcode = 'insufficient_privilege';
  end if;
  if e.deleted_at is not null or e.status not in ('active','postponed') then
    raise exception 'Replies are closed for this event' using errcode = 'check_violation';
  end if;
  if now() > private.rsvp_deadline(e.id) then
    raise exception 'The reply deadline has passed' using errcode = 'check_violation';
  end if;
  if p_status = 'accepted' and e.capacity is not null then
    select coalesce(sum(1 + guest_count), 0) into used from public.rsvps
    where function_id = p_function and status = 'accepted' and member_id <> me;
    if used + 1 + p_guest_count > e.capacity then result := 'waitlisted'; end if;
  end if;
  update public.event_members set opted_out_at = null where id = me;
  update public.rsvps set status = result, guest_count = p_guest_count, needs_reconfirm = false, responded_at = now()
  where member_id = me and function_id = p_function;
  if not found then perform private.deny('You are not invited to this function'); end if;
  if result <> 'accepted' then perform private.promote_waitlist(p_function); end if;
  perform private.notify(e.id, private.admin_users(e.id), 'rsvp_received', '/events/' || e.id || '/people',
    jsonb_build_object('status', result));
  return result;
end $$;
