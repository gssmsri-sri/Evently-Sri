-- Permission helpers, business-rule triggers and the functions the app calls.

-- ---------------------------------------------------------------------------
-- Permission helpers (section 5 and 6.2). SECURITY DEFINER avoids policy recursion.
-- ---------------------------------------------------------------------------
create function private.my_member_id(p_event uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.event_members
  where event_id = p_event and user_id = (select auth.uid()) and left_at is null and opted_out_at is null
$$;

create function private.is_member(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.my_member_id(p_event) is not null
$$;

create function private.member_has_access(p_member uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.event_members m join public.events e on e.id = m.event_id
    where m.id = p_member and m.left_at is null and m.opted_out_at is null and m.approved
      and (m.role = 'admin'
        or (m.role <> 'guest' and exists (
              select 1 from public.rsvps r where r.member_id = m.id
                and (r.status = 'accepted' or (r.status = 'maybe' and e.maybe_has_access)))))
  )
$$;

create function private.has_access(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.member_has_access(private.my_member_id(p_event)), false)
$$;

create function private.is_admin(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.event_members
    where id = private.my_member_id(p_event) and role = 'admin' and approved)
$$;

create function private.is_manager(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_access(p_event) and exists (select 1 from public.event_members
    where id = private.my_member_id(p_event) and role in ('admin','coordinator'))
$$;

-- BR-11
create function private.is_writable(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.events
    where id = p_event and deleted_at is null and status not in ('archived','cancelled'))
$$;

create function private.can_write(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_writable(p_event) and private.has_access(p_event)
$$;

create function private.can_invite(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_writable(p_event) and (private.is_admin(p_event)
    or (private.is_manager(p_event) and (select coordinators_can_invite from public.events where id = p_event)))
$$;

create function private.is_recoverable(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.events
    where id = p_event and (deleted_at is null or deleted_at > now() - interval '30 days'))
$$;

create function private.is_live(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.events where id = p_event and deleted_at is null)
$$;

create function private.can_see_profile(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.event_members m
    where m.user_id = p_user and (private.has_access(m.event_id) or private.is_admin(m.event_id)))
$$;

create function private.rsvp_deadline(p_event uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select coalesce(e.rsvp_deadline, (select min(f.starts_at) from public.event_functions f where f.event_id = e.id))
  from public.events e where e.id = p_event
$$;

create function private.event_ends(p_event uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select max(ends_at) from public.event_functions where event_id = p_event
$$;

create function private.notify(p_event uuid, p_users uuid[], p_type public.notification_type,
                               p_link text, p_data jsonb default '{}', p_actor uuid default null)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, event_id, type, link, data)
  select distinct u, p_event, p_type, p_link, p_data
  from unnest(p_users) u
  where u is not null and u is distinct from coalesce(p_actor, (select auth.uid()))
$$;

create function private.admin_users(p_event uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select array(select user_id from public.event_members
    where event_id = p_event and role = 'admin' and left_at is null and opted_out_at is null)
$$;

create function private.invitee_users(p_event uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select array(select user_id from public.event_members
    where event_id = p_event and left_at is null and opted_out_at is null)
$$;

create function private.log(p_event uuid, p_action text, p_target uuid default null, p_details jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_log (event_id, actor_id, action, target_id, details)
  values (p_event, (select auth.uid()), p_action, p_target, p_details)
$$;

create function private.new_token() returns text language sql volatile set search_path = '' as $$
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
$$;

create function private.hash_token(p_token text) returns text language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(p_token, 'utf8')), 'hex')
$$;

-- ---------------------------------------------------------------------------
-- Computed state (section 6.1) and effective replies
-- ---------------------------------------------------------------------------
create function public.event_state(e public.events) returns text
language sql stable set search_path = '' as $$
  select case
    when e.deleted_at is not null then 'deleted'
    when e.status <> 'active' then e.status::text
    when now() >= (select max(ends_at) from public.event_functions where event_id = e.id) then 'completed'
    when exists (select 1 from public.event_functions
                 where event_id = e.id and now() >= starts_at and now() < ends_at) then 'event_day'
    else 'active'
  end
$$;

create view public.rsvp_status_view with (security_invoker = true) as
  select r.event_id, r.function_id, r.member_id, r.guest_count, r.needs_reconfirm, r.responded_at,
         case when r.status = 'pending' and now() > private.rsvp_deadline(r.event_id)
              then 'no_response' else r.status::text end as status
  from public.rsvps r;

-- ---------------------------------------------------------------------------
-- Generic triggers
-- ---------------------------------------------------------------------------
create function private.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

do $$
declare t text;
begin
  foreach t in array array['profiles','events','event_functions','event_members','rsvps','tasks'] loop
    execute format('create trigger touch before update on public.%I for each row execute function private.touch_updated_at()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- New accounts: create the profile and claim invitations sent to a verified contact
-- ---------------------------------------------------------------------------
create function private.handle_auth_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'name'), ''), 'New user'), 80))
  on conflict (id) do nothing;

  update public.event_members m set user_id = new.id
  from public.invitations i
  where i.member_id = m.id and m.user_id is null
    and ((new.email_confirmed_at is not null and i.email = lower(new.email))
      or (new.phone_confirmed_at is not null and i.phone = regexp_replace(new.phone, '\D', '', 'g')))
    -- one membership per person per event, even if invited by both email and phone
    and m.id = (select i2.member_id from public.invitations i2 join public.event_members m2 on m2.id = i2.member_id
                where i2.event_id = m.event_id and m2.user_id is null
                  and ((new.email_confirmed_at is not null and i2.email = lower(new.email))
                    or (new.phone_confirmed_at is not null and i2.phone = regexp_replace(new.phone, '\D', '', 'g')))
                order by i2.created_at, i2.id limit 1)
    and not exists (select 1 from public.event_members x where x.event_id = m.event_id and x.user_id = new.id);
  return new;
end $$;

create trigger on_auth_user_changed
  after insert or update of email, phone, email_confirmed_at, phone_confirmed_at on auth.users
  for each row execute function private.handle_auth_user();

-- ---------------------------------------------------------------------------
-- Event rules
-- ---------------------------------------------------------------------------
create function private.check_event() returns trigger
language plpgsql security definer set search_path = '' as $$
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
  return new;
end $$;
create trigger check_event before insert or update on public.events
  for each row execute function private.check_event();

create function private.after_event_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    perform private.log(new.id, 'status:' || new.status);
    if new.status in ('cancelled','postponed') and old.status <> 'draft' then
      perform private.notify(new.id, private.invitee_users(new.id),
        case when new.status = 'cancelled' then 'event_cancelled' else 'event_postponed' end::public.notification_type,
        '/events/' || new.id, jsonb_build_object('title', new.title, 'message', new.cancel_message));
    end if;
  end if;
  return null;
end $$;
create trigger after_event_change after update on public.events
  for each row execute function private.after_event_change();

-- BR-13: a new or changed start must be in the future
create function private.check_function_start() returns trigger language plpgsql set search_path = '' as $$
begin
  if (tg_op = 'INSERT' or new.starts_at is distinct from old.starts_at) and new.starts_at <= now() then
    raise exception 'The start is in the past' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger check_function_start before insert or update on public.event_functions
  for each row execute function private.check_function_start();

create function private.keep_one_function() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.events where id = old.event_id)
     and not exists (select 1 from public.event_functions where event_id = old.event_id and id <> old.id) then
    raise exception 'An event needs at least one function' using errcode = 'check_violation';
  end if;
  return old;
end $$;
create trigger keep_one_function before delete on public.event_functions
  for each row execute function private.keep_one_function();

-- BR-3: date or venue changes
create function private.after_function_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare e public.events;
        date_changed boolean := (new.starts_at, new.ends_at) is distinct from (old.starts_at, old.ends_at);
        venue_changed boolean := (new.venue_name, new.address, new.latitude, new.longitude)
                                 is distinct from (old.venue_name, old.address, old.latitude, old.longitude);
begin
  if not (date_changed or venue_changed) then return null; end if;
  select * into e from public.events where id = new.event_id;
  if e.status = 'draft' then return null; end if;
  if date_changed then
    update public.rsvps r set needs_reconfirm = true
    from public.event_members m
    where r.function_id = new.id and m.id = r.member_id and r.status in ('accepted','maybe')
      and m.user_id is distinct from e.created_by;
    if e.status = 'postponed' then update public.events set status = 'active' where id = e.id; end if;
  end if;
  perform private.notify(e.id, private.invitee_users(e.id), 'event_changed', '/events/' || e.id,
    jsonb_build_object('title', e.title, 'function', new.title));
  perform private.log(e.id, 'schedule_changed', new.id);
  return null;
end $$;
create trigger after_function_change after update on public.event_functions
  for each row execute function private.after_function_change();

-- Every member has a reply row for every function. The host starts as accepted.
create function private.create_rsvps() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.rsvps (event_id, member_id, function_id, status)
  select m.event_id, m.id, f.id,
         case when m.user_id = e.created_by then 'accepted' else 'pending' end::public.rsvp_status
  from public.event_members m
  join public.event_functions f on f.event_id = m.event_id
  join public.events e on e.id = m.event_id
  where m.event_id = new.event_id
    and case when tg_table_name = 'event_members' then m.id = new.id else f.id = new.id end
  on conflict do nothing;
  return null;
end $$;
create trigger create_rsvps after insert on public.event_members for each row execute function private.create_rsvps();
create trigger create_rsvps after insert on public.event_functions for each row execute function private.create_rsvps();

-- ---------------------------------------------------------------------------
-- Membership rules (GRP-3, BR-7)
-- ---------------------------------------------------------------------------
create function private.protect_last_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin' and old.user_id is not null and old.left_at is null and old.opted_out_at is null
     and (tg_op = 'DELETE' or new.role <> 'admin' or new.left_at is not null or new.opted_out_at is not null
          or new.user_id is null or not new.approved) then
    -- lock the event so two admins cannot step down at the same moment
    perform 1 from public.events where id = old.event_id and deleted_at is null for update;
    if found and not exists (
         select 1 from public.event_members where event_id = old.event_id and id <> old.id and role = 'admin'
           and approved and user_id is not null and left_at is null and opted_out_at is null) then
      raise exception 'Make someone else an admin first' using errcode = 'check_violation';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger protect_last_admin before update or delete on public.event_members
  for each row execute function private.protect_last_admin();

create function private.after_member_departs() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if (old.left_at is null and new.left_at is not null) or (old.opted_out_at is null and new.opted_out_at is not null)
     or (old.user_id is not null and new.user_id is null) then
    update public.tasks set owner_member_id = null, accepted_at = null
    where owner_member_id = new.id and status <> 'completed';
    get diagnostics n = row_count;
    if n > 0 then
      perform private.notify(new.event_id, private.admin_users(new.event_id), 'tasks_unassigned',
        '/events/' || new.event_id || '/tasks', jsonb_build_object('count', n));
    end if;
  end if;
  return null;
end $$;
create trigger after_member_departs after update on public.event_members
  for each row execute function private.after_member_departs();

-- ---------------------------------------------------------------------------
-- Task rules (BR-10, BR-13, section 5)
-- Not SECURITY DEFINER: current_user shows whether the change came straight from the app.
-- ---------------------------------------------------------------------------
create function private.check_task() returns trigger language plpgsql set search_path = '' as $$
declare today date;
begin
  if tg_op = 'UPDATE' and current_user = 'authenticated' and not private.is_manager(old.event_id) then
    if (new.event_id, new.title, new.owner_member_id, new.due_date, new.priority, new.parent_task_id, new.deleted_at)
       is distinct from
       (old.event_id, old.title, old.owner_member_id, old.due_date, old.priority, old.parent_task_id, old.deleted_at) then
      raise exception 'You can only change the status of your own task' using errcode = 'insufficient_privilege';
    end if;
  end if;
  if new.due_date is not null and (tg_op = 'INSERT' or new.due_date is distinct from old.due_date) then
    select (now() at time zone time_zone)::date into today from public.events where id = new.event_id;
    if new.due_date < today then
      raise exception 'The due date is in the past' using errcode = 'check_violation';
    end if;
  end if;
  if new.owner_member_id is not null and (tg_op = 'INSERT' or new.owner_member_id is distinct from old.owner_member_id) then
    if not private.member_has_access(new.owner_member_id) then
      raise exception 'Tasks can only go to people in the event group' using errcode = 'check_violation';
    end if;
  end if;
  if tg_op = 'UPDATE' and new.owner_member_id is distinct from old.owner_member_id then new.accepted_at := null; end if;
  if new.status <> 'blocked' then new.blocked_reason := null; end if;
  if new.status = 'completed' then
    if tg_op = 'INSERT' or old.status <> 'completed' then new.completed_at := now(); end if;
  else
    new.completed_at := null;
  end if;
  return new;
end $$;
create trigger check_task before insert or update on public.tasks for each row execute function private.check_task();

create function private.after_task_assigned() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.owner_member_id is not null and (tg_op = 'INSERT' or new.owner_member_id is distinct from old.owner_member_id) then
    perform private.notify(new.event_id,
      array(select user_id from public.event_members where id = new.owner_member_id),
      'task_assigned', '/events/' || new.event_id || '/tasks/' || new.id, jsonb_build_object('title', new.title));
    perform private.log(new.event_id, 'task_assigned', new.id);
  end if;
  return null;
end $$;
create trigger after_task_assigned after insert or update on public.tasks
  for each row execute function private.after_task_assigned();

create function private.after_mention() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ev uuid; link text;
begin
  if tg_table_name = 'message_mentions' then
    select event_id, '/events/' || event_id || '/chat' into ev, link from public.messages where id = new.message_id;
  else
    select event_id, '/events/' || event_id || '/tasks/' || task_id into ev, link
    from public.task_comments where id = new.comment_id;
  end if;
  perform private.notify(ev, array(select user_id from public.event_members where id = new.member_id and event_id = ev),
    'mention', link);
  return null;
end $$;
create trigger after_mention after insert on public.message_mentions for each row execute function private.after_mention();
create trigger after_mention after insert on public.task_comment_mentions for each row execute function private.after_mention();

create function private.after_report() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify(new.event_id, private.admin_users(new.event_id), 'report', '/events/' || new.event_id);
  return null;
end $$;
create trigger after_report after insert on public.reports for each row execute function private.after_report();

create function private.after_removal_request() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ev uuid;
begin
  select event_id into ev from public.media where id = new.media_id;
  perform private.notify(ev, private.admin_users(ev), 'removal_request', '/events/' || ev || '/memories');
  return null;
end $$;
create trigger after_removal_request after insert on public.media_removal_requests
  for each row execute function private.after_removal_request();

-- ---------------------------------------------------------------------------
-- Storage quota (MEM-6) and cleanup
-- ---------------------------------------------------------------------------
create function private.track_storage() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.events set storage_used_bytes = storage_used_bytes + new.size_bytes
    where id = new.event_id and storage_used_bytes + new.size_bytes <= storage_quota_bytes;
    if not found then raise exception 'Event storage is full' using errcode = 'check_violation'; end if;
    if tg_table_name = 'media' then
      -- uploads by guests wait for approval when moderation is on
      if exists (select 1 from public.events e join public.event_members m on m.event_id = e.id
                 where e.id = new.event_id and e.moderate_guest_uploads
                   and m.id = new.uploader_member_id and m.role = 'guest') then
        new.approved := false;
      end if;
    end if;
    return new;
  end if;
  update public.events set storage_used_bytes = greatest(storage_used_bytes - old.size_bytes, 0) where id = old.event_id;
  insert into private.storage_deletion_queue (bucket, path) values ('event-media', old.storage_path);
  if tg_table_name = 'media' then
    insert into private.storage_deletion_queue (bucket, path)
    select 'event-media', p from (select to_jsonb(old) ->> 'thumbnail_path' as p) x where p is not null;
  end if;
  return old;
end $$;
create trigger track_storage_in  before insert on public.media for each row execute function private.track_storage();
create trigger track_storage_out after delete  on public.media for each row execute function private.track_storage();
create trigger track_storage_in  before insert on public.files for each row execute function private.track_storage();
create trigger track_storage_out after delete  on public.files for each row execute function private.track_storage();

-- ===========================================================================
-- Functions the app calls (supabase.rpc)
-- ===========================================================================
create function private.require_user() returns uuid language plpgsql stable set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'Sign in first' using errcode = 'insufficient_privilege'; end if;
  return (select auth.uid());
end $$;

create function private.deny(p_message text default 'You are not allowed to do that') returns void
language plpgsql set search_path = '' as $$
begin raise exception '%', p_message using errcode = 'insufficient_privilege'; end $$;

create function public.create_event(
  p_title text, p_type public.event_type, p_starts_at timestamptz, p_ends_at timestamptz default null,
  p_time_zone text default 'Asia/Kolkata', p_description text default '', p_venue_name text default '',
  p_address text default '', p_latitude double precision default null, p_longitude double precision default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user(); ev uuid;
begin
  insert into public.events (title, type, description, time_zone, created_by)
  values (btrim(p_title), p_type, coalesce(p_description, ''), p_time_zone, uid) returning id into ev;
  insert into public.event_members (event_id, user_id, role) values (ev, uid, 'admin');
  insert into public.event_functions (event_id, title, starts_at, ends_at, venue_name, address, latitude, longitude)
  values (ev, btrim(p_title), p_starts_at, coalesce(p_ends_at, p_starts_at + interval '3 hours'),
          coalesce(p_venue_name, ''), coalesce(p_address, ''), p_latitude, p_longitude);
  perform private.log(ev, 'event_created');
  return ev;
end $$;

-- Invite one person. Returns the token once; only its hash is stored.
create function public.invite_person(p_event uuid, p_name text default null, p_email text default null,
                                     p_phone text default null, p_channel public.invite_channel default 'contacts')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  v_email text := nullif(lower(btrim(p_email)), '');
  v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '');
  v_user uuid; v_member public.event_members; v_token text := private.new_token(); e public.events;
begin
  if not private.can_invite(p_event) then perform private.deny('You cannot invite people to this event'); end if;
  if v_email is null and v_phone is null then
    raise exception 'Add an email or phone number' using errcode = 'check_violation';
  end if;
  if (select count(*) from public.invitations where invited_by = uid and created_at > now() - interval '1 day') >= 500 then
    raise exception 'Daily invitation limit reached' using errcode = 'check_violation';   -- SEC-4
  end if;
  select * into e from public.events where id = p_event for update;

  select id into v_user from auth.users
  where (v_email is not null and lower(email) = v_email and email_confirmed_at is not null)
     or (v_phone is not null and regexp_replace(phone, '\D', '', 'g') = v_phone and phone_confirmed_at is not null)
  limit 1;

  -- BR-4: merge with an existing invitee
  select m.* into v_member from public.event_members m
  left join public.invitations i on i.member_id = m.id
  where m.event_id = p_event and (m.user_id = v_user or i.email = v_email or i.phone = v_phone)
  limit 1;

  if v_member.id is null then
    insert into public.event_members (event_id, user_id, invited_name)
    values (p_event, v_user, nullif(btrim(p_name), '')) returning * into v_member;
  elsif v_member.opted_out_at is not null then
    return jsonb_build_object('member_id', v_member.id, 'token', null, 'result', 'opted_out');
  elsif v_member.left_at is not null then
    if v_member.removed_by is not null and not private.is_admin(p_event) then
      perform private.deny('Only an admin can invite someone who was removed');
    end if;
    update public.event_members set left_at = null, removed_by = null, role = 'member', approved = true
    where id = v_member.id;
    update public.rsvps set status = 'pending', responded_at = null where member_id = v_member.id;
  elsif v_member.user_id = e.created_by then
    return jsonb_build_object('member_id', v_member.id, 'token', null, 'result', 'host');
  end if;

  insert into public.invitations (event_id, member_id, channel, email, phone, token_hash, expires_at, invited_by)
  values (p_event, v_member.id, p_channel, v_email, v_phone, private.hash_token(v_token), null, uid)
  on conflict (member_id) do update
    set token_hash = excluded.token_hash, channel = excluded.channel, revoked_at = null,
        email = coalesce(excluded.email, public.invitations.email),
        phone = coalesce(excluded.phone, public.invitations.phone);

  if e.status = 'draft' then update public.events set status = 'active' where id = p_event; end if;
  perform private.notify(p_event, array[v_member.user_id], 'invitation', '/i/' || v_token,
    jsonb_build_object('title', e.title));
  return jsonb_build_object('member_id', v_member.id, 'token', v_token, 'result', 'invited');
end $$;

create function public.create_event_link(p_event uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user(); v_token text := private.new_token();
begin
  if not private.can_invite(p_event) then perform private.deny(); end if;
  insert into public.event_links (event_id, token_hash, created_by) values (p_event, private.hash_token(v_token), uid);
  update public.events set status = 'active' where id = p_event and status = 'draft';
  return v_token;
end $$;

-- Which event does a token open? Invalid, revoked, expired and ended all return null (INV-5, BR-5).
create function private.event_for_token(p_token text) returns uuid
language sql stable security definer set search_path = '' as $$
  select e.id from (
    select event_id, revoked_at, expires_at from public.invitations where token_hash = private.hash_token(p_token)
    union all
    select event_id, revoked_at, expires_at from public.event_links where token_hash = private.hash_token(p_token)
  ) t join public.events e on e.id = t.event_id
  where t.revoked_at is null and (t.expires_at is null or t.expires_at > now())
    and e.deleted_at is null and e.status <> 'archived' and private.event_ends(e.id) > now()
$$;

-- Callable before sign-in: only the basics shown on the invitation page.
create function public.get_invitation(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'title', e.title, 'type', e.type, 'status', e.status, 'time_zone', e.time_zone,
    'cancel_message', e.cancel_message, 'rsvp_deadline', private.rsvp_deadline(e.id),
    'functions', (select jsonb_agg(jsonb_build_object('id', f.id, 'title', f.title, 'starts_at', f.starts_at,
        'ends_at', f.ends_at, 'venue_name', f.venue_name, 'address', f.address,
        'latitude', f.latitude, 'longitude', f.longitude) order by f.starts_at)
      from public.event_functions f where f.event_id = e.id))
  from public.events e where e.id = private.event_for_token(p_token)
$$;

-- Join after verifying by one-time code (D3). Returns the member id.
create function public.accept_invitation(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  ev uuid := private.event_for_token(p_token);
  inv public.invitations; mine public.event_members; matches boolean := false; v_approved boolean;
begin
  if ev is null or exists (select 1 from public.events where id = ev and status = 'cancelled') then
    raise exception 'This invitation is not valid any more' using errcode = 'check_violation';
  end if;
  perform 1 from public.events where id = ev for update;
  select * into inv from public.invitations where token_hash = private.hash_token(p_token);
  if inv.id is not null then
    select exists (select 1 from auth.users u where u.id = uid
      and ((u.email_confirmed_at is not null and lower(u.email) = inv.email)
        or (u.phone_confirmed_at is not null and regexp_replace(u.phone, '\D', '', 'g') = inv.phone))) into matches;
  end if;

  select * into mine from public.event_members where event_id = ev and user_id = uid;
  if mine.id is not null then
    if mine.left_at is not null then
      -- someone an admin removed needs approval to come back
      select not require_approval and mine.removed_by is null into v_approved from public.events where id = ev;
      update public.event_members set left_at = null, removed_by = null, role = 'member', approved = v_approved,
             opted_out_at = null where id = mine.id;
      update public.rsvps set status = 'pending', responded_at = null where member_id = mine.id;
    end if;
    return mine.id;
  end if;

  if matches then
    update public.event_members set user_id = uid
    where id = inv.member_id and user_id is null and left_at is null returning * into mine;
    if mine.id is not null then return mine.id; end if;
  end if;

  -- shared link, or a personal link opened by someone else (which always needs approval)
  select inv.id is null and not require_approval into v_approved from public.events where id = ev;
  insert into public.event_members (event_id, user_id, approved) values (ev, uid, v_approved) returning * into mine;
  if not v_approved then
    perform private.notify(ev, private.admin_users(ev), 'join_request', '/events/' || ev || '/people');
  end if;
  return mine.id;
end $$;

-- RSVP-5: fill free places from the waitlist, oldest first
create function private.promote_waitlist(p_function uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r record; cap integer; used integer;
begin
  select e.capacity into cap from public.events e join public.event_functions f on f.event_id = e.id where f.id = p_function;
  for r in select member_id, guest_count from public.rsvps
           where function_id = p_function and status = 'waitlisted' order by responded_at loop
    select coalesce(sum(1 + guest_count), 0) into used from public.rsvps where function_id = p_function and status = 'accepted';
    exit when cap is not null and used + 1 + r.guest_count > cap;
    update public.rsvps set status = 'accepted' where function_id = p_function and member_id = r.member_id;
  end loop;
end $$;

create function public.respond_rsvp(p_function uuid, p_status public.rsvp_status, p_guest_count integer default 0)
returns public.rsvp_status language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user(); f public.event_functions; e public.events; me uuid;
        result public.rsvp_status := p_status; used integer;
begin
  if p_status not in ('accepted','maybe','declined') then
    raise exception 'Reply with accepted, maybe or declined' using errcode = 'check_violation';
  end if;
  select * into f from public.event_functions where id = p_function;
  select * into e from public.events where id = f.event_id for update;   -- serialises capacity checks
  select id into me from public.event_members where event_id = e.id and user_id = uid and left_at is null;
  if me is null then perform private.deny('You are not invited to this event'); end if;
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

create function public.opt_out(p_event uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_user();
  update public.event_members set opted_out_at = now() where id = private.my_member_id(p_event);
end $$;

create function public.leave_event(p_event uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid; f record;
begin
  perform private.require_user();
  me := private.my_member_id(p_event);
  if me is null then perform private.deny(); end if;
  update public.event_members set left_at = now() where id = me;
  for f in update public.rsvps set status = 'declined' where member_id = me returning function_id loop
    perform private.promote_waitlist(f.function_id);
  end loop;
end $$;

create function public.remove_member(p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user(); ev uuid; f record;
begin
  select event_id into ev from public.event_members where id = p_member;
  if ev is null or not (private.is_admin(ev) and private.is_writable(ev)) then perform private.deny(); end if;
  update public.event_members set left_at = now(), removed_by = uid where id = p_member and left_at is null;
  for f in update public.rsvps set status = 'declined' where member_id = p_member returning function_id loop
    perform private.promote_waitlist(f.function_id);
  end loop;
  perform private.log(ev, 'member_removed', p_member);
end $$;

create function public.remind_member(p_member uuid) returns boolean            -- RSVP-2: once a day
language plpgsql security definer set search_path = '' as $$
declare ev uuid; v_user uuid;
begin
  perform private.require_user();
  select event_id, user_id into ev, v_user from public.event_members
  where id = p_member and left_at is null and opted_out_at is null;
  if ev is null or not (private.can_invite(ev) or (private.is_manager(ev) and private.is_writable(ev))) then
    perform private.deny();
  end if;
  update public.invitations set last_reminded_at = now()
  where member_id = p_member and (last_reminded_at is null or last_reminded_at < now() - interval '1 day');
  if not found then return false; end if;
  perform private.notify(ev, array[v_user], 'rsvp_reminder', '/events/' || ev);
  return true;
end $$;

create function public.respond_to_task(p_task uuid, p_accept boolean) returns void   -- TSK-3
language plpgsql security definer set search_path = '' as $$
declare t public.tasks;
begin
  perform private.require_user();
  select * into t from public.tasks where id = p_task and deleted_at is null;
  if t.id is null or t.owner_member_id is distinct from private.my_member_id(t.event_id)
     or not private.can_write(t.event_id) then
    perform private.deny('This task is not assigned to you');
  end if;
  if p_accept then
    update public.tasks set accepted_at = now() where id = p_task;
  else
    update public.tasks set owner_member_id = null where id = p_task;
    perform private.notify(t.event_id, private.admin_users(t.event_id) ||
      array(select t.created_by), 'task_declined', '/events/' || t.event_id || '/tasks/' || t.id,
      jsonb_build_object('title', t.title));
  end if;
end $$;

create function public.remove_message(p_message uuid) returns void              -- CHT-3
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user(); m public.messages;
begin
  select * into m from public.messages where id = p_message;
  if m.id is null or not (private.is_writable(m.event_id) and (private.is_admin(m.event_id)
       or (m.author_member_id = private.my_member_id(m.event_id) and private.has_access(m.event_id)))) then
    perform private.deny();
  end if;
  -- the original text is kept only in the audit log, which admins can read
  perform private.log(m.event_id, 'message_removed', m.id, jsonb_build_object('body', m.body));
  update public.messages set removed_at = now(), removed_by = uid, body = null, latitude = null, longitude = null,
         media_id = null, file_id = null, pinned_at = null where id = p_message;
end $$;

create function public.pin_message(p_message uuid, p_pinned boolean) returns void   -- CHT-5
language plpgsql security definer set search_path = '' as $$
declare ev uuid;
begin
  perform private.require_user();
  select event_id into ev from public.messages where id = p_message and removed_at is null;
  if ev is null or not (private.is_manager(ev) and private.is_writable(ev)) then perform private.deny(); end if;
  update public.messages set pinned_at = case when p_pinned then now() end where id = p_message;
end $$;

create function public.delete_event(p_event uuid, p_confirm_title text) returns void   -- END-3
language plpgsql security definer set search_path = '' as $$
declare e public.events;
begin
  perform private.require_user();
  if not private.is_admin(p_event) then perform private.deny(); end if;
  select * into e from public.events where id = p_event and deleted_at is null;
  if e.id is null or btrim(p_confirm_title) is distinct from e.title then
    raise exception 'Type the event name to confirm' using errcode = 'check_violation';
  end if;
  update public.events set deleted_at = now() where id = p_event;
  perform private.notify(p_event, private.invitee_users(p_event), 'deletion_scheduled',
    '/events/' || p_event || '/memories', jsonb_build_object('title', e.title, 'purge_at', now() + interval '30 days'));
  perform private.log(p_event, 'event_deleted');
end $$;

create function public.restore_event(p_event uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_user();
  if not private.is_admin(p_event) then perform private.deny(); end if;
  update public.events set deleted_at = null where id = p_event and deleted_at > now() - interval '30 days';
  if not found then raise exception 'This event can no longer be restored' using errcode = 'check_violation'; end if;
  perform private.log(p_event, 'event_restored');
end $$;

-- ===========================================================================
-- Scheduled jobs (run with pg_cron; see supabase/README.md)
-- ===========================================================================
create function private.purge_deleted_events() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  insert into private.storage_deletion_queue (bucket, path)
  select 'event-covers', cover_path from public.events
  where deleted_at <= now() - interval '30 days' and cover_path is not null;
  delete from public.events where deleted_at <= now() - interval '30 days';
  get diagnostics n = row_count;
  return n;
end $$;

create function private.queue_reminders() returns void
language sql security definer set search_path = '' as $$
  -- event tomorrow
  insert into public.notifications (user_id, event_id, type, link, dedupe_key)
  select m.user_id, e.id, 'event_reminder', '/events/' || e.id, 'tomorrow:' || f.id || ':' || f.starts_at
  from public.event_functions f
  join public.events e on e.id = f.event_id and e.status = 'active' and e.deleted_at is null
  join public.rsvps r on r.function_id = f.id and r.status in ('accepted','maybe')
  join public.event_members m on m.id = r.member_id and m.left_at is null and m.opted_out_at is null
  where m.user_id is not null and f.starts_at between now() and now() + interval '24 hours'
  on conflict (user_id, dedupe_key) do nothing;
  -- starting within the hour
  insert into public.notifications (user_id, event_id, type, link, dedupe_key)
  select m.user_id, e.id, 'event_starting', '/events/' || e.id, 'hour:' || f.id || ':' || f.starts_at
  from public.event_functions f
  join public.events e on e.id = f.event_id and e.status = 'active' and e.deleted_at is null
  join public.rsvps r on r.function_id = f.id and r.status = 'accepted'
  join public.event_members m on m.id = r.member_id and m.left_at is null and m.opted_out_at is null
  where m.user_id is not null and f.starts_at between now() and now() + interval '1 hour'
  on conflict (user_id, dedupe_key) do nothing;
  -- tasks due tomorrow, or overdue
  insert into public.notifications (user_id, event_id, type, link, data, dedupe_key)
  select m.user_id, e.id,
         case when t.due_date < d.today then 'task_overdue' else 'task_due' end::public.notification_type,
         '/events/' || e.id || '/tasks/' || t.id, jsonb_build_object('title', t.title),
         case when t.due_date < d.today then 'overdue:' else 'due:' end || t.id || ':' || t.due_date
  from public.tasks t
  join public.events e on e.id = t.event_id and e.status = 'active' and e.deleted_at is null
  cross join lateral (select (now() at time zone e.time_zone)::date as today) d
  join public.event_members m on m.id = t.owner_member_id and m.left_at is null
  where m.user_id is not null and t.deleted_at is null and t.status <> 'completed' and t.due_date <= d.today + 1
    and t.due_date <> d.today
  on conflict (user_id, dedupe_key) do nothing;
$$;
