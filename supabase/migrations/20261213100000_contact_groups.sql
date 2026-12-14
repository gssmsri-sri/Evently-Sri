-- Contact groups: named sets of your saved contacts, so one click adds the whole group to an invitation.
-- Private to each user, like contacts. A group can only hold contacts that belong to the same user.
create table public.contact_groups (
  id            uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name          text not null check (length(btrim(name)) between 1 and 60),
  created_at    timestamptz not null default now(),
  unique (owner_user_id, name)
);

create table public.contact_group_members (
  group_id      uuid not null references public.contact_groups (id) on delete cascade,
  contact_id    uuid not null references public.contacts (id) on delete cascade,
  owner_user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  primary key (group_id, contact_id)
);

alter table public.contact_groups enable row level security;
alter table public.contact_group_members enable row level security;
revoke all on public.contact_groups from anon;
revoke all on public.contact_group_members from anon;
grant select, insert, update, delete on public.contact_groups to authenticated;
grant select, insert, update, delete on public.contact_group_members to authenticated;

create policy own on public.contact_groups for all to authenticated
  using (owner_user_id = (select auth.uid()))
  with check (owner_user_id = (select auth.uid()));

create policy own on public.contact_group_members for all to authenticated
  using (owner_user_id = (select auth.uid()))
  with check (
    owner_user_id = (select auth.uid())
    and exists (select 1 from public.contact_groups g where g.id = group_id and g.owner_user_id = (select auth.uid()))
    and exists (select 1 from public.contacts c where c.id = contact_id and c.owner_user_id = (select auth.uid()))
  );
