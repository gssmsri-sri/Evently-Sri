-- Admins can change whether guests see the guest list after the event is created.
create function public.set_show_attendees(p_event uuid, p_show boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_user();
  if not (private.is_admin(p_event) and private.is_writable(p_event)) then
    raise exception 'Only an admin can change who sees the guest list' using errcode = 'insufficient_privilege';
  end if;
  update public.events set show_attendees = p_show, updated_at = now() where id = p_event;
end $$;
revoke execute on function public.set_show_attendees(uuid, boolean) from public, anon;
grant execute on function public.set_show_attendees(uuid, boolean) to authenticated;
