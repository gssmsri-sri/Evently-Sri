-- Row level security, privileges, storage buckets and realtime for R1.
-- Rule: revoke everything first, then grant only what the app needs.

revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public;
grant usage on schema private to authenticated;

do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;
alter table private.storage_deletion_queue enable row level security;

-- Helpers used inside policies and invoker triggers
grant execute on function
  private.my_member_id(uuid), private.is_member(uuid), private.member_has_access(uuid), private.has_access(uuid),
  private.is_admin(uuid), private.is_manager(uuid), private.is_writable(uuid), private.can_write(uuid),
  private.can_invite(uuid), private.is_recoverable(uuid), private.is_live(uuid), private.can_see_profile(uuid),
  private.rsvp_deadline(uuid)
to authenticated;

-- App functions
grant execute on function public.get_invitation(text) to anon, authenticated;
grant execute on function
  public.event_state(public.events),
  public.create_event(text, public.event_type, timestamptz, timestamptz, text, text, text, text, double precision, double precision),
  public.invite_person(uuid, text, text, text, public.invite_channel), public.create_event_link(uuid),
  public.accept_invitation(text), public.respond_rsvp(uuid, public.rsvp_status, integer), public.opt_out(uuid),
  public.leave_event(uuid), public.remove_member(uuid), public.remind_member(uuid),
  public.respond_to_task(uuid, boolean), public.remove_message(uuid), public.pin_message(uuid, boolean),
  public.delete_event(uuid, text), public.restore_event(uuid)
to authenticated;

grant select on public.rsvp_status_view to authenticated;

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------
grant select on public.profiles to authenticated;
grant update (display_name, avatar_path, locale, text_scale) on public.profiles to authenticated;
create policy read   on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.can_see_profile(id));
create policy change on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

grant select, insert, delete on public.user_blocks to authenticated;
create policy own on public.user_blocks for all to authenticated
  using (blocker_id = (select auth.uid())) with check (blocker_id = (select auth.uid()));

grant select on public.data_requests to authenticated;
grant insert (user_id, kind) on public.data_requests to authenticated;
create policy read on public.data_requests for select to authenticated using (user_id = (select auth.uid()));
create policy ask  on public.data_requests for insert to authenticated with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Events and membership
-- ---------------------------------------------------------------------------
grant select on public.events to authenticated;
grant update (title, type, description, cover_path, time_zone, visibility, status, keep_active, cancel_message,
  instructions, dress_code, budget_note, coordinators_can_invite, coordinators_see_budget, maybe_has_access,
  require_approval, moderate_guest_uploads, rsvp_deadline, capacity) on public.events to authenticated;
-- deleted events stay visible for 30 days so people can download (BR-12)
create policy read   on public.events for select to authenticated
  using (private.is_member(id) and private.is_recoverable(id));
create policy change on public.events for update to authenticated
  using (private.is_admin(id) and deleted_at is null) with check (private.is_admin(id));

grant select, delete on public.event_functions to authenticated;
grant insert (event_id, title, starts_at, ends_at, venue_name, address, latitude, longitude, position),
      update (title, starts_at, ends_at, venue_name, address, latitude, longitude, position)
  on public.event_functions to authenticated;
create policy read on public.event_functions for select to authenticated
  using (private.is_member(event_id) and private.is_recoverable(event_id));
create policy add    on public.event_functions for insert to authenticated
  with check (private.is_admin(event_id) and private.is_writable(event_id));
create policy change on public.event_functions for update to authenticated
  using (private.is_admin(event_id) and private.is_writable(event_id));
create policy remove on public.event_functions for delete to authenticated
  using (private.is_admin(event_id) and private.is_writable(event_id));

-- Guest list: managers see everyone; people in the group see attendees; everyone sees themselves.
grant select (id, event_id, user_id, invited_name, role, approved, chat_enabled, opted_out_at, left_at, joined_at)
  on public.event_members to authenticated;
