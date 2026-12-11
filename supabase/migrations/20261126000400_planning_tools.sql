-- Release R2: planning tools.

create type public.question_type as enum ('number','single_choice','text');

-- EVT-7 templates (global, read-only to the app)
create table public.event_templates (
  id          uuid primary key default gen_random_uuid(),
  event_type  public.event_type not null,
  name        text not null,
  unique (event_type, name)
);
create table public.template_tasks (
  id               uuid primary key default gen_random_uuid(),
  template_id      uuid not null references public.event_templates (id) on delete cascade,
  title            text not null,
  priority         public.task_priority not null default 'medium',
  days_before      integer check (days_before >= 0),
  position         integer not null default 0
);

-- TSK-8 helpers
create table public.task_helpers (
  event_id   uuid not null,
  task_id    uuid not null,
  member_id  uuid not null,
  primary key (task_id, member_id),
  foreign key (event_id, task_id) references public.tasks (event_id, id) on delete cascade,
  foreign key (event_id, member_id) references public.event_members (event_id, id) on delete cascade
);

-- PLN-4 run sheet
create table public.schedule_items (
  id               uuid primary key default gen_random_uuid(),
  event_id         uuid not null references public.events (id) on delete cascade,
  function_id      uuid,
  starts_at        timestamptz not null,
  title            text not null,
  owner_member_id  uuid,
  notes            text,
  created_at       timestamptz not null default now(),
  foreign key (event_id, function_id) references public.event_functions (event_id, id) on delete cascade,
  foreign key (event_id, owner_member_id) references public.event_members (event_id, id)
    on delete set null (owner_member_id)
);

-- PLN-6 budget. Amounts are records only; no money moves (D12).
create table public.budget_categories (
  id              uuid primary key default gen_random_uuid(),
  event_id        uuid not null references public.events (id) on delete cascade,
  name            text not null,
  planned_amount  numeric(12,2) not null default 0 check (planned_amount >= 0),
  currency        char(3) not null default 'INR',
  unique (event_id, id),
  unique (event_id, name)
);
create table public.expenses (
  id              uuid primary key default gen_random_uuid(),
  event_id        uuid not null references public.events (id) on delete cascade,
  category_id     uuid not null,
  description     text not null,
  amount          numeric(12,2) not null check (amount > 0),
  spent_on        date not null default current_date,
  receipt_file_id uuid,
  created_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  foreign key (event_id, category_id) references public.budget_categories (event_id, id) on delete cascade,
  foreign key (event_id, receipt_file_id) references public.files (event_id, id) on delete set null (receipt_file_id)
);

-- PLN-7 key contacts
create table public.key_contacts (
  id        uuid primary key default gen_random_uuid(),
  event_id  uuid not null references public.events (id) on delete cascade,
  label     text not null,
  name      text not null,
  phone     text not null,
  position  integer not null default 0
);

-- RSVP-4 questions
create table public.rsvp_questions (
  id           uuid primary key default gen_random_uuid(),
  event_id     uuid not null references public.events (id) on delete cascade,
  prompt       text not null,
  type         public.question_type not null,
  options      text[] not null default '{}',
  is_required  boolean not null default false,
  position     integer not null default 0,
  unique (event_id, id),
  check (type <> 'single_choice' or cardinality(options) >= 2)
);
create table public.rsvp_answers (
  event_id     uuid not null,
  question_id  uuid not null,
  member_id    uuid not null,
  answer       text not null,
  updated_at   timestamptz not null default now(),
  primary key (question_id, member_id),
  foreign key (event_id, question_id) references public.rsvp_questions (event_id, id) on delete cascade,
  foreign key (event_id, member_id) references public.event_members (event_id, id) on delete cascade
);

