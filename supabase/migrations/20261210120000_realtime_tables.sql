-- Live updates (item 5): the web app reloads when photos, files, events or venues change.
-- Row-level security still applies to what each person receives.
alter publication supabase_realtime add table public.media, public.files, public.events, public.event_functions;
