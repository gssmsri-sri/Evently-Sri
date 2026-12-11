-- Account export (AUTH-3). Builds everything one person can see about their own data, in one JSON
-- document. Only the service role can call it; the export-account function calls it for the signed-in user.
-- Photo and file bytes are not included, only their details.

create function public.export_my_data(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare doc jsonb;
begin
  doc := jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(p) - 'avatar_path' from public.profiles p where p.id = p_user),
    'notification_preferences', coalesce((select jsonb_agg(to_jsonb(n) - 'user_id') from public.notification_preferences n where n.user_id = p_user), '[]'::jsonb),
    'memberships', coalesce((
      select jsonb_agg(jsonb_build_object('event', e.title, 'event_type', e.type, 'role', m.role, 'invited_name', m.invited_name,
        'joined_at', m.joined_at, 'left_at', m.left_at, 'opted_out_at', m.opted_out_at) order by m.joined_at)
      from public.event_members m join public.events e on e.id = m.event_id where m.user_id = p_user), '[]'::jsonb),
    'replies', coalesce((
      select jsonb_agg(jsonb_build_object('event', e.title, 'function', f.title, 'starts_at', f.starts_at,
        'status', r.status, 'guest_count', r.guest_count, 'responded_at', r.responded_at) order by f.starts_at)
      from public.rsvps r join public.event_members m on m.id = r.member_id
      join public.events e on e.id = m.event_id join public.event_functions f on f.id = r.function_id
      where m.user_id = p_user), '[]'::jsonb),
    'tasks_assigned', coalesce((
      select jsonb_agg(jsonb_build_object('event', e.title, 'title', t.title, 'status', t.status, 'priority', t.priority,
        'due_date', t.due_date, 'created_at', t.created_at))
      from public.task_helpers h join public.tasks t on t.id = h.task_id
      join public.event_members m on m.id = h.member_id join public.events e on e.id = t.event_id
      where m.user_id = p_user), '[]'::jsonb),
    'messages_written', coalesce((
      select jsonb_agg(jsonb_build_object('event', e.title, 'body', msg.body, 'created_at', msg.created_at,
        'removed', msg.removed_at is not null) order by msg.created_at)
      from public.messages msg join public.event_members m on m.id = msg.author_member_id
      join public.events e on e.id = msg.event_id where m.user_id = p_user), '[]'::jsonb),
    'task_comments_written', coalesce((
      select jsonb_agg(jsonb_build_object('event', e.title, 'body', c.body, 'created_at', c.created_at) order by c.created_at)
      from public.task_comments c join public.event_members m on m.id = c.author_member_id
      join public.events e on e.id = c.event_id where m.user_id = p_user), '[]'::jsonb),
    'photos_uploaded', coalesce((
      select jsonb_agg(jsonb_build_object('event', e.title, 'mime_type', x.mime_type, 'size_bytes', x.size_bytes,
        'created_at', x.created_at, 'removed', x.removed_at is not null) order by x.created_at)
      from public.media x join public.event_members m on m.id = x.uploader_member_id
      join public.events e on e.id = x.event_id where m.user_id = p_user), '[]'::jsonb),
    'files_uploaded', coalesce((
      select jsonb_agg(jsonb_build_object('event', e.title, 'name', x.name, 'mime_type', x.mime_type, 'size_bytes', x.size_bytes,
        'created_at', x.created_at, 'removed', x.removed_at is not null) order by x.created_at)
      from public.files x join public.event_members m on m.id = x.uploader_member_id
      join public.events e on e.id = x.event_id where m.user_id = p_user), '[]'::jsonb),
    'contacts', coalesce((
      select jsonb_agg(jsonb_build_object('name', c.name, 'email', c.email, 'phone', c.phone, 'created_at', c.created_at))
      from public.contacts c where c.owner_user_id = p_user), '[]'::jsonb)
  );
  insert into public.data_requests (user_id, kind, status, completed_at) values (p_user, 'export', 'done', now());
  return doc;
end $$;

revoke all on function public.export_my_data(uuid) from public, anon, authenticated;
grant execute on function public.export_my_data(uuid) to service_role;
