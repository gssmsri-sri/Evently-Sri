-- Email notifications: the notifications table is the queue. A worker (Edge Function) claims unsent
-- rows, sends them through Resend and records the result. Only the service role can call these.

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

alter table public.notifications
  add column if not exists email_attempts int not null default 0,
  add column if not exists email_sent_at timestamptz,
  add column if not exists email_error text;

-- Notifications created before email was switched on are history, not new mail: never email them.
update public.notifications set email_sent_at = now() where email_sent_at is null;

create index if not exists notifications_email_pending
  on public.notifications (created_at) where email_sent_at is null;

-- Picks up to p_limit notifications whose recipient has email switched on for that type.
-- Each pick counts as an attempt, so a broken address stops being retried after 5 tries.
create or replace function public.claim_email_notifications(p_limit int default 20)
returns table (id uuid, to_email text, display_name text, type public.notification_type,
               link text, data jsonb, event_title text)
language sql security definer set search_path = '' as $$
  with picked as (
    select n.id from public.notifications n
    join public.notification_preferences p on p.user_id = n.user_id and p.type = n.type and p.email
    where n.email_sent_at is null and n.email_attempts < 5
    order by n.created_at
    limit greatest(p_limit, 1)
    for update of n skip locked
  ), claimed as (
    update public.notifications n set email_attempts = n.email_attempts + 1
    from picked where n.id = picked.id
    returning n.*
  )
  select c.id, u.email::text, pr.display_name, c.type, c.link, c.data, e.title
  from claimed c
  join auth.users u on u.id = c.user_id
  join public.profiles pr on pr.id = c.user_id
  left join public.events e on e.id = c.event_id;
$$;

create or replace function public.finish_email_notification(p_id uuid, p_ok boolean, p_error text default null)
returns void language sql security definer set search_path = '' as $$
  update public.notifications
  set email_sent_at = case when p_ok then now() else null end,
      email_error = case when p_ok then null else left(p_error, 500) end
  where id = p_id;
$$;

revoke all on function public.claim_email_notifications(int) from public, anon, authenticated;
revoke all on function public.finish_email_notification(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.claim_email_notifications(int) to service_role;
grant execute on function public.finish_email_notification(uuid, boolean, text) to service_role;