grant update (role, approved, chat_enabled, invited_name) on public.event_members to authenticated;
create function private.member_visible(p_event uuid, p_member uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_manager(p_event)
      or (private.has_access(p_event) and (
            exists (select 1 from public.rsvps where member_id = p_member and status = 'accepted')
            -- authors must stay nameable in chat, tasks and photos
            or exists (select 1 from public.messages where author_member_id = p_member)
            or exists (select 1 from public.task_comments where author_member_id = p_member)
            or exists (select 1 from public.media where uploader_member_id = p_member)
            or exists (select 1 from public.files where uploader_member_id = p_member)
            or exists (select 1 from public.tasks where owner_member_id = p_member)))
$$;
revoke all on function private.member_visible(uuid, uuid) from public;
grant execute on function private.member_visible(uuid, uuid) to authenticated;
create policy read on public.event_members for select to authenticated
  using (private.is_live(event_id) and (user_id = (select auth.uid()) or private.member_visible(event_id, id))
         or (user_id = (select auth.uid()) and private.is_recoverable(event_id)));
create policy change on public.event_members for update to authenticated
  using (private.is_admin(event_id) and private.is_writable(event_id));

grant select on public.rsvps to authenticated;                -- written only by respond_rsvp()
create policy read on public.rsvps for select to authenticated
  using (private.is_live(event_id) and (member_id = private.my_member_id(event_id)
         or private.is_manager(event_id) or (status = 'accepted' and private.has_access(event_id))));

-- Contact details: admins only. Token hashes are never readable.
grant select (id, event_id, member_id, channel, email, phone, expires_at, revoked_at, last_reminded_at, invited_by, created_at)
  on public.invitations to authenticated;
grant update (revoked_at, expires_at) on public.invitations to authenticated;
create policy read   on public.invitations for select to authenticated using (private.is_admin(event_id));
create policy change on public.invitations for update to authenticated using (private.is_admin(event_id));

grant select (id, event_id, expires_at, revoked_at, created_by, created_at) on public.event_links to authenticated;
grant update (revoked_at, expires_at) on public.event_links to authenticated;
create policy read   on public.event_links for select to authenticated using (private.is_admin(event_id));
create policy change on public.event_links for update to authenticated using (private.is_admin(event_id));

-- ---------------------------------------------------------------------------
-- Tasks
-- ---------------------------------------------------------------------------
grant select on public.tasks to authenticated;
grant insert (id, event_id, parent_task_id, title, owner_member_id, due_date, priority, status, blocked_reason,
              source_message_id, created_by),
      update (title, parent_task_id, owner_member_id, due_date, priority, status, blocked_reason, accepted_at, deleted_at)
  on public.tasks to authenticated;
create policy read on public.tasks for select to authenticated
  using (private.is_live(event_id) and private.has_access(event_id)
         and (deleted_at is null or private.is_manager(event_id)));
create policy add on public.tasks for insert to authenticated
  with check (private.is_manager(event_id) and private.is_writable(event_id) and created_by = (select auth.uid()));
create policy change on public.tasks for update to authenticated
  using (private.can_write(event_id)
         and (private.is_manager(event_id) or owner_member_id = private.my_member_id(event_id)));

grant select, delete on public.task_comments to authenticated;
grant insert (id, event_id, task_id, author_member_id, body) on public.task_comments to authenticated;
create policy read on public.task_comments for select to authenticated
  using (private.is_live(event_id) and private.has_access(event_id));
create policy add on public.task_comments for insert to authenticated
  with check (private.can_write(event_id) and author_member_id = private.my_member_id(event_id));
create policy remove on public.task_comments for delete to authenticated
  using (private.can_write(event_id)
         and (private.is_admin(event_id) or author_member_id = private.my_member_id(event_id)));

grant select, insert on public.task_comment_mentions to authenticated;
create policy read on public.task_comment_mentions for select to authenticated
  using (exists (select 1 from public.task_comments c where c.id = comment_id));
create policy add on public.task_comment_mentions for insert to authenticated
  with check (exists (select 1 from public.task_comments c join public.event_members m on m.event_id = c.event_id
    where c.id = comment_id and m.id = member_id and c.author_member_id = private.my_member_id(c.event_id)
      and private.can_write(c.event_id)));

grant select, insert, delete on public.attachments to authenticated;
create policy read on public.attachments for select to authenticated
  using (private.is_live(event_id) and private.has_access(event_id));
create policy add on public.attachments for insert to authenticated with check (private.can_write(event_id));
create policy remove on public.attachments for delete to authenticated
  using (private.can_write(event_id) and private.is_manager(event_id));

-- ---------------------------------------------------------------------------
-- Chat
-- ---------------------------------------------------------------------------
grant select on public.messages to authenticated;
grant insert (id, event_id, author_member_id, kind, body, media_id, file_id, latitude, longitude, reply_to_id, client_id)
  on public.messages to authenticated;
create policy read on public.messages for select to authenticated
  using (private.is_live(event_id) and private.has_access(event_id)
    and not exists (select 1 from public.user_blocks b join public.event_members m on m.user_id = b.blocked_id
                    where b.blocker_id = (select auth.uid()) and m.id = author_member_id));
create policy post on public.messages for insert to authenticated
  with check (private.can_write(event_id) and author_member_id = private.my_member_id(event_id)
    and exists (select 1 from public.event_members m where m.id = author_member_id and m.chat_enabled)
    and (kind <> 'announcement' or private.is_manager(event_id)));

grant select, insert on public.message_mentions to authenticated;
create policy read on public.message_mentions for select to authenticated
  using (exists (select 1 from public.messages x where x.id = message_id));
create policy add on public.message_mentions for insert to authenticated
  with check (exists (select 1 from public.messages x join public.event_members m on m.event_id = x.event_id
    where x.id = message_id and m.id = member_id and x.author_member_id = private.my_member_id(x.event_id)
      and private.can_write(x.event_id)));

grant select, insert, update on public.chat_member_state to authenticated;
create function private.owns_member(p_member uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.event_members where id = p_member and user_id = (select auth.uid()))
$$;
revoke all on function private.owns_member(uuid) from public;
grant execute on function private.owns_member(uuid) to authenticated;
create policy own on public.chat_member_state for all to authenticated
  using (private.owns_member(member_id)) with check (private.owns_member(member_id));

-- ---------------------------------------------------------------------------
-- Media and files. Removal is a soft delete so it can be undone.
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['media','files'] loop
    execute format($p$
      create policy add on public.%1$I for insert to authenticated
        with check (private.can_write(event_id) and uploader_member_id = private.my_member_id(event_id));
      create policy change on public.%1$I for update to authenticated
        using (private.can_write(event_id)
               and (private.is_admin(event_id) or uploader_member_id = private.my_member_id(event_id)));
      grant select on public.%1$I to authenticated;
      grant update (removed_at) on public.%1$I to authenticated;
    $p$, t);
  end loop;
end $$;
create policy read on public.media for select to authenticated
  using (private.is_recoverable(event_id) and private.has_access(event_id)
         and (uploader_member_id = private.my_member_id(event_id) or private.is_admin(event_id)
              or (approved and removed_at is null)));
create policy read on public.files for select to authenticated
  using (private.is_recoverable(event_id) and private.has_access(event_id)
         and (uploader_member_id = private.my_member_id(event_id) or private.is_admin(event_id) or removed_at is null));
grant insert (id, event_id, uploader_member_id, kind, storage_path, thumbnail_path, mime_type, size_bytes, width, height)
  on public.media to authenticated;
grant insert (id, event_id, uploader_member_id, name, storage_path, mime_type, size_bytes) on public.files to authenticated;
grant update (approved) on public.media to authenticated;
-- Only admins may approve guest uploads, or restore what someone else removed.
create function private.check_media_change() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and not private.is_admin(old.event_id) then
    if tg_table_name = 'media' and to_jsonb(new) -> 'approved' is distinct from to_jsonb(old) -> 'approved' then
      raise exception 'Only an admin can approve photos' using errcode = 'insufficient_privilege';
    end if;
    if old.removed_at is not null and old.removed_by is distinct from (select auth.uid())
       and new.removed_at is distinct from old.removed_at then
      raise exception 'Only an admin can restore this' using errcode = 'insufficient_privilege';
    end if;
  end if;
  if new.removed_at is null then new.removed_by := null;
  elsif old.removed_at is null then new.removed_by := (select auth.uid());
  end if;
  return new;
end $$;
create trigger check_change before update on public.media for each row execute function private.check_media_change();
create trigger check_change before update on public.files for each row execute function private.check_media_change();

grant select, insert on public.media_removal_requests to authenticated;
grant update (resolved_at) on public.media_removal_requests to authenticated;
create policy read on public.media_removal_requests for select to authenticated
  using (private.owns_member(requester_member_id)
         or exists (select 1 from public.media x where x.id = media_id and private.is_admin(x.event_id)));
create policy add on public.media_removal_requests for insert to authenticated
  with check (exists (select 1 from public.media x
    where x.id = media_id and requester_member_id = private.my_member_id(x.event_id) and private.has_access(x.event_id)));
create policy resolve on public.media_removal_requests for update to authenticated
  using (exists (select 1 from public.media x where x.id = media_id and private.is_admin(x.event_id)));

-- ---------------------------------------------------------------------------
-- Notifications, moderation, history
-- ---------------------------------------------------------------------------
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
create policy own on public.notifications for all to authenticated using (user_id = (select auth.uid()));

grant select, insert, update, delete on public.notification_preferences to authenticated;
create policy own on public.notification_preferences for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.push_tokens to authenticated;
create policy own on public.push_tokens for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select on public.reports to authenticated;
grant insert (event_id, reporter_id, message_id, media_id, reported_user_id, reason) on public.reports to authenticated;
grant update (status) on public.reports to authenticated;
create policy read on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()) or private.is_admin(event_id));
create policy add on public.reports for insert to authenticated
  with check (reporter_id = (select auth.uid()) and private.has_access(event_id)
    and (message_id is null or exists (select 1 from public.messages x where x.id = message_id and x.event_id = reports.event_id))
    and (media_id is null or exists (select 1 from public.media x where x.id = media_id and x.event_id = reports.event_id)));
