-- Visibility rules for guests:
--  * Guests always see the organisers (admins), even when the guest list is hidden.
--  * Every member sees every task, unless an organiser hides it from guests. Assignees still see their own hidden tasks.
--  * Photos: when the guest list is hidden, guests see only their own photos. Organisers see all.

-- 1. Organisers are visible to every member of the event.
create or replace function private.member_visible(p_event uuid, p_member uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_manager(p_event)
      or (private.has_access(p_event) and (
            private.attendees_visible(p_event)
            or exists (select 1 from public.event_members a where a.id = p_member and a.role = 'admin')
            or exists (select 1 from public.messages where author_member_id = p_member)
            or exists (select 1 from public.task_comments where author_member_id = p_member)
            or exists (select 1 from public.media where uploader_member_id = p_member)
            or exists (select 1 from public.files where uploader_member_id = p_member)
            or exists (select 1 from public.tasks where owner_member_id = p_member)))
$$;

-- 2. Tasks: an organiser can hide a task from guests. Everything else is visible to all members.
alter table public.tasks add column if not exists hidden_from_guests boolean not null default false;

alter policy read on public.tasks using (
  private.is_live(event_id) and private.has_access(event_id)
  and ((deleted_at is null) or private.is_manager(event_id))
  and (
    private.is_manager(event_id)
    or not hidden_from_guests
    or private.is_event_creator(event_id)
    or created_by = (select auth.uid())
    or owner_member_id = private.my_member_id(event_id)
    or private.is_task_helper(id)
  )
);

-- Guests cannot change the hidden flag (same guard as the other task fields).
create or replace function private.check_task()
returns trigger language plpgsql set search_path = '' as $$
declare today date;
begin
  if tg_op = 'UPDATE' and current_user = 'authenticated' and not private.is_manager(old.event_id) then
    if (new.event_id, new.title, new.due_date, new.priority, new.parent_task_id, new.deleted_at, new.hidden_from_guests)
       is distinct from
       (old.event_id, old.title, old.due_date, old.priority, old.parent_task_id, old.deleted_at, old.hidden_from_guests) then
      raise exception 'You can only change the status of your own task' using errcode = 'insufficient_privilege';
    end if;
    if new.owner_member_id is distinct from old.owner_member_id
       and not private.can_reassign_task(old.id, old.event_id) then
      raise exception 'You can only reassign tasks you are part of' using errcode = 'insufficient_privilege';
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

-- 3. Photos: guests see the approved photos of others only while the guest list is shown.
alter policy read on public.media using (
  private.is_recoverable(event_id) and private.has_access(event_id) and (
    uploader_member_id = private.my_member_id(event_id)
    or private.is_manager(event_id)
    or (approved and removed_at is null and private.attendees_visible(event_id))
  )
);

-- Storage: the same rule for the photo files themselves, so a hidden photo cannot be opened by its link.
create or replace function private.can_read_object(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.has_access(private.path_uuid(p_name)) and private.is_recoverable(private.path_uuid(p_name))
     and (private.is_manager(private.path_uuid(p_name))
       or exists (select 1 from public.media x where (x.storage_path = p_name or x.thumbnail_path = p_name)
                  and (x.uploader_member_id = private.my_member_id(x.event_id)
                       or (x.approved and x.removed_at is null and private.attendees_visible(x.event_id))))
       or exists (select 1 from public.files x where x.storage_path = p_name
                  and (x.uploader_member_id = private.my_member_id(x.event_id) or x.removed_at is null)))
$$;
