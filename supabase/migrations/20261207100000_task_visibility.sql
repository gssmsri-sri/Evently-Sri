-- Task visibility (R1 rule): the event creator sees every task.
-- Everyone else sees only tasks they created, own, or help with.

create or replace function private.is_event_creator(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.events
    where id = p_event and created_by = (select auth.uid()))
$$;

create or replace function private.is_task_helper(p_task uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.task_helpers h
    join public.event_members m on m.id = h.member_id and m.event_id = h.event_id
    where h.task_id = p_task and m.user_id = (select auth.uid()))
$$;

alter policy read on public.tasks
  using (private.is_live(event_id) and private.has_access(event_id)
         and (deleted_at is null or private.is_manager(event_id))
         and (private.is_event_creator(event_id)
              or created_by = (select auth.uid())
              or owner_member_id = private.my_member_id(event_id)
              or private.is_task_helper(id)));

-- Helpers and comments follow the task: a row is visible only if its task is visible.
alter policy read on public.task_helpers
  using (private.is_live(event_id)
         and exists (select 1 from public.tasks t where t.id = task_helpers.task_id));

alter policy read on public.task_comments
  using (private.is_live(event_id) and private.has_access(event_id)
         and exists (select 1 from public.tasks t where t.id = task_comments.task_id));
