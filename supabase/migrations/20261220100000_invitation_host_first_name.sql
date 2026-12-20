-- The invitation page shows who invited the guest: the creator's first name only (the link is public).
create or replace function public.get_invitation(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'title', e.title, 'type', e.type, 'status', e.status, 'time_zone', e.time_zone,
    'cancel_message', e.cancel_message, 'rsvp_deadline', private.rsvp_deadline(e.id),
    'ask_party_size', e.ask_party_size, 'max_extra_guests', e.max_extra_guests,
    'host_name', (select nullif(split_part(btrim(p.display_name), ' ', 1), '') from public.profiles p where p.id = e.created_by),
    'functions', (select jsonb_agg(jsonb_build_object('id', f.id, 'title', f.title, 'starts_at', f.starts_at,
        'ends_at', f.ends_at, 'venue_name', f.venue_name, 'address', f.address,
        'latitude', f.latitude, 'longitude', f.longitude) order by f.starts_at)
      from public.event_functions f where f.event_id = e.id))
  from public.events e where e.id = private.event_for_token(p_token)
$$;