-- CHT-6 polls
create table public.polls (
  id              uuid primary key default gen_random_uuid(),
  event_id        uuid not null references public.events (id) on delete cascade,
  message_id      uuid,
  question        text not null,
  allow_multiple  boolean not null default false,
  closes_at       timestamptz,
  created_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  unique (event_id, id),
  foreign key (event_id, message_id) references public.messages (event_id, id) on delete cascade
);
create table public.poll_options (
  id        uuid primary key default gen_random_uuid(),
  event_id  uuid not null,
  poll_id   uuid not null,
  label     text not null,
  position  integer not null default 0,
  unique (poll_id, id),
  foreign key (event_id, poll_id) references public.polls (event_id, id) on delete cascade
);
create table public.poll_votes (
  poll_id     uuid not null,
  option_id   uuid not null,
  member_id   uuid not null references public.event_members (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (option_id, member_id),
  foreign key (poll_id, option_id) references public.poll_options (poll_id, id) on delete cascade
);
create index on public.poll_votes (poll_id, member_id);

create function private.check_vote() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p public.polls;
begin
  select * into p from public.polls where id = new.poll_id for update;
  if p.closes_at <= now() then raise exception 'This poll is closed' using errcode = 'check_violation'; end if;
  if not p.allow_multiple and exists (select 1 from public.poll_votes
       where poll_id = new.poll_id and member_id = new.member_id) then
    raise exception 'You can choose one answer only' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger check_vote before insert on public.poll_votes for each row execute function private.check_vote();

-- MEM-10 albums
create table public.albums (
  id        uuid primary key default gen_random_uuid(),
  event_id  uuid not null references public.events (id) on delete cascade,
  name      text not null,
  unique (event_id, id)
);
create table public.album_media (
  event_id  uuid not null,
  album_id  uuid not null,
  media_id  uuid not null,
  primary key (album_id, media_id),
  foreign key (event_id, album_id) references public.albums (event_id, id) on delete cascade,
  foreign key (event_id, media_id) references public.media (event_id, id) on delete cascade
);

-- PLN-8 check-in. The primary key flags duplicate scans.
create table public.check_ins (
  event_id       uuid not null,
  function_id    uuid not null,
  member_id      uuid not null,
  checked_in_at  timestamptz not null default now(),
  checked_in_by  uuid references public.profiles (id) on delete set null,
  primary key (function_id, member_id),
  foreign key (event_id, function_id) references public.event_functions (event_id, id) on delete cascade,
  foreign key (event_id, member_id) references public.event_members (event_id, id) on delete cascade
);

-- MEM-8 cloud drive. OAuth tokens belong in server-only storage, never in these tables.
create table public.cloud_connections (
  user_id       uuid not null references public.profiles (id) on delete cascade,
  provider      text not null check (provider in ('google_drive','onedrive')),
  connected_at  timestamptz not null default now(),
  primary key (user_id, provider)
);
create table public.drive_exports (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  event_id    uuid not null references public.events (id) on delete cascade,
  provider    text not null,
  media_ids   uuid[] not null check (cardinality(media_ids) > 0),
  status      text not null default 'queued' check (status in ('queued','running','done','failed')),
  error       text,
  created_at  timestamptz not null default now()
);

-- INV-7 cards and PLN-9 AI drafts (nothing is applied without approval)
create table public.invitation_cards (
  event_id    uuid primary key references public.events (id) on delete cascade,
  design      jsonb not null,
  image_path  text,
  updated_at  timestamptz not null default now()
);
create table public.ai_drafts (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references public.events (id) on delete cascade,
  requested_by  uuid references public.profiles (id) on delete set null,
  kind          text not null check (kind in ('checklist','schedule','reminder')),
  content       jsonb not null,
  status        text not null default 'draft' check (status in ('draft','approved','discarded')),
  created_at    timestamptz not null default now()
);

create index on public.schedule_items (event_id, starts_at);
create index on public.expenses (event_id, category_id);
create index on public.polls (event_id);

-- ---------------------------------------------------------------------------
-- PLN-5 headcount (respects the caller's row access)
-- ---------------------------------------------------------------------------
create view public.headcount_view with (security_invoker = true) as
  select event_id, function_id,
         count(*) filter (where status = 'accepted')                      as accepted,
         count(*) filter (where status = 'maybe')                         as maybe,
         count(*) filter (where status = 'pending')                       as pending,
         count(*) filter (where status = 'declined')                      as declined,
         count(*) filter (where status = 'waitlisted')                    as waitlisted,
         coalesce(sum(1 + guest_count) filter (where status = 'accepted'), 0) as expected_people
  from public.rsvps group by event_id, function_id;

-- EVT-6: copy details and tasks, not people, chat or photos
create function public.duplicate_event(p_event uuid, p_starts_at timestamptz) returns uuid
language plpgsql security definer set search_path = '' as $$
declare e public.events; f public.event_functions; new_id uuid;
begin
  perform private.require_user();
  if not private.is_admin(p_event) then perform private.deny(); end if;
  select * into e from public.events where id = p_event;
  select * into f from public.event_functions where event_id = p_event order by starts_at limit 1;
  new_id := public.create_event(e.title, e.type, p_starts_at, p_starts_at + (f.ends_at - f.starts_at), e.time_zone,
                                e.description, f.venue_name, f.address, f.latitude, f.longitude);
  update public.events set instructions = e.instructions, dress_code = e.dress_code where id = new_id;
  insert into public.tasks (event_id, title, priority, created_by)
  select new_id, title, priority, (select auth.uid()) from public.tasks
  where event_id = p_event and deleted_at is null;
  return new_id;
end $$;

-- EVT-7: add the ticked template tasks
create function public.apply_template(p_event uuid, p_template_task_ids uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer; today date; first_day date;
begin
  perform private.require_user();
  if not (private.is_manager(p_event) and private.is_writable(p_event)) then perform private.deny(); end if;
  select (now() at time zone e.time_zone)::date,
         ((select min(starts_at) from public.event_functions where event_id = e.id) at time zone e.time_zone)::date
  into today, first_day from public.events e where e.id = p_event;
  insert into public.tasks (event_id, title, priority, due_date, created_by)
  select p_event, t.title, t.priority,
         case when t.days_before is not null then greatest(first_day - t.days_before, today) end, (select auth.uid())
  from public.template_tasks t where t.id = any (p_template_task_ids) order by t.position;
  get diagnostics n = row_count;
  return n;
end $$;

create function public.check_in(p_function uuid, p_code uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare ev uuid; m uuid;
begin
  perform private.require_user();
  select event_id into ev from public.event_functions where id = p_function;
  if ev is null or not (private.is_manager(ev) and private.is_writable(ev)) then perform private.deny(); end if;
  select id into m from public.event_members where event_id = ev and check_in_code = p_code and left_at is null;
  if m is null then return 'unknown_code'; end if;
  insert into public.check_ins (event_id, function_id, member_id, checked_in_by)
  values (ev, p_function, m, (select auth.uid())) on conflict do nothing;
  return case when found then 'checked_in' else 'already_checked_in' end;
end $$;

create function public.my_check_in_code(p_event uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select check_in_code from public.event_members where id = private.my_member_id(p_event)
$$;

create function private.can_budget(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin(p_event) or (private.is_manager(p_event)
    and (select coordinators_see_budget from public.events where id = p_event))
$$;

-- ---------------------------------------------------------------------------
-- Access
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke all on function public.duplicate_event(uuid, timestamptz), public.apply_template(uuid, uuid[]),
  public.check_in(uuid, uuid), public.my_check_in_code(uuid), private.can_budget(uuid) from public, anon;
grant execute on function public.duplicate_event(uuid, timestamptz), public.apply_template(uuid, uuid[]),
  public.check_in(uuid, uuid), public.my_check_in_code(uuid), private.can_budget(uuid) to authenticated;

do $$
declare t text;
begin
  foreach t in array array['event_templates','template_tasks','task_helpers','schedule_items','budget_categories','expenses',
    'key_contacts','rsvp_questions','rsvp_answers','polls','poll_options','poll_votes','albums','album_media','check_ins',
    'cloud_connections','drive_exports','invitation_cards','ai_drafts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from authenticated', t);
  end loop;

  -- people in the group read; managers write
  foreach t in array array['task_helpers','schedule_items','key_contacts','albums','album_media','polls','poll_options'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy read on public.%I for select to authenticated using (private.is_live(event_id) and private.has_access(event_id))', t);
    execute format('create policy manage on public.%I for all to authenticated using (private.is_manager(event_id) and private.is_writable(event_id)) with check (private.is_manager(event_id) and private.is_writable(event_id))', t);
  end loop;

  foreach t in array array['budget_categories','expenses'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy read on public.%I for select to authenticated using (private.is_live(event_id) and private.can_budget(event_id))', t);
    execute format('create policy manage on public.%I for all to authenticated using (private.can_budget(event_id) and private.is_writable(event_id)) with check (private.can_budget(event_id) and private.is_writable(event_id))', t);
  end loop;
end $$;

grant select on public.event_templates, public.template_tasks, public.headcount_view to authenticated;
create policy read on public.event_templates for select to authenticated using (true);
create policy read on public.template_tasks for select to authenticated using (true);

grant select, insert, update, delete on public.rsvp_questions to authenticated;
create policy read on public.rsvp_questions for select to authenticated using (private.is_member(event_id));
create policy manage on public.rsvp_questions for all to authenticated
  using (private.is_admin(event_id) and private.is_writable(event_id))
  with check (private.is_admin(event_id) and private.is_writable(event_id));

-- invitees answer for themselves, before they have group access
grant select, insert, update, delete on public.rsvp_answers to authenticated;
create policy read on public.rsvp_answers for select to authenticated
  using (member_id = private.my_member_id(event_id) or private.is_manager(event_id));
create policy own on public.rsvp_answers for all to authenticated
  using (member_id = private.my_member_id(event_id) and private.is_writable(event_id))
  with check (member_id = private.my_member_id(event_id) and private.is_writable(event_id));

grant select, insert, delete on public.poll_votes to authenticated;
create policy read on public.poll_votes for select to authenticated
  using (exists (select 1 from public.polls p where p.id = poll_id));
create policy vote on public.poll_votes for insert to authenticated
  with check (exists (select 1 from public.polls p where p.id = poll_id and private.can_write(p.event_id)
    and member_id = private.my_member_id(p.event_id)));
create policy unvote on public.poll_votes for delete to authenticated
  using (exists (select 1 from public.polls p where p.id = poll_id and private.can_write(p.event_id)
    and member_id = private.my_member_id(p.event_id) and (p.closes_at is null or p.closes_at > now())));

grant select on public.check_ins to authenticated;
create policy read on public.check_ins for select to authenticated
  using (private.is_manager(event_id) or member_id = private.my_member_id(event_id));

grant select, insert, delete on public.cloud_connections to authenticated;
create policy own on public.cloud_connections for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select on public.drive_exports to authenticated;
grant insert (user_id, event_id, provider, media_ids) on public.drive_exports to authenticated;
create policy read on public.drive_exports for select to authenticated using (user_id = (select auth.uid()));
create policy ask on public.drive_exports for insert to authenticated
  with check (user_id = (select auth.uid()) and private.has_access(event_id));

grant select, insert, update, delete on public.invitation_cards to authenticated;
create policy read on public.invitation_cards for select to authenticated using (private.is_member(event_id));
create policy manage on public.invitation_cards for all to authenticated
  using (private.is_admin(event_id)) with check (private.is_admin(event_id));

grant select on public.ai_drafts to authenticated;
grant update (status) on public.ai_drafts to authenticated;
create policy read on public.ai_drafts for select to authenticated using (private.is_manager(event_id));
create policy decide on public.ai_drafts for update to authenticated using (private.is_manager(event_id));

-- Starter templates (from the product review)
insert into public.event_templates (event_type, name) values ('birthday','Birthday'), ('wedding','Wedding');
insert into public.template_tasks (template_id, title, days_before, position)
select t.id, x.title, x.days_before, x.ord::integer
from public.event_templates t
join lateral unnest(
  case t.event_type
    when 'birthday' then array['Venue','Invitations','Cake','Food','Decorations','Photographer','Music']
    else array['Venue','Catering','Priest','Decoration','Photography','Invitations','Music','Transportation','Accommodation']
  end,
  case t.event_type
    when 'birthday' then array[30,21,5,7,2,14,7]
    else array[120,60,60,45,60,45,30,21,30]
  end) with ordinality as x(title, days_before, ord) on true;
