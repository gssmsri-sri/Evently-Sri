-- Open tasks (no one assigned) are shown to everyone in the event group, even when the guest list
-- is hidden, and any of them can take one. Tasks hidden from guests stay hidden.

alter policy read on public.tasks using (
  private.is_live(event_id) and private.has_access(event_id)
  and (deleted_at is null or private.is_manager(event_id))
  and (private.is_manager(event_id) or private.is_event_creator(event_id)
    or created_by = (select auth.uid())
    or owner_member_id = private.my_member_id(event_id)
    or private.is_task_helper(id)
    or (not hidden_from_guests
      and (owner_member_id is null or private.attendees_visible(event_id) or private.task_has_organiser(id, event_id))))
);

-- Take an open task. The row lock means only the first of two people gets it.
create function public.claim_task(p_task uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t record;
  me uuid;
begin
  select id, event_id, title, status, owner_member_id, hidden_from_guests into t
  from public.tasks where id = p_task and deleted_at is null for update;
  if not found or not private.has_access(t.event_id)
     or (t.hidden_from_guests and not private.is_manager(t.event_id)) then
    raise exception 'Task not found' using errcode = 'no_data_found';
  end if;
  if not private.is_writable(t.event_id) then
    raise exception 'You cannot change this event' using errcode = 'insufficient_privilege';
  end if;
  if t.status = 'completed' then
    raise exception 'This task is already completed' using errcode = 'check_violation';
  end if;
  if t.owner_member_id is not null then
    raise exception 'Someone else has already taken this task' using errcode = 'check_violation';
  end if;

  me := private.my_member_id(t.event_id);
  delete from public.task_helpers where task_id = p_task and member_id = me;
  update public.tasks set owner_member_id = me where id = p_task;
  -- A second update, because changing the owner clears accepted_at.
  update public.tasks set accepted_at = now() where id = p_task;

  -- notify() leaves out the person doing this, so an admin who takes a task is not alerted.
  perform private.notify(t.event_id, private.admin_users(t.event_id), 'task_claimed',
    '/events/' || t.event_id || '/tasks/' || t.id,
    jsonb_build_object('title', t.title,
      'name', (select display_name from public.profiles where id = (select auth.uid()))));
end $$;
revoke all on function public.claim_task(uuid) from public, anon;
grant execute on function public.claim_task(uuid) to authenticated;

-- People who already saved alert settings get the same choice for the new alert as for assigned tasks.
insert into public.notification_preferences (user_id, type, push, email, sms)
select user_id, 'task_claimed', push, email, sms from public.notification_preferences where type = 'task_assigned'
on conflict (user_id, type) do nothing;
