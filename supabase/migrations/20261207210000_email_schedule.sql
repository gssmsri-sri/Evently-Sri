-- Run this only AFTER the Resend key is set as a function secret (RESEND_API_KEY), otherwise
-- queued emails would use up their retries while the key is missing.
-- Calls the send-notifications Edge Function every minute.
select cron.schedule(
  'send-email-notifications',
  '* * * * *',
  $$ select net.http_post(
       url := 'https://qfsycnyplrdkecsqsfxl.supabase.co/functions/v1/send-notifications',
       headers := jsonb_build_object('Authorization', 'Bearer <SUPABASE_ANON_KEY>', 'Content-Type', 'application/json'),
       body := '{}'::jsonb
     ); $$
);
