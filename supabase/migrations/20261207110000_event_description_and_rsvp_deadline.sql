-- Event creation: description (max 400 characters, constraint already in core tables) and an optional RSVP deadline.
-- Start must be in the future, end after start, RSVP deadline before start.

drop function if exists public.create_event(text, public.event_type, timestamptz, timestamptz, text, text, text, text, double precision, double precision);

create function public.create_event(
  p_title text, p_type public.event_type, p_starts_at timestamptz, p_ends_at timestamptz default null,
  p_time_zone text default 'Asia/Kolkata', p_description text default '', p_venue_name text default '',
  p_address text default '', p_latitude double precision default null, p_longitude double precision default null,
  p_rsvp_deadline timestamptz default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user(); ev uuid;
  ends timestamptz := coalesce(p_ends_at, p_starts_at + interval '3 hours');
begin
  if btrim(coalesce(p_title, '')) = '' then
    raise exception 'Give the event a name' using errcode = 'check_violation';
  end if;
  if char_length(coalesce(p_description, '')) > 400 then
    raise exception 'The description can be at most 400 characters' using errcode = 'check_violation';
  end if;
  if p_starts_at is null or p_starts_at < now() then
    raise exception 'The start must be in the future' using errcode = 'check_violation';
  end if;
  if ends <= p_starts_at then
    raise exception 'The end must be after the start' using errcode = 'check_violation';
  end if;
  if p_rsvp_deadline is not null and p_rsvp_deadline >= p_starts_at then
    raise exception 'The RSVP deadline must be before the start' using errcode = 'check_violation';
  end if;

  insert into public.events (title, type, description, time_zone, created_by, rsvp_deadline)
  values (btrim(p_title), p_type, coalesce(p_description, ''), p_time_zone, uid, p_rsvp_deadline)
  returning id into ev;
  insert into public.event_members (event_id, user_id, role) values (ev, uid, 'admin');
  insert into public.event_functions (event_id, title, starts_at, ends_at, venue_name, address, latitude, longitude)
  values (ev, btrim(p_title), p_starts_at, ends,
          coalesce(p_venue_name, ''), coalesce(p_address, ''), p_latitude, p_longitude);
  perform private.log(ev, 'event_created');
  return ev;
end $$;
