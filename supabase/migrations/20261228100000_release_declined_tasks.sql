-- A guest who changes their reply to No hands their open tasks back to an admin.
-- Before this, the task stayed with them and nobody could reassign it: the app sends the current
-- assignees along with the new one, and set_task_assignees refused anyone outside the event group.

-- 1. Move the person's open tasks to an admin and take them off tasks they were helping with.
--    Completed tasks keep their record of who did them.
create function private.release_tasks(p_event uuid, p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin uuid;
  n integer;
begin
  -- The event creator if they are still an admin, otherwise the longest-standing admin.
  select m.id into v_admin
  from public.event_members m
  join public.events e on e.id = m.event_id
  where m.event_id = p_event and m.role = 'admin' and m.id <> p_member
    and private.member_has_access(m.id)
  order by (m.user_id = e.created_by) desc nulls last, m.joined_at, m.id
  limit 1;

  delete from public.task_helpers h using public.tasks t
  where h.task_id = t.id and h.member_id = p_member and t.event_id = p_event and t.status <> 'completed';

  -- The admin becomes the owner, so they should not also be listed as a helper.
  delete from public.task_helpers h using public.tasks t
  where h.task_id = t.id and h.member_id = v_admin and t.event_id = p_event
    and t.owner_member_id = p_member and t.status <> 'completed';

  -- The after_task_assigned trigger tells the admin about each task.
  update public.tasks set owner_member_id = v_admin, accepted_at = null
  where event_id = p_event and owner_member_id = p_member and status <> 'completed';
  get diagnostics n = row_count;

  -- No admin available: the tasks are left without an owner, and the admins are told.
  if v_admin is null and n > 0 then
    perform private.notify(p_event, private.admin_users(p_event), 'tasks_unassigned',
      '/events/' || p_event || '/tasks', jsonb_build_object('count', n));
  end if;
end $$;
revoke all on function private.release_tasks(uuid, uuid) from public;

-- Someone who still has access (an admin, or a yes to another function of the event) keeps their tasks.
create function private.after_rsvp_declined() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not private.member_has_access(new.member_id) then
    perform private.release_tasks(new.event_id, new.member_id);
  end if;
  return null;
end $$;
revoke all on function private.after_rsvp_declined() from public;

create trigger after_rsvp_declined after insert or update of status on public.rsvps
  for each row when (new.status = 'declined')
  execute function private.after_rsvp_declined();

-- 2. People already on a task may stay on it, so a completed task (which keeps a declined assignee)
--    can still be edited. Anyone being added must be in the event group, as before.
--    Only an admin can change the people on a completed task.
create or replace function public.set_task_assignees(p_task uuid, p_members uuid[])
returns void
language plpgsql security definer set search_path = '' as $$
declare
  t record;
  m uuid;
begin
  select id, event_id, owner_member_id, status into t from public.tasks where id = p_task and deleted_at is null;
  if not found then
    raise exception 'Task not found' using errcode = 'no_data_found';
  end if;
  if not (private.has_access(t.event_id) and private.is_writable(t.event_id)) then
    raise exception 'You cannot change this event' using errcode = 'insufficient_privilege';
  end if;
  if not (private.is_manager(t.event_id) or private.can_reassign_task(t.id, t.event_id)) then
    raise exception 'You can only reassign tasks you are part of' using errcode = 'insufficient_privilege';
  end if;
  if t.status = 'completed' and not private.is_admin(t.event_id) then
    raise exception 'Only an admin can change the people on a completed task' using errcode = 'insufficient_privilege';
  end if;

  foreach m in array coalesce(p_members, '{}'::uuid[]) loop
    if m is not distinct from t.owner_member_id
       or exists (select 1 from public.task_helpers h where h.task_id = p_task and h.member_id = m) then
      continue;
    end if;
    if not exists (select 1 from public.event_members em where em.id = m and em.event_id = t.event_id)
       or not private.member_has_access(m) then
      raise exception 'Tasks can only go to people in the event group' using errcode = 'check_violation';
    end if;
  end loop;

  update public.tasks set owner_member_id = p_members[1] where id = p_task;
  delete from public.task_helpers where task_id = p_task;
  insert into public.task_helpers (event_id, task_id, member_id)
    select t.event_id, p_task, x
    from unnest(coalesce(p_members, '{}'::uuid[])) with ordinality as u(x, n)
    where n > 1;
end $$;

-- 3. Hand over tasks that are already stuck with someone who has said No.
do $$
declare r record;
begin
  for r in
    select distinct t.event_id, m.id as member_id
    from public.tasks t
    join public.event_members m on m.event_id = t.event_id
      and (m.id = t.owner_member_id
           or exists (select 1 from public.task_helpers h where h.task_id = t.id and h.member_id = m.id))
    where t.status <> 'completed' and t.deleted_at is null
      and exists (select 1 from public.rsvps v where v.member_id = m.id and v.status = 'declined')
      and not private.member_has_access(m.id)
  loop
    perform private.release_tasks(r.event_id, r.member_id);
  end loop;
end $$;
