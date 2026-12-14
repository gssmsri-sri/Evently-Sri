-- Invitation email on invite. Anyone invited with a valid email address who has no account yet
-- gets the invitation email straight away. The worker (Edge Function send-invitation-reminders)
-- sends it with a fresh link, so the app no longer needs to show links to copy.

alter table public.invitation_reminders
  add column kind text not null default 'reminder' check (kind in ('invite', 'reminder'));

drop function public.claim_invitation_reminders(int);
create function public.claim_invitation_reminders(p_limit int default 20)
returns table (id uuid, invitation_id uuid, to_email text, invitee_name text, event_title text, kind text)
language sql security definer set search_path = '' as $$
  with picked as (
    select r.id from public.invitation_reminders r
    where r.sent_at is null and r.attempts < 5
    order by r.created_at
    limit greatest(p_limit, 1)
    for update skip locked
  ), claimed as (
    update public.invitation_reminders r set attempts = r.attempts + 1
    from picked where r.id = picked.id
    returning r.*
  )
  select c.id, c.invitation_id, c.to_email, m.invited_name, e.title, c.kind
  from claimed c
  join public.events e on e.id = c.event_id
  join public.invitations i on i.id = c.invitation_id
  join public.event_members m on m.id = i.member_id;
$$;
revoke all on function public.claim_invitation_reminders(int) from public, anon, authenticated;
grant execute on function public.claim_invitation_reminders(int) to service_role;

-- Same as before, plus: a valid email for someone without an account queues the invitation email.
-- People with an account get the in-app invitation (and its email, if they chose email for it).
create or replace function public.invite_person(p_event uuid, p_name text default null, p_email text default null,
                                     p_phone text default null, p_channel public.invite_channel default 'contacts')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  v_email text := nullif(lower(btrim(p_email)), '');
  v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '');
  v_user uuid; v_member public.event_members; v_token text := private.new_token(); e public.events;
begin
  if not private.can_invite(p_event) then perform private.deny('You cannot invite people to this event'); end if;
  if v_email is null and v_phone is null then
    raise exception 'Add an email or phone number' using errcode = 'check_violation';
  end if;
  if (select count(*) from public.invitations where invited_by = uid and created_at > now() - interval '1 day') >= 500 then
    raise exception 'Daily invitation limit reached' using errcode = 'check_violation';
  end if;
  select * into e from public.events where id = p_event for update;

  select id into v_user from auth.users
  where (v_email is not null and lower(email) = v_email and email_confirmed_at is not null)
     or (v_phone is not null and regexp_replace(phone, '\D', '', 'g') = v_phone and phone_confirmed_at is not null)
  limit 1;

  select m.* into v_member from public.event_members m
  left join public.invitations i on i.member_id = m.id
  where m.event_id = p_event and (m.user_id = v_user or i.email = v_email or i.phone = v_phone)
  limit 1;

  if v_member.id is null then
    insert into public.event_members (event_id, user_id, invited_name)
    values (p_event, v_user, nullif(btrim(p_name), '')) returning * into v_member;
  elsif v_member.opted_out_at is not null then
    return jsonb_build_object('member_id', v_member.id, 'token', null, 'result', 'opted_out');
  elsif v_member.left_at is not null then
    if v_member.removed_by is not null and not private.is_admin(p_event) then
      perform private.deny('Only an admin can invite someone who was removed');
    end if;
    update public.event_members set left_at = null, removed_by = null, role = 'member', approved = true
    where id = v_member.id;
    update public.rsvps set status = 'pending', responded_at = null where member_id = v_member.id;
  elsif v_member.user_id = e.created_by then
    return jsonb_build_object('member_id', v_member.id, 'token', null, 'result', 'host');
  end if;

  insert into public.invitations (event_id, member_id, channel, email, phone, token_hash, expires_at, invited_by)
  values (p_event, v_member.id, p_channel, v_email, v_phone, private.hash_token(v_token), null, uid)
  on conflict (member_id) do update
    set token_hash = excluded.token_hash, channel = excluded.channel, revoked_at = null,
        email = coalesce(excluded.email, public.invitations.email),
        phone = coalesce(excluded.phone, public.invitations.phone);

  if e.status = 'draft' then update public.events set status = 'active' where id = p_event; end if;
  perform private.notify(p_event, array[v_member.user_id], 'invitation', '/i/' || v_token,
    jsonb_build_object('title', e.title));

  if v_user is null and v_email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    insert into public.invitation_reminders (invitation_id, event_id, to_email, kind)
    select i.id, p_event, i.email, 'invite' from public.invitations i where i.member_id = v_member.id;
  end if;

  return jsonb_build_object('member_id', v_member.id, 'token', v_token, 'result', 'invited');
end $$;
