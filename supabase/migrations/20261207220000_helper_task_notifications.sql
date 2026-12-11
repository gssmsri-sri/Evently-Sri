-- Helpers (the second and later people on a task) get the same "task assigned" notification as the owner.
-- set_task_assignees() rewrites the helper rows on every change, so each person is notified once per task
-- (dedupe_key), not every time the list is edited. The person who made the change is not notified.
create function private.after_helper_added() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t record;
begin
  select id, title, deleted_at into t from public.tasks where id = new.task_id;
  if t.id is null or t.deleted_at is not null then return null; end if;
  insert into public.notifications (user_id, event_id, type, link, data, dedupe_key)
  select m.user_id, new.event_id, 'task_assigned', '/events/' || new.event_id || '/tasks/' || new.task_id,
         jsonb_build_object('title', t.title), 'helper:' || new.task_id || ':' || new.member_id
  from public.event_members m
  where m.id = new.member_id and m.user_id is not null
    and m.user_id is distinct from (select auth.uid())
  on conflict (user_id, dedupe_key) do nothing;
  return null;
end $$;

create trigger after_helper_added after insert on public.task_helpers
  for each row execute function private.after_helper_added();
