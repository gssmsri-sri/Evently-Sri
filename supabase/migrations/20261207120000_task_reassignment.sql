-- Assigned members can reassign a task they own or help with (Decline, adding or removing helpers).
-- Title, due date, priority, parent and deletion stay managers-only.

create or replace function private.can_reassign_task(p_task uuid, p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tasks t
    where t.id = p_task and t.event_id = p_event
      and (t.owner_member_id = private.my_member_id(p_event) or private.is_task_helper(t.id)))
$$;

-- Members may update a task they own or help with; the trigger below limits which columns.
-- WITH CHECK only needs the event check: after a reassignment the member may no longer be
-- the owner or a helper, and the trigger already verifies the change is allowed.
alter policy change on public.tasks
  using (private.can_write(event_id)
         and (private.is_manager(event_id)
              or owner_member_id = private.my_member_id(event_id)
              or private.is_task_helper(id)))
  with check (private.can_write(event_id));

create or replace function private.check_task() returns trigger language plpgsql set search_path = '' as $$
declare today date;
begin
  if tg_op = 'UPDATE' and current_user = 'authenticated' and not private.is_manager(old.event_id) then
    if (new.event_id, new.title, new.due_date, new.priority, new.parent_task_id, new.deleted_at)
       is distinct from
       (old.event_id, old.title, old.due_date, old.priority, old.parent_task_id, old.deleted_at) then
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

-- Helpers: managers as before, plus members who own or help with the task.
alter policy manage on public.task_helpers
  using ((private.is_manager(event_id) and private.is_writable(event_id))
         or (private.is_writable(event_id) and private.can_reassign_task(task_id, event_id)))
  with check ((private.is_manager(event_id) and private.is_writable(event_id))
              or (private.is_writable(event_id) and private.can_reassign_task(task_id, event_id)));
