-- A new alert: someone took an open task. Kept on its own because a new enum value
-- cannot be used in the same transaction that adds it.
alter type public.notification_type add value if not exists 'task_claimed';
