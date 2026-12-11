-- Contacts you have invited before. Private to each user: nobody else can read or change them.
create table public.contacts (
  id            uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  contact_key   text not null,            -- lower-cased email, or digits of the phone number
  name          text,
  email         text check (email = lower(email)),
  phone         text check (phone ~ '^[0-9]{8,15}$'),
  last_used_at  timestamptz not null default now(),
  created_at    timestamptz not null default now(),
  unique (owner_user_id, contact_key),
  check (email is not null or phone is not null)
);

alter table public.contacts enable row level security;
revoke all on public.contacts from anon;
grant select, insert, update, delete on public.contacts to authenticated;

create policy own on public.contacts for all to authenticated
  using (owner_user_id = (select auth.uid()))
  with check (owner_user_id = (select auth.uid()));

-- Back-fill: everyone you have already invited becomes a saved contact.
insert into public.contacts (owner_user_id, contact_key, email, phone, last_used_at)
select distinct on (i.invited_by, coalesce(i.email, i.phone))
       i.invited_by, coalesce(i.email, i.phone), i.email, i.phone, i.created_at
from public.invitations i
where i.invited_by is not null and (i.email is not null or i.phone is not null)
order by i.invited_by, coalesce(i.email, i.phone), i.created_at desc
on conflict (owner_user_id, contact_key) do nothing;
