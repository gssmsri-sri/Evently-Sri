-- Core tables for release R1.
-- Requirement IDs refer to DEVELOPER_REQUIREMENTS.md.

create schema if not exists private;   -- helpers and server-only tables, not exposed by the API

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.event_type as enum ('birthday','wedding','anniversary','housewarming','religious','graduation',
  'corporate','family','trip','school_college','sports','party','conference','other');
-- "Event day" and "Completed" are derived from the clock; "Deleted" is deleted_at.
create type public.event_status as enum ('draft','active','postponed','cancelled','archived');
create type public.event_visibility as enum ('private','public');
create type public.member_role as enum ('admin','coordinator','member','guest');
-- "No response" is derived: pending after the reply deadline.
create type public.rsvp_status as enum ('pending','accepted','maybe','declined','waitlisted');
create type public.invite_channel as enum ('contacts','email','sms','link','qr','csv');
create type public.task_status as enum ('not_started','in_progress','blocked','completed');
create type public.task_priority as enum ('low','medium','high');
create type public.message_kind as enum ('text','photo','file','announcement','location','poll');
create type public.media_kind as enum ('photo','video');
create type public.notification_type as enum ('invitation','event_changed','event_postponed','event_cancelled',
  'deletion_scheduled','rsvp_received','rsvp_reminder','join_request','task_assigned','task_declined','task_due',
  'task_overdue','tasks_unassigned','mention','event_reminder','event_starting','removal_request','report');
create type public.report_status as enum ('open','actioned','dismissed');

