-- Organisers choose at creation whether guests can see who is coming.
-- show_attendees = true : every guest with access sees the RSVPs and the attendee list.
-- show_attendees = false: only admins and coordinators see them. Members still see the names of
--                         people who wrote chat messages, comments, photos or files, or who own a task,
--                         so those stay readable.

alter table public.events add column show_attendees boolean not null default true;

create or replace function private.attendees_visible(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select e.show_attendees from public.events e where e.id = p_event), false)
$$;
revoke all on function private.attendees_visible(uuid) from public;
grant execute on function private.attendees_visible(uuid) to authenticated;

create or replace function private.member_visible(p_event uuid, p_member uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_manager(p_event)
      or (private.has_access(p_event) and (
            private.attendees_visible(p_event)
            -- authors and owners must stay nameable in chat, tasks and photos
            or exists (select 1 from public.messages where author_member_id = p_member)
            or exists (select 1 from public.task_comments where author_member_id = p_member)
            or exists (select 1 from public.media where uploader_member_id = p_member)
            or exists (select 1 from public.files where uploader_member_id = p_member)
            or exists (select 1 from public.tasks where owner_member_id = p_member)))
$$;

alter policy read on public.rsvps
  using (private.is_live(event_id) and (member_id = private.my_member_id(event_id)
         or private.is_manager(event_id)
         or (private.has_access(event_id) and private.attendees_visible(event_id))));

-- create_event gets the choice. Same checks as before, plus the new column.
drop function if exists public.create_event(text, public.event_type, timestamptz, timestamptz, text, text, text, text, double precision, double precision, timestamptz);

create function public.create_event(
  p_title text, p_type public.event_type, p_starts_at timestamptz, p_ends_at timestamptz default null,
  p_time_zone text default 'Asia/Kolkata', p_description text default '', p_venue_name text default '',
  p_address text default '', p_latitude double precision default null, p_longitude double precision default null,
  p_rsvp_deadline timestamptz default null, p_show_attendees boolean default true)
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

  insert into public.events (title, type, description, time_zone, created_by, rsvp_deadline, show_attendees)
  values (btrim(p_title), p_type, coalesce(p_description, ''), p_time_zone, uid, p_rsvp_deadline, coalesce(p_show_attendees, true))
  returning id into ev;
  insert into public.event_members (event_id, user_id, role) values (ev, uid, 'admin');
  insert into public.event_functions (event_id, title, starts_at, ends_at, venue_name, address, latitude, longitude)
  values (ev, btrim(p_title), p_starts_at, ends,
          coalesce(p_venue_name, ''), coalesce(p_address, ''), p_latitude, p_longitude);
  perform private.log(ev, 'event_created');
  return ev;
end $$;
