-- Release R3: vendor marketplace and later event extras.
-- Payments: only a licensed provider's references are stored. Never card or bank numbers.

create type public.vendor_status as enum ('pending','approved','rejected','suspended');
create type public.enquiry_status as enum ('open','quoted','accepted','declined','closed');
create type public.booking_status as enum ('requested','confirmed','completed','cancelled');
create type public.payment_status as enum ('pending','paid','failed','refunded','part_refunded');

create table private.platform_admins (user_id uuid primary key references public.profiles (id) on delete cascade);

create function private.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.platform_admins where user_id = (select auth.uid()))
$$;

create table public.vendor_categories (
  id    smallint generated always as identity primary key,
  slug  text not null unique,
  name  text not null
);
insert into public.vendor_categories (slug, name) values
  ('venue','Venues'),('hotel','Hotels'),('caterer','Caterers'),('decorator','Decorators'),
  ('photographer','Photographers'),('videographer','Videographers'),('priest','Priests'),('dj','DJs'),
  ('makeup','Makeup artists'),('planner','Event planners'),('florist','Florists'),('cake','Cake providers'),
  ('transport','Transport'),('accommodation','Accommodation');

create table public.vendors (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null references public.profiles (id) on delete cascade,
  business_name   text not null,
  description     text not null default '',
  phone           text not null,
  email           text,
  address         text not null,
  latitude        double precision not null check (latitude between -90 and 90),
  longitude       double precision not null check (longitude between -180 and 180),
  service_radius_km numeric(6,1) not null default 25 check (service_radius_km > 0),
  status          public.vendor_status not null default 'pending',     -- MKT-1
  verified_at     timestamptz,
  sponsored_until timestamptz,                                          -- shown as "Sponsored"
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create table public.vendor_category_links (
  vendor_id    uuid not null references public.vendors (id) on delete cascade,
  category_id  smallint not null references public.vendor_categories (id),
  primary key (vendor_id, category_id)
);
create table public.vendor_photos (
  id            uuid primary key default gen_random_uuid(),
  vendor_id     uuid not null references public.vendors (id) on delete cascade,
  storage_path  text not null unique,
  position      integer not null default 0
);
create table public.vendor_services (
  id            uuid primary key default gen_random_uuid(),
  vendor_id     uuid not null references public.vendors (id) on delete cascade,
  category_id   smallint not null references public.vendor_categories (id),
  name          text not null,
  price_min     numeric(12,2) not null check (price_min >= 0),
  price_max     numeric(12,2) not null,
  currency      char(3) not null default 'INR',
  capacity_min  integer check (capacity_min >= 0),
  capacity_max  integer,
  preferences   text[] not null default '{}',                  -- e.g. cuisine: vegetarian
  event_types   public.event_type[] not null default '{}',
  check (price_max >= price_min),
  check (capacity_max is null or capacity_min is null or capacity_max >= capacity_min)
);
create table public.vendor_unavailability (                    -- MKT-5
  vendor_id  uuid not null references public.vendors (id) on delete cascade,
  day        date not null,
  reason     text,
  primary key (vendor_id, day)
);

create table public.service_requirements (
  id           uuid primary key default gen_random_uuid(),
  event_id     uuid not null references public.events (id) on delete cascade,
  category_id  smallint not null references public.vendor_categories (id),
  needed_on    date not null,
  guests       integer check (guests > 0),
  budget_max   numeric(12,2),
  preferences  text[] not null default '{}',
  notes        text,
  created_at   timestamptz not null default now(),
  unique (event_id, id)
);
create table public.enquiries (                                 -- MKT-6
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references public.events (id) on delete cascade,
  vendor_id     uuid not null references public.vendors (id) on delete cascade,
  created_by    uuid references public.profiles (id) on delete set null,   -- bookings outlive accounts
  needed_on     date not null,
  guests        integer check (guests > 0),
  message       text not null,
  status        public.enquiry_status not null default 'open',
  created_at    timestamptz not null default now(),
  unique (id, vendor_id, event_id)
);
create table public.enquiry_messages (
  id           uuid primary key default gen_random_uuid(),
  enquiry_id   uuid not null references public.enquiries (id) on delete cascade,
  sender_id    uuid references public.profiles (id) on delete set null,
  body         text not null,
  created_at   timestamptz not null default now()
);
create table public.quotes (
  id           uuid primary key default gen_random_uuid(),
  enquiry_id   uuid not null references public.enquiries (id) on delete cascade,
  amount       numeric(12,2) not null check (amount >= 0),
  tax_amount   numeric(12,2) not null default 0 check (tax_amount >= 0),
  currency     char(3) not null default 'INR',
  terms        text not null,
  valid_until  date not null,
  created_at   timestamptz not null default now(),
  unique (enquiry_id, id)
);
create table public.bookings (
  id                uuid primary key default gen_random_uuid(),
  event_id          uuid references public.events (id) on delete set null,   -- records outlive the event
  enquiry_id        uuid not null unique references public.enquiries (id) on delete restrict,
  quote_id          uuid not null,
  vendor_id         uuid not null references public.vendors (id) on delete restrict,
  customer_id       uuid references public.profiles (id) on delete set null,
  service_date      date not null,
  total_amount      numeric(12,2) not null,
  commission_amount numeric(12,2) not null default 0,
  currency          char(3) not null,
  terms             text not null,
  status            public.booking_status not null default 'requested',
  cancelled_reason  text,
  created_at        timestamptz not null default now(),
  foreign key (enquiry_id, quote_id) references public.quotes (enquiry_id, id) on delete restrict
);
-- Enquiries belong to events, but a booked enquiry must survive an event purge.
alter table public.enquiries alter column event_id drop not null;
alter table public.enquiries drop constraint enquiries_event_id_fkey,
  add constraint enquiries_event_id_fkey foreign key (event_id) references public.events (id) on delete set null;

create table public.payments (                                  -- MKT-8, written by the server only
  id                  uuid primary key default gen_random_uuid(),
  booking_id          uuid not null references public.bookings (id) on delete restrict,
  provider            text not null,
  provider_reference  text not null,
  amount              numeric(12,2) not null check (amount > 0),
  tax_amount          numeric(12,2) not null default 0,
  currency            char(3) not null,
  status              public.payment_status not null default 'pending',
  created_at          timestamptz not null default now(),
  unique (provider, provider_reference)
);
create table public.refunds (
  id                  uuid primary key default gen_random_uuid(),
  payment_id          uuid not null references public.payments (id) on delete restrict,
  provider_reference  text not null,
  amount              numeric(12,2) not null check (amount > 0),
  created_at          timestamptz not null default now()
);
create table public.disputes (
  id           uuid primary key default gen_random_uuid(),
  booking_id   uuid not null references public.bookings (id) on delete restrict,
  opened_by    uuid references public.profiles (id) on delete set null,
  reason       text not null,
  status       text not null default 'open' check (status in ('open','reviewing','resolved','rejected')),
  resolution   text,
  created_at   timestamptz not null default now()
);
create table public.reviews (                                   -- MKT-7: one per completed booking
  booking_id  uuid primary key references public.bookings (id) on delete cascade,
  vendor_id   uuid not null references public.vendors (id) on delete cascade,
  author_id   uuid references public.profiles (id) on delete set null,
  rating      smallint not null check (rating between 1 and 5),
  body        text,
  hidden_at   timestamptz,
  created_at  timestamptz not null default now()
);
create table public.vendor_plans (                              -- MKT-10
  vendor_id       uuid not null references public.vendors (id) on delete cascade,
  plan            text not null check (plan in ('free','leads','subscription')),
  starts_on       date not null,
  ends_on         date,
  terms_accepted_at timestamptz not null,
  primary key (vendor_id, starts_on)
);

-- ---------------------------------------------------------------------------
-- PLN-13: seating, transport, accommodation, "on my way"
-- ---------------------------------------------------------------------------
create table public.seating_tables (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references public.events (id) on delete cascade,
  function_id uuid not null,
  name        text not null,
  seats       integer not null check (seats > 0),
  unique (event_id, id),
  foreign key (event_id, function_id) references public.event_functions (event_id, id) on delete cascade
);
create table public.seat_assignments (
  event_id   uuid not null,
  table_id   uuid not null,
  member_id  uuid not null,
  primary key (table_id, member_id),
  foreign key (event_id, table_id) references public.seating_tables (event_id, id) on delete cascade,
  foreign key (event_id, member_id) references public.event_members (event_id, id) on delete cascade
);
create table public.travel_arrangements (
  id           uuid primary key default gen_random_uuid(),
  event_id     uuid not null references public.events (id) on delete cascade,
  member_id    uuid not null,
  kind         text not null check (kind in ('transport','accommodation')),
  details      text not null,
  starts_at    timestamptz,
  ends_at      timestamptz,
  foreign key (event_id, member_id) references public.event_members (event_id, id) on delete cascade
);
create table public.location_shares (
  event_id    uuid not null,
  member_id   uuid not null,
  latitude    double precision not null check (latitude between -90 and 90),
  longitude   double precision not null check (longitude between -180 and 180),
  expires_at  timestamptz not null,                             -- opt-in and time-limited
  updated_at  timestamptz not null default now(),
  primary key (event_id, member_id),
  foreign key (event_id, member_id) references public.event_members (event_id, id) on delete cascade,
  check (expires_at <= updated_at + interval '12 hours')
);

-- PLN-14: gift list and cost splitting (records only; money needs a compliance review)
create table public.gift_items (
  id                  uuid primary key default gen_random_uuid(),
  event_id            uuid not null references public.events (id) on delete cascade,
  title               text not null,
  url                 text,
  target_amount       numeric(12,2),
  claimed_by_member_id uuid,
  unique (event_id, id),
  foreign key (event_id, claimed_by_member_id) references public.event_members (event_id, id)
    on delete set null (claimed_by_member_id)
);
create table public.contributions (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null,
  gift_id    uuid not null,
  member_id  uuid not null,
  amount     numeric(12,2) not null check (amount > 0),
  foreign key (event_id, gift_id) references public.gift_items (event_id, id) on delete cascade,
  foreign key (event_id, member_id) references public.event_members (event_id, id) on delete cascade
);
create table public.expense_shares (
  expense_id  uuid not null references public.expenses (id) on delete cascade,
  member_id   uuid not null references public.event_members (id) on delete cascade,
  amount      numeric(12,2) not null check (amount >= 0),
  settled_at  timestamptz,
  primary key (expense_id, member_id)
);

create index on public.vendors (status);
create index on public.vendor_services (category_id, vendor_id);
create index on public.enquiries (vendor_id, status);
create index on public.enquiries (event_id);
create index on public.bookings (vendor_id, service_date);
create index on public.reviews (vendor_id) where hidden_at is null;

create trigger touch before update on public.vendors for each row execute function private.touch_updated_at();
-- the server clock, not the app, decides when a location share started
create trigger touch before insert or update on public.location_shares
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------
create function private.owns_vendor(p_vendor uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.vendors where id = p_vendor and owner_id = (select auth.uid()))
$$;
create function private.vendor_listed(p_vendor uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.vendors where id = p_vendor and status = 'approved')
$$;
create function private.enquiry_party(p_enquiry uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.enquiries e where e.id = p_enquiry
    and (e.created_by = (select auth.uid()) or private.owns_vendor(e.vendor_id)
         or (e.event_id is not null and private.is_admin(e.event_id))))
$$;
create function private.booking_party(p_booking uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.bookings b where b.id = p_booking
    and (b.customer_id = (select auth.uid()) or private.owns_vendor(b.vendor_id) or private.is_platform_admin()))
$$;

-- MKT-4: matches by category, distance, date, guests, budget and preferences
create function public.search_vendors(
  p_category text, p_latitude double precision, p_longitude double precision, p_day date default null,
  p_guests integer default null, p_budget_max numeric default null, p_preferences text[] default '{}',
  p_event_type public.event_type default null, p_limit integer default 20)
returns table (vendor_id uuid, business_name text, distance_km numeric, price_from numeric, rating numeric,
               review_count bigint, sponsored boolean)
language sql stable security definer set search_path = '' as $$
  with matches as (
    select v.id, v.business_name, v.service_radius_km, v.sponsored_until, min(s.price_min) as price_from,
      (6371 * acos(least(1, greatest(-1,
        cos(radians(p_latitude)) * cos(radians(v.latitude)) * cos(radians(v.longitude) - radians(p_longitude))
        + sin(radians(p_latitude)) * sin(radians(v.latitude))))))::numeric as km
    from public.vendors v
    join public.vendor_services s on s.vendor_id = v.id
    join public.vendor_categories c on c.id = s.category_id and c.slug = p_category
    where v.status = 'approved'
      and (p_day is null or not exists (select 1 from public.vendor_unavailability u where u.vendor_id = v.id and u.day = p_day))
      and (p_guests is null or ((s.capacity_min is null or s.capacity_min <= p_guests)
                            and (s.capacity_max is null or s.capacity_max >= p_guests)))
      and (p_budget_max is null or s.price_min <= p_budget_max)
      and s.preferences @> p_preferences
      and (p_event_type is null or cardinality(s.event_types) = 0 or p_event_type = any (s.event_types))
    group by v.id
  )
  select m.id, m.business_name, round(m.km, 1), m.price_from, round(avg(r.rating), 1), count(r.booking_id),
         coalesce(m.sponsored_until > now(), false)
  from matches m
  left join public.reviews r on r.vendor_id = m.id and r.hidden_at is null
  where m.km <= m.service_radius_km
  group by m.id, m.business_name, m.km, m.price_from, m.sponsored_until
  order by coalesce(m.sponsored_until > now(), false) desc, avg(r.rating) desc nulls last, m.km
  limit least(greatest(p_limit, 1), 50)
$$;

create function public.accept_quote(p_quote uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user(); q public.quotes; e public.enquiries; b uuid;
begin
  select * into q from public.quotes where id = p_quote;
  select * into e from public.enquiries where id = q.enquiry_id for update;
  if e.id is null or not (e.created_by = uid or private.is_admin(e.event_id)) then perform private.deny(); end if;
  if e.status <> 'quoted' or q.valid_until < current_date then
    raise exception 'This quote can no longer be accepted' using errcode = 'check_violation';
  end if;
  insert into public.bookings (event_id, enquiry_id, quote_id, vendor_id, customer_id, service_date, total_amount, currency, terms)
  values (e.event_id, e.id, q.id, e.vendor_id, uid, e.needed_on, q.amount + q.tax_amount, q.currency, q.terms)
  returning id into b;
  update public.enquiries set status = 'accepted' where id = e.id;
  return b;
end $$;

-- confirm and complete: vendor. cancel: either side.
create function public.set_booking_status(p_booking uuid, p_status public.booking_status, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare b public.bookings; is_vendor boolean;
begin
  perform private.require_user();
  select * into b from public.bookings where id = p_booking for update;
  if b.id is null or not private.booking_party(p_booking) then perform private.deny(); end if;
  is_vendor := private.owns_vendor(b.vendor_id);
  if not ((b.status = 'requested' and p_status = 'confirmed' and is_vendor)
       or (b.status = 'confirmed' and p_status = 'completed' and is_vendor and b.service_date <= current_date)
       or (b.status in ('requested','confirmed') and p_status = 'cancelled')) then
    raise exception 'That change is not allowed' using errcode = 'check_violation';
  end if;
  update public.bookings set status = p_status, cancelled_reason = case when p_status = 'cancelled' then p_reason end
  where id = p_booking;
end $$;

create function public.moderate_vendor(p_vendor uuid, p_status public.vendor_status) returns void   -- MKT-9
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then perform private.deny(); end if;
  update public.vendors set status = p_status, verified_at = case when p_status = 'approved' then now() end
  where id = p_vendor;
end $$;

create function private.after_quote() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.enquiries set status = 'quoted' where id = new.enquiry_id and status = 'open';
  return null;
end $$;
create trigger after_quote after insert on public.quotes for each row execute function private.after_quote();

-- ---------------------------------------------------------------------------
-- Access
-- ---------------------------------------------------------------------------
alter table private.platform_admins enable row level security;
revoke all on function public.search_vendors(text, double precision, double precision, date, integer, numeric, text[], public.event_type, integer),
  public.accept_quote(uuid), public.set_booking_status(uuid, public.booking_status, text),
  public.moderate_vendor(uuid, public.vendor_status), private.is_platform_admin(), private.owns_vendor(uuid),
  private.vendor_listed(uuid), private.enquiry_party(uuid), private.booking_party(uuid) from public, anon;
grant execute on function public.search_vendors(text, double precision, double precision, date, integer, numeric, text[], public.event_type, integer),
  public.accept_quote(uuid), public.set_booking_status(uuid, public.booking_status, text),
  public.moderate_vendor(uuid, public.vendor_status), private.is_platform_admin(), private.owns_vendor(uuid),
  private.vendor_listed(uuid), private.enquiry_party(uuid), private.booking_party(uuid) to authenticated;

do $$
declare t text;
begin
  foreach t in array array['vendor_categories','vendors','vendor_category_links','vendor_photos','vendor_services',
    'vendor_unavailability','service_requirements','enquiries','enquiry_messages','quotes','bookings','payments','refunds',
    'disputes','reviews','vendor_plans','seating_tables','seat_assignments','travel_arrangements','location_shares',
    'gift_items','contributions','expense_shares'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;

  foreach t in array array['vendor_category_links','vendor_photos','vendor_services','vendor_unavailability'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy read on public.%I for select to authenticated using (private.vendor_listed(vendor_id) or private.owns_vendor(vendor_id) or private.is_platform_admin())', t);
    execute format('create policy own on public.%I for all to authenticated using (private.owns_vendor(vendor_id)) with check (private.owns_vendor(vendor_id))', t);
  end loop;

  foreach t in array array['seating_tables','seat_assignments','gift_items'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy read on public.%I for select to authenticated using (private.is_live(event_id) and private.has_access(event_id))', t);
    execute format('create policy manage on public.%I for all to authenticated using (private.is_manager(event_id) and private.is_writable(event_id)) with check (private.is_manager(event_id) and private.is_writable(event_id))', t);
  end loop;
end $$;

-- a member may claim or release a gift
grant execute on function private.owns_member(uuid) to authenticated;
create function public.claim_gift(p_gift uuid, p_claim boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare ev uuid; me uuid;
begin
  perform private.require_user();
  select event_id into ev from public.gift_items where id = p_gift;
  if ev is null or not private.can_write(ev) then perform private.deny(); end if;
  me := private.my_member_id(ev);
  update public.gift_items set claimed_by_member_id = case when p_claim then me end
  where id = p_gift and claimed_by_member_id is not distinct from case when p_claim then null else me end;
  return found;
end $$;
revoke all on function public.claim_gift(uuid, boolean) from public, anon;
grant execute on function public.claim_gift(uuid, boolean) to authenticated;

grant select on public.vendor_categories to authenticated;
create policy read on public.vendor_categories for select to authenticated using (true);

grant select on public.vendors to authenticated;
grant insert (owner_id, business_name, description, phone, email, address, latitude, longitude, service_radius_km),
      update (business_name, description, phone, email, address, latitude, longitude, service_radius_km)
  on public.vendors to authenticated;
create policy read on public.vendors for select to authenticated
  using (status = 'approved' or owner_id = (select auth.uid()) or private.is_platform_admin());
create policy register on public.vendors for insert to authenticated with check (owner_id = (select auth.uid()));
create policy change on public.vendors for update to authenticated using (owner_id = (select auth.uid()));

grant select, insert, update, delete on public.service_requirements to authenticated;
create policy manage on public.service_requirements for all to authenticated
  using (private.is_manager(event_id)) with check (private.is_manager(event_id) and private.is_writable(event_id));

grant select on public.enquiries to authenticated;
grant insert (event_id, vendor_id, created_by, needed_on, guests, message) on public.enquiries to authenticated;
create policy read on public.enquiries for select to authenticated
  using (created_by = (select auth.uid()) or private.owns_vendor(vendor_id)
         or (event_id is not null and private.is_admin(event_id)));
create policy ask on public.enquiries for insert to authenticated
  with check (created_by = (select auth.uid()) and private.is_manager(event_id) and private.vendor_listed(vendor_id));

grant select on public.enquiry_messages to authenticated;
grant insert (enquiry_id, sender_id, body) on public.enquiry_messages to authenticated;
create policy read on public.enquiry_messages for select to authenticated using (private.enquiry_party(enquiry_id));
create policy send on public.enquiry_messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and private.enquiry_party(enquiry_id));

grant select on public.quotes to authenticated;
grant insert (enquiry_id, amount, tax_amount, currency, terms, valid_until) on public.quotes to authenticated;
create policy read on public.quotes for select to authenticated using (private.enquiry_party(enquiry_id));
create policy offer on public.quotes for insert to authenticated
  with check (exists (select 1 from public.enquiries e where e.id = enquiry_id and private.owns_vendor(e.vendor_id)
    and e.status in ('open','quoted')));

grant select on public.bookings, public.payments, public.refunds to authenticated;
create policy read on public.bookings for select to authenticated using (private.booking_party(id));
create policy read on public.payments for select to authenticated using (private.booking_party(booking_id));
create policy read on public.refunds for select to authenticated
  using (exists (select 1 from public.payments p where p.id = payment_id and private.booking_party(p.booking_id)));

grant select on public.disputes to authenticated;
grant insert (booking_id, opened_by, reason) on public.disputes to authenticated;
grant update (status, resolution) on public.disputes to authenticated;
create policy read on public.disputes for select to authenticated using (private.booking_party(booking_id));
create policy raise_dispute on public.disputes for insert to authenticated
  with check (opened_by = (select auth.uid()) and private.booking_party(booking_id));
create policy resolve on public.disputes for update to authenticated using (private.is_platform_admin());

grant select on public.reviews to authenticated;
grant insert (booking_id, vendor_id, author_id, rating, body), update (rating, body, hidden_at) on public.reviews to authenticated;
create policy read on public.reviews for select to authenticated
  using (hidden_at is null or author_id = (select auth.uid()) or private.is_platform_admin());
create policy write on public.reviews for insert to authenticated
  with check (author_id = (select auth.uid()) and exists (select 1 from public.bookings b
    where b.id = booking_id and b.vendor_id = reviews.vendor_id and b.customer_id = (select auth.uid())
      and b.status = 'completed'));
create policy change on public.reviews for update to authenticated
  using (author_id = (select auth.uid()) or private.is_platform_admin());
create function private.check_review_hide() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and new.hidden_at is distinct from old.hidden_at and not private.is_platform_admin() then
    raise exception 'Only platform staff can hide reviews' using errcode = 'insufficient_privilege';
  end if;
  return new;
end $$;
create trigger check_review_hide before update on public.reviews for each row execute function private.check_review_hide();

grant select on public.vendor_plans to authenticated;
create policy read on public.vendor_plans for select to authenticated
  using (private.owns_vendor(vendor_id) or private.is_platform_admin());

grant select, insert, update, delete on public.travel_arrangements to authenticated;
create policy read on public.travel_arrangements for select to authenticated
  using (private.is_live(event_id) and (member_id = private.my_member_id(event_id) or private.is_manager(event_id)));
create policy manage on public.travel_arrangements for all to authenticated
  using (private.is_manager(event_id) and private.is_writable(event_id))
  with check (private.is_manager(event_id) and private.is_writable(event_id));

grant select, insert, update, delete on public.location_shares to authenticated;
create policy read on public.location_shares for select to authenticated
  using (private.has_access(event_id) and (expires_at > now() or member_id = private.my_member_id(event_id)));
create policy own on public.location_shares for all to authenticated
  using (member_id = private.my_member_id(event_id))
  with check (member_id = private.my_member_id(event_id) and private.can_write(event_id));

grant select, insert, delete on public.contributions to authenticated;
create policy read on public.contributions for select to authenticated
  using (private.has_access(event_id) and (member_id = private.my_member_id(event_id) or private.is_manager(event_id)));
create policy own on public.contributions for insert to authenticated
  with check (private.can_write(event_id) and member_id = private.my_member_id(event_id));
create policy remove on public.contributions for delete to authenticated
  using (private.can_write(event_id) and member_id = private.my_member_id(event_id));

grant select, insert, update, delete on public.expense_shares to authenticated;
create policy read on public.expense_shares for select to authenticated
  using (private.owns_member(member_id)
         or exists (select 1 from public.expenses x where x.id = expense_id and private.can_budget(x.event_id)));
create policy manage on public.expense_shares for all to authenticated
  using (exists (select 1 from public.expenses x where x.id = expense_id and private.can_budget(x.event_id)))
  with check (exists (select 1 from public.expenses x join public.event_members m on m.event_id = x.event_id
    where x.id = expense_id and m.id = member_id and private.can_budget(x.event_id)));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vendor-photos', 'vendor-photos', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
create policy "vendor photos write" on storage.objects for insert to authenticated
  with check (bucket_id = 'vendor-photos' and private.owns_vendor(private.path_uuid(name)));
create policy "vendor photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'vendor-photos' and private.owns_vendor(private.path_uuid(name)));
