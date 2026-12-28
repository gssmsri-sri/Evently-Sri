-- "Hide this task from guests" failed with "permission denied for table tasks": the column was added
-- without the update grant that the other task columns have. The check_task trigger still stops
-- anyone but admins and coordinators from changing it.
grant update (hidden_from_guests) on public.tasks to authenticated;
