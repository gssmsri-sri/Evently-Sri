-- Party size (adults and kids), a limit on extra guests, and a date-only RSVP deadline.

-- ---------------------------------------------------------------------------
-- Event settings and reply details
-- ---------------------------------------------------------------------------
alter table public.events
  add column ask_party_size   boolean not null default false,          -- guests say how many adults and kids come
  add column max_extra_guests integer check (max_extra_guests between 1 and 50);  -- null: no limit set

-- adults includes the person replying. Both are null when the event does not ask, or the reply is not "yes".
alter table public.rsvps
  add column adults integer check (adults between 1 and 50),
  add column kids   integer check (kids between 0 and 50);

grant update (ask_party_size, max_extra_guests) on public.events to authenticated;

-- ---------------------------------------------------------------------------
-- The RSVP deadline is a date. It runs to the end of that day in the event's time zone,
-- so it may be the same day as the start but not later, and not in the past.
-- ---------------------------------------------------------------------------
create or replace function private.check_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare first_start timestamptz;
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.time_zone) then
    raise exception 'Unknown time zone: %', new.time_zone using errcode = 'check_violation';
  end if;
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    if not ((old.status = 'draft'     and new.status in ('active','cancelled'))
         or (old.status = 'active'    and new.status in ('postponed','cancelled','archived'))
         or (old.status = 'postponed' and new.status in ('active','cancelled'))
         or (old.status = 'archived'  and new.status = 'active')) then
      raise exception 'An event cannot go from % to %', old.status, new.status using errcode = 'check_violation';
    end if;
    if new.status = 'archived' and coalesce(private.event_ends(new.id) > now(), true) then
      raise exception 'Only an event that has ended can be archived' using errcode = 'check_violation';
    end if;
    if old.status = 'archived' then new.keep_active := true; end if;
    if new.status = 'archived' then new.keep_active := false; end if;
  end if;
  if tg_op = 'UPDATE' and new.rsvp_deadline is not null and new.rsvp_deadline is distinct from old.rsvp_deadline then
    select min(starts_at) into first_start from public.event_functions where event_id = new.id;
    if first_start is not null then
      if (new.rsvp_deadline at time zone new.time_zone)::date > (first_start at time zone new.time_zone)::date then
        raise exception 'The reply deadline must be on or before the day of the event' using errcode = 'check_violation';
      end if;
      if (new.rsvp_deadline at time zone new.time_zone)::date < (now() at time zone new.time_zone)::date then
        raise exception 'The reply deadline cannot be in the past' using errcode = 'check_violation';
      end if;
    end if;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- create_event: two new options, and the date-only deadline rule
-- ---------------------------------------------------------------------------
drop function public.create_event(text, public.event_type, timestamptz, timestamptz, text, text, text, text,
                                  double precision, double precision, timestamptz, boolean);
create function public.create_event(
  p_title text, p_type public.event_type, p_starts_at timestamptz, p_ends_at timestamptz default null,
  p_time_zone text default 'Asia/Kolkata', p_description text default '', p_venue_name text default '',
  p_address text default '', p_latitude double precision default null, p_longitude double precision default null,
  p_rsvp_deadline timestamptz default null, p_show_attendees boolean default true,
  p_ask_party_size boolean default false, p_max_extra_guests integer default null)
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
  if p_rsvp_deadline is not null then
    if (p_rsvp_deadline at time zone p_time_zone)::date > (p_starts_at at time zone p_time_zone)::date then
      raise exception 'The reply deadline must be on or before the day of the event' using errcode = 'check_violation';
    end if;
    if (p_rsvp_deadline at time zone p_time_zone)::date < (now() at time zone p_time_zone)::date then
      raise exception 'The reply deadline cannot be in the past' using errcode = 'check_violation';
    end if;
  end if;
  if p_max_extra_guests is not null and (p_max_extra_guests < 1 or p_max_extra_guests > 50) then
    raise exception 'The most guests a person can bring is between 1 and 50' using errcode = 'check_violation';
  end if;

  insert into public.events (title, type, description, time_zone, created_by, rsvp_deadline, show_attendees,
                             ask_party_size, max_extra_guests)
  values (btrim(p_title), p_type, coalesce(p_description, ''), p_time_zone, uid, p_rsvp_deadline,
          coalesce(p_show_attendees, true), coalesce(p_ask_party_size, false), p_max_extra_guests)
  returning id into ev;
  insert into public.event_members (event_id, user_id, role) values (ev, uid, 'admin');
  insert into public.event_functions (event_id, title, starts_at, ends_at, venue_name, address, latitude, longitude)
  values (ev, btrim(p_title), p_starts_at, ends,
          coalesce(p_venue_name, ''), coalesce(p_address, ''), p_latitude, p_longitude);
  perform private.log(ev, 'event_created');
  return ev;
