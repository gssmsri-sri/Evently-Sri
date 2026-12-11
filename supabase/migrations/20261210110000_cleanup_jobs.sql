-- Scheduled cleanup (item 4): purge deleted events, queue reminders, and delete queued files
-- from storage. The storage worker (Edge Function process-storage-deletions) calls the two
-- functions below with the service role.

create function public.claim_storage_deletions(p_limit int default 100)
returns table (id bigint, bucket text, path text)
language sql security definer set search_path = '' as $$
  select q.id, q.bucket, q.path
  from private.storage_deletion_queue q
  where q.processed_at is null
  order by q.id
  limit greatest(p_limit, 1);
$$;

create function public.finish_storage_deletions(p_ids bigint[])
returns void language sql security definer set search_path = '' as $$
  update private.storage_deletion_queue set processed_at = now()
  where id = any(p_ids) and processed_at is null;
$$;

revoke all on function public.claim_storage_deletions(int) from public, anon, authenticated;
revoke all on function public.finish_storage_deletions(bigint[]) from public, anon, authenticated;
grant execute on function public.claim_storage_deletions(int) to service_role;
grant execute on function public.finish_storage_deletions(bigint[]) to service_role;

select cron.schedule('purge-deleted-events', '0 3 * * *', 'select private.purge_deleted_events();');
select cron.schedule('queue-reminders', '*/15 * * * *', 'select private.queue_reminders();');
select cron.schedule(
  'process-storage-deletions',
  '*/5 * * * *',
  replace(
    (select command from cron.job where jobname = 'send-email-notifications'),
    '/functions/v1/send-notifications',
    '/functions/v1/process-storage-deletions'
  )
);
