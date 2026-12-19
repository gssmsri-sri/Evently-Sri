-- Beta hardening: only expose the functions the app actually calls.
-- create_event already refuses anonymous callers, but it should not be reachable by them at all.
revoke execute on function public.create_event(text, public.event_type, timestamptz, timestamptz, text, text, text, text,
                                                double precision, double precision, timestamptz, boolean) from public, anon;
grant execute on function public.create_event(text, public.event_type, timestamptz, timestamptz, text, text, text, text,
                                               double precision, double precision, timestamptz, boolean) to authenticated;

-- Features that are not in the beta (templates, check-in, gifts, marketplace). The functions and tables stay
-- in the schema; signed-in users just cannot call them until the screens exist. Grant them back when needed.
revoke execute on function public.accept_quote(uuid) from public, anon, authenticated;
revoke execute on function public.apply_template(uuid, uuid[]) from public, anon, authenticated;
revoke execute on function public.check_in(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.claim_gift(uuid, boolean) from public, anon, authenticated;
revoke execute on function public.duplicate_event(uuid, timestamptz) from public, anon, authenticated;
revoke execute on function public.moderate_vendor(uuid, public.vendor_status) from public, anon, authenticated;
revoke execute on function public.my_check_in_code(uuid) from public, anon, authenticated;
revoke execute on function public.search_vendors(text, double precision, double precision, date, integer, numeric, text[], public.event_type, integer) from public, anon, authenticated;
revoke execute on function public.set_booking_status(uuid, public.booking_status, text) from public, anon, authenticated;

-- Functions added later are private until someone grants them on purpose.
alter default privileges in schema public revoke execute on functions from public, anon;

-- These tables are only used by server code (the service role), so having no policy is intended.
comment on table private.platform_admins is 'Server only. RLS on with no policy on purpose.';
comment on table private.storage_deletion_queue is 'Server only. RLS on with no policy on purpose.';
comment on table public.invitation_reminders is 'Server only (Edge Function, service role). RLS on with no policy on purpose.';