end $$;
revoke execute on function public.create_event(text, public.event_type, timestamptz, timestamptz, text, text, text, text,
  double precision, double precision, timestamptz, boolean, boolean, integer) from public, anon;
grant execute on function public.create_event(text, public.event_type, timestamptz, timestamptz, text, text, text, text,
  double precision, double precision, timestamptz, boolean, boolean, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- respond_rsvp: adults and kids, and the extra-guest limit
--   ask_party_size on : a "yes" needs adults (at least 1, the replier counts) and kids.
--   ask_party_size off, max_extra_guests set : p_guest_count is the number of extra people.
--   Otherwise : no extra people.
-- guest_count always holds the number of people besides the replier.
-- ---------------------------------------------------------------------------
drop function public.respond_rsvp(uuid, public.rsvp_status, integer);
create function public.respond_rsvp(p_function uuid, p_status public.rsvp_status, p_guest_count integer default 0,
                                    p_adults integer default null, p_kids integer default null)
returns public.rsvp_status language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user(); f public.event_functions; e public.events; me uuid; me_role public.member_role;
        result public.rsvp_status := p_status; used integer; guests integer := 0; v_adults integer; v_kids integer;
        who text;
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

  if p_status = 'accepted' then
    if e.ask_party_size then
      if p_adults is null or p_adults < 1 then
        raise exception 'Say how many adults are coming, including you' using errcode = 'check_violation';
      end if;
      v_adults := p_adults;
      v_kids := coalesce(p_kids, 0);
      if v_kids < 0 then raise exception 'The number of kids cannot be negative' using errcode = 'check_violation'; end if;
      guests := v_adults + v_kids - 1;
    elsif e.max_extra_guests is not null then
      guests := coalesce(p_guest_count, 0);
      if guests < 0 then raise exception 'The number of guests cannot be negative' using errcode = 'check_violation'; end if;
    end if;
    if e.max_extra_guests is not null and guests > e.max_extra_guests then
      raise exception 'You can bring up to % % besides yourself', e.max_extra_guests,
        case when e.max_extra_guests = 1 then 'person' else 'people' end using errcode = 'check_violation';
    end if;
  end if;

  if p_status = 'accepted' and e.capacity is not null then
    select coalesce(sum(1 + guest_count), 0) into used from public.rsvps
    where function_id = p_function and status = 'accepted' and member_id <> me;
    if used + 1 + guests > e.capacity then result := 'waitlisted'; end if;
  end if;
  update public.event_members set opted_out_at = null where id = me;
  update public.rsvps set status = result, guest_count = guests, adults = v_adults, kids = v_kids,
         needs_reconfirm = false, responded_at = now()
  where member_id = me and function_id = p_function;
  if not found then perform private.deny('You are not invited to this function'); end if;
  if result <> 'accepted' then perform private.promote_waitlist(p_function); end if;
  select display_name into who from public.profiles where id = uid;
  perform private.notify(e.id, private.admin_users(e.id), 'rsvp_received', '/events/' || e.id || '/people',
    jsonb_build_object('status', result, 'name', who, 'adults', v_adults, 'kids', v_kids, 'guests', guests));
  return result;
end $$;
revoke execute on function public.respond_rsvp(uuid, public.rsvp_status, integer, integer, integer) from public, anon;
grant execute on function public.respond_rsvp(uuid, public.rsvp_status, integer, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- get_invitation: the invitation page needs the two options to draw the reply form
-- ---------------------------------------------------------------------------
create or replace function public.get_invitation(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'title', e.title, 'type', e.type, 'status', e.status, 'time_zone', e.time_zone,
    'cancel_message', e.cancel_message, 'rsvp_deadline', private.rsvp_deadline(e.id),
    'ask_party_size', e.ask_party_size, 'max_extra_guests', e.max_extra_guests,
    'functions', (select jsonb_agg(jsonb_build_object('id', f.id, 'title', f.title, 'starts_at', f.starts_at,
        'ends_at', f.ends_at, 'venue_name', f.venue_name, 'address', f.address,
        'latitude', f.latitude, 'longitude', f.longitude) order by f.starts_at)
      from public.event_functions f where f.event_id = e.id))
  from public.events e where e.id = private.event_for_token(p_token)
$$;
