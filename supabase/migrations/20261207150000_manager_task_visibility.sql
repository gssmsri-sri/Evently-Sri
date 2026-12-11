-- Admins and coordinators can see every task in the event so they can assign them.
-- Members still see only the tasks they own, help with, or created.
alter policy read on public.tasks
  using (private.is_live(event_id)
         and private.has_access(event_id)
         and (deleted_at is null or private.is_manager(event_id))
         and (private.is_manager(event_id)
              or private.is_event_creator(event_id)
              or created_by = (select auth.uid())
              or owner_member_id = private.my_member_id(event_id)
              or private.is_task_helper(id)));