-- ---------------------------------------------------------------------------
-- People (AUTH-1 to AUTH-4). Sign-in itself is Supabase Auth.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  display_name  text not null check (length(btrim(display_name)) between 1 and 80),
  avatar_path   text,
  locale        text not null default 'en',
  text_scale    numeric(3,2) not null default 1 check (text_scale between 1 and 2),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.user_blocks (
  blocker_id  uuid not null references public.profiles (id) on delete cascade,
  blocked_id  uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table public.data_requests (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  kind          text not null check (kind in ('export','delete')),
  status        text not null default 'requested' check (status in ('requested','processing','done','rejected')),
  created_at    timestamptz not null default now(),
  completed_at  timestamptz
);

-- ---------------------------------------------------------------------------
-- Events (EVT)
-- ---------------------------------------------------------------------------
create table public.events (
  id                       uuid primary key default gen_random_uuid(),
  title                    text not null check (length(btrim(title)) between 1 and 80),
  type                     public.event_type not null default 'other',
  description              text not null default '',
  cover_path               text,
  time_zone                text not null default 'Asia/Kolkata',
  visibility               public.event_visibility not null default 'private',
  status                   public.event_status not null default 'draft',
  keep_active              boolean not null default false,
  cancel_message           text,
  instructions             text,
  dress_code               text,
  budget_note              text,
  coordinators_can_invite  boolean not null default false,   -- D5
  coordinators_see_budget  boolean not null default false,
  maybe_has_access         boolean not null default true,    -- D6
  require_approval         boolean not null default false,   -- BR-6
  moderate_guest_uploads   boolean not null default false,
  rsvp_deadline            timestamptz,                      -- D7: null means the first start
  capacity                 integer check (capacity > 0),
  storage_quota_bytes      bigint not null default 2147483648,
  storage_used_bytes       bigint not null default 0 check (storage_used_bytes >= 0),
  created_by               uuid references public.profiles (id) on delete set null,
  deleted_at               timestamptz,                      -- D11: purged 30 days later
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);

-- D9: every event has at least one Function (date and venue).
create table public.event_functions (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references public.events (id) on delete cascade,
  title       text not null,
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  venue_name  text not null default '',
  address     text not null default '',
  latitude    double precision check (latitude between -90 and 90),
  longitude   double precision check (longitude between -180 and 180),
  position    integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (event_id, id),
  check (ends_at > starts_at),                               -- BR-1
  check ((latitude is null) = (longitude is null))
);

-- One row per invitee or participant. user_id stays null until the person verifies.
create table public.event_members (
  id             uuid primary key default gen_random_uuid(),
  event_id       uuid not null references public.events (id) on delete cascade,
  user_id        uuid references public.profiles (id) on delete set null,
  invited_name   text,
  role           public.member_role not null default 'member',
  approved       boolean not null default true,
  chat_enabled   boolean not null default true,
  opted_out_at   timestamptz,                                -- RSVP-3
  left_at        timestamptz,                                -- BR-8: row kept as "Former member"
  removed_by     uuid references public.profiles (id) on delete set null,
  check_in_code  uuid not null default gen_random_uuid(),    -- R2 QR check-in
  joined_at      timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (event_id, id),
  unique (event_id, user_id)
);

create table public.rsvps (
  member_id         uuid not null,
  function_id       uuid not null,
  event_id          uuid not null references public.events (id) on delete cascade,
  status            public.rsvp_status not null default 'pending',
  guest_count       integer not null default 0 check (guest_count between 0 and 50),
  needs_reconfirm   boolean not null default false,          -- BR-3
  responded_at      timestamptz,
  updated_at        timestamptz not null default now(),
  primary key (member_id, function_id),
  foreign key (event_id, member_id) references public.event_members (event_id, id) on delete cascade,
  foreign key (event_id, function_id) references public.event_functions (event_id, id) on delete cascade
);

-- Personal invitations. Contact details are visible to admins only.
create table public.invitations (
  id                uuid primary key default gen_random_uuid(),
  event_id          uuid not null references public.events (id) on delete cascade,
  member_id         uuid not null unique,
  channel           public.invite_channel not null,
  email             text check (email = lower(email)),
  phone             text check (phone ~ '^[0-9]{8,15}$'),     -- digits with country code
  token_hash        text not null unique,                     -- SEC-3: the token itself is never stored
  expires_at        timestamptz,
  revoked_at        timestamptz,
  last_reminded_at  timestamptz,
  invited_by        uuid references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now(),
  foreign key (event_id, member_id) references public.event_members (event_id, id) on delete cascade,
  check (email is not null or phone is not null)
);
create unique index invitations_event_email on public.invitations (event_id, email) where email is not null;  -- BR-4
create unique index invitations_event_phone on public.invitations (event_id, phone) where phone is not null;

-- Shareable links (INV-3, INV-5, INV-6).
create table public.event_links (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references public.events (id) on delete cascade,
  token_hash  text not null unique,
  expires_at  timestamptz,
  revoked_at  timestamptz,
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Media and files (MEM). Bytes live in Supabase Storage.
-- ---------------------------------------------------------------------------
create table public.media (
  id                  uuid primary key default gen_random_uuid(),
  event_id            uuid not null references public.events (id) on delete cascade,
  uploader_member_id  uuid not null,
  kind                public.media_kind not null default 'photo',
  storage_path        text not null unique,
  thumbnail_path      text,
  mime_type           text not null,
  size_bytes          bigint not null check (size_bytes > 0),
  width               integer,
  height              integer,
  approved            boolean not null default true,
  removed_at          timestamptz,
  removed_by          uuid references public.profiles (id) on delete set null,
  created_at          timestamptz not null default now(),
  unique (event_id, id),
  foreign key (event_id, uploader_member_id) references public.event_members (event_id, id) on delete cascade,
  check (split_part(storage_path, '/', 1) = event_id::text),
  check (kind <> 'photo' or size_bytes <= 20971520)           -- MEM-1
);

create table public.files (
  id                  uuid primary key default gen_random_uuid(),
  event_id            uuid not null references public.events (id) on delete cascade,
  uploader_member_id  uuid not null,
  name                text not null check (length(name) between 1 and 255),
  storage_path        text not null unique,
  mime_type           text not null,
  size_bytes          bigint not null check (size_bytes > 0 and size_bytes <= 20971520),
  removed_at          timestamptz,
  removed_by          uuid references public.profiles (id) on delete set null,
  created_at          timestamptz not null default now(),
  unique (event_id, id),
  foreign key (event_id, uploader_member_id) references public.event_members (event_id, id) on delete cascade,
  check (split_part(storage_path, '/', 1) = event_id::text)
);

create table public.media_removal_requests (               -- MEM-5
  media_id             uuid not null references public.media (id) on delete cascade,
  requester_member_id  uuid not null references public.event_members (id) on delete cascade,
  reason               text,
  resolved_at          timestamptz,
  created_at           timestamptz not null default now(),
  primary key (media_id, requester_member_id)
);

-- ---------------------------------------------------------------------------
-- Chat (CHT)
-- ---------------------------------------------------------------------------
create table public.messages (
  id                uuid primary key default gen_random_uuid(),
  event_id          uuid not null references public.events (id) on delete cascade,
  author_member_id  uuid not null,
  kind              public.message_kind not null default 'text',
  body              text check (length(body) <= 4000),
  media_id          uuid,
  file_id           uuid,
  latitude          double precision check (latitude between -90 and 90),
  longitude         double precision check (longitude between -180 and 180),
  reply_to_id       uuid,
  client_id         uuid,                                    -- retries do not duplicate
  pinned_at         timestamptz,
  removed_at        timestamptz,
  removed_by        uuid references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now(),
  unique (event_id, id),
  unique (author_member_id, client_id),
  foreign key (event_id, author_member_id) references public.event_members (event_id, id) on delete cascade,
  foreign key (event_id, media_id) references public.media (event_id, id) on delete cascade,
  foreign key (event_id, file_id) references public.files (event_id, id) on delete cascade,
  foreign key (event_id, reply_to_id) references public.messages (event_id, id) on delete set null (reply_to_id),
  check (removed_at is not null or coalesce(btrim(body), '') <> '' or media_id is not null
         or file_id is not null or latitude is not null or kind = 'poll')
);

create table public.message_mentions (
  message_id  uuid not null references public.messages (id) on delete cascade,
  member_id   uuid not null references public.event_members (id) on delete cascade,
  primary key (message_id, member_id)
);

create table public.chat_member_state (
  member_id     uuid primary key references public.event_members (id) on delete cascade,
  last_read_at  timestamptz not null default now(),
  muted         boolean not null default false,
  mentions_when_muted boolean not null default true          -- CHT-4
);

-- ---------------------------------------------------------------------------
-- Tasks (TSK)
-- ---------------------------------------------------------------------------
create table public.tasks (
  id                 uuid primary key default gen_random_uuid(),
  event_id           uuid not null references public.events (id) on delete cascade,
  parent_task_id     uuid,                                   -- R2 subtasks
  title              text not null check (length(btrim(title)) between 1 and 200),
  owner_member_id    uuid,                                   -- D10: one owner
  due_date           date,
  priority           public.task_priority not null default 'medium',
  status             public.task_status not null default 'not_started',
  blocked_reason     text,
  accepted_at        timestamptz,                            -- TSK-3
  completed_at       timestamptz,
  source_message_id  uuid,                                   -- CHT-8
  created_by         uuid references public.profiles (id) on delete set null,
  deleted_at         timestamptz,                            -- allows undo
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (event_id, id),
  foreign key (event_id, parent_task_id) references public.tasks (event_id, id) on delete cascade,
  foreign key (event_id, owner_member_id) references public.event_members (event_id, id)
    on delete set null (owner_member_id),
  foreign key (event_id, source_message_id) references public.messages (event_id, id)
    on delete set null (source_message_id),
  check (status <> 'blocked' or coalesce(btrim(blocked_reason), '') <> '')   -- BR-10
);

create table public.task_comments (
  id                uuid primary key default gen_random_uuid(),
  event_id          uuid not null,
  task_id           uuid not null,
  author_member_id  uuid not null,
  body              text not null check (length(btrim(body)) between 1 and 4000),
  created_at        timestamptz not null default now(),
  unique (event_id, id),
  foreign key (event_id, task_id) references public.tasks (event_id, id) on delete cascade,
  foreign key (event_id, author_member_id) references public.event_members (event_id, id) on delete cascade
);

create table public.task_comment_mentions (
  comment_id  uuid not null references public.task_comments (id) on delete cascade,
  member_id   uuid not null references public.event_members (id) on delete cascade,
  primary key (comment_id, member_id)
);

create table public.attachments (                          -- TSK-4
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references public.events (id) on delete cascade,
  task_id     uuid not null,
  comment_id  uuid,
  file_id     uuid,
  media_id    uuid,
  created_at  timestamptz not null default now(),
  foreign key (event_id, task_id) references public.tasks (event_id, id) on delete cascade,
  foreign key (event_id, comment_id) references public.task_comments (event_id, id) on delete cascade,
  foreign key (event_id, file_id) references public.files (event_id, id) on delete cascade,
  foreign key (event_id, media_id) references public.media (event_id, id) on delete cascade,
  check (num_nonnulls(file_id, media_id) = 1)
);

-- ---------------------------------------------------------------------------
-- Notifications, moderation, history
-- ---------------------------------------------------------------------------
create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  event_id    uuid references public.events (id) on delete cascade,
  type        public.notification_type not null,
  data        jsonb not null default '{}',
  link        text not null,
  dedupe_key  text,                                          -- stops repeat reminders
  read_at     timestamptz,
  sent_at     timestamptz,                                   -- set by the delivery worker
  created_at  timestamptz not null default now(),
  unique (user_id, dedupe_key)
);

create table public.notification_preferences (             -- NTF-3
  user_id  uuid not null references public.profiles (id) on delete cascade,
  type     public.notification_type not null,
  push     boolean not null default true,
  email    boolean not null default true,
  sms      boolean not null default false,
  primary key (user_id, type)
);

create table public.push_tokens (
  token         text primary key,
  user_id       uuid not null references public.profiles (id) on delete cascade,
  platform      text not null check (platform in ('ios','android','web')),
  last_seen_at  timestamptz not null default now()
);

create table public.reports (                              -- CHT-3
  id                 uuid primary key default gen_random_uuid(),
  event_id           uuid not null references public.events (id) on delete cascade,
  reporter_id        uuid not null references public.profiles (id) on delete cascade,
  message_id         uuid references public.messages (id) on delete cascade,
  media_id           uuid references public.media (id) on delete cascade,
  reported_user_id   uuid references public.profiles (id) on delete cascade,
  reason             text not null check (length(btrim(reason)) > 0),
  status             public.report_status not null default 'open',
  created_at         timestamptz not null default now(),
  check (num_nonnulls(message_id, media_id, reported_user_id) = 1)
);

create table public.audit_log (                            -- also feeds the R2 activity feed
  id          bigint generated always as identity primary key,
  event_id    uuid not null references public.events (id) on delete cascade,
  actor_id    uuid references public.profiles (id) on delete set null,
  action      text not null,
  target_id   uuid,
  details     jsonb not null default '{}',
  created_at  timestamptz not null default now()
);

-- Objects the server must delete through the Storage API after rows are purged.
create table private.storage_deletion_queue (
  id            bigint generated always as identity primary key,
  bucket        text not null,
  path          text not null,
  queued_at     timestamptz not null default now(),
  processed_at  timestamptz
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------
create index on public.events (created_by);
create index on public.events (deleted_at) where deleted_at is not null;
create index on public.event_functions (event_id, starts_at);
create index on public.event_members (user_id);
create index on public.rsvps (function_id, status);
create index on public.rsvps (event_id);
create index on public.event_links (event_id);
create index on public.media (event_id, created_at desc) where removed_at is null;
create index on public.files (event_id, created_at desc) where removed_at is null;
create index on public.messages (event_id, created_at desc);
create index on public.message_mentions (member_id);
create index on public.tasks (event_id, status) where deleted_at is null;
create index on public.tasks (owner_member_id) where deleted_at is null;
create index on public.tasks (due_date) where deleted_at is null and status <> 'completed';
create index on public.task_comments (task_id, created_at);
create index on public.attachments (task_id);
create index on public.notifications (user_id, created_at desc);
create index on public.reports (event_id, status);
create index on public.audit_log (event_id, created_at desc);
-- PLN-12 search
create index on public.events   using gin (to_tsvector('simple', title || ' ' || description));
create index on public.tasks    using gin (to_tsvector('simple', title));
create index on public.messages using gin (to_tsvector('simple', coalesce(body, '')));
