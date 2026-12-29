-- Lets a task be hidden from guests as it is created. Only admins and coordinators can add tasks
-- (the insert policy), so only they can set this.
grant insert (hidden_from_guests) on public.tasks to authenticated;