create policy handle on public.reports for update to authenticated using (private.is_admin(event_id));

grant select on public.audit_log to authenticated;
create policy read on public.audit_log for select to authenticated using (private.is_admin(event_id));

-- ---------------------------------------------------------------------------
-- Storage. Paths start with the event id (or the user id for avatars).
-- ---------------------------------------------------------------------------
create function private.path_uuid(p_name text) returns uuid language sql immutable set search_path = '' as $$
  select case when split_part(p_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then split_part(p_name, '/', 1)::uuid end
$$;
-- A removed or unapproved item must not be downloadable by guessing its path (SEC-2).
create function private.can_read_object(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_access(private.path_uuid(p_name)) and private.is_recoverable(private.path_uuid(p_name))
     and (private.is_admin(private.path_uuid(p_name))
       or exists (select 1 from public.media x where (x.storage_path = p_name or x.thumbnail_path = p_name)
                  and (x.uploader_member_id = private.my_member_id(x.event_id) or (x.approved and x.removed_at is null)))
       or exists (select 1 from public.files x where x.storage_path = p_name
                  and (x.uploader_member_id = private.my_member_id(x.event_id) or x.removed_at is null)))
$$;
revoke all on function private.path_uuid(text), private.can_read_object(text) from public;
grant execute on function private.path_uuid(text), private.can_read_object(text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('event-media',  'event-media',  false, 20971520, null),
  ('event-covers', 'event-covers', false, 5242880,  array['image/jpeg','image/png','image/webp']),
  ('avatars',      'avatars',      false, 2097152,  array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "event media read" on storage.objects for select to authenticated
  using (bucket_id = 'event-media' and (private.can_read_object(name)
         -- the uploader needs to read the object back before its row exists
         or owner_id = (select auth.uid())::text and private.has_access(private.path_uuid(name))));
create policy "event media upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'event-media' and private.can_write(private.path_uuid(name)));
create policy "event media delete" on storage.objects for delete to authenticated
  using (bucket_id = 'event-media' and private.can_write(private.path_uuid(name))
         and (owner_id = (select auth.uid())::text or private.is_admin(private.path_uuid(name))));

create policy "covers read" on storage.objects for select to authenticated
  using (bucket_id = 'event-covers' and private.is_member(private.path_uuid(name)));
create policy "covers write" on storage.objects for insert to authenticated
  with check (bucket_id = 'event-covers' and private.is_admin(private.path_uuid(name)));
create policy "covers delete" on storage.objects for delete to authenticated
  using (bucket_id = 'event-covers' and private.is_admin(private.path_uuid(name)));

create policy "avatars read" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (private.path_uuid(name) = (select auth.uid())
         or private.can_see_profile(private.path_uuid(name))));
create policy "avatars write" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and private.path_uuid(name) = (select auth.uid()));
create policy "avatars delete" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and private.path_uuid(name) = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Realtime (row level security still applies to subscribers)
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table
      public.messages, public.tasks, public.task_comments, public.rsvps, public.event_members, public.notifications;
  end if;
end $$;

-- Tables added later get no access until a migration grants it.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
