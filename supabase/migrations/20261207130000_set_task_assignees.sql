-- Assignment changes (owner and helpers) run in one function. A member who hands a task on
-- (Decline) stops being able to see it, and PostgreSQL checks the visibility of the updated row,
-- so a plain client update would be refused mid-write. The function checks the rules itself.
--
-- p_members: member ids in order; the first is the owner, the rest are helpers.
create or replace function public.set_task_assignees(p_task uuid, p_members uuid[])
returns void
language plpgsql security definer set search_path = '' as $$
declare
  t record;
  m uuid;
begin
  select id, event_id into t from public.tasks where id = p_task and deleted_at is null;
  if not found then
    raise exception 'Task not found' using errcode = 'no_data_found';
  end if;
  if not (private.has_access(t.event_id) and private.is_writable(t.event_id)) then
    raise exception 'You cannot change this event' using errcode = 'insufficient_privilege';
  end if;
  if not (private.is_manager(t.event_id) or private.can_reassign_task(t.id, t.event_id)) then
    raise exception 'You can only reassign tasks you are part of' using errcode = 'insufficient_privilege';
  end if;

  foreach m in array coalesce(p_members, '{}'::uuid[]) loop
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

revoke execute on function public.set_task_assignees(uuid, uuid[]) from public, anon;
grant execute on function public.set_task_assignees(uuid, uuid[]) to authenticated;
