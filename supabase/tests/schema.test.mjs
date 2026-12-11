// Runs every migration on PGlite (a local Postgres) and checks rules and access.
// Supabase's auth, storage and realtime parts are replaced by small stand-ins.
//
// Usage: node schema.test.mjs <path to the @electric-sql/pglite dist/index.js>
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const { PGlite } = await import(process.argv[2] ? pathToFileURL(resolve(process.argv[2])).href : '@electric-sql/pglite');
const db = new PGlite();

await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, phone text,
    email_confirmed_at timestamptz, phone_confirmed_at timestamptz, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner_id text);
  alter table storage.objects enable row level security;
  grant usage on schema public, auth, storage to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant select, insert, delete on storage.objects to authenticated;
  create publication supabase_realtime;
  -- Supabase grants broad defaults; the migrations must remove them
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
`);

const dir = join(here, '..', 'migrations');
for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
  try {
    await db.exec(readFileSync(join(dir, file), 'utf8'));
    console.log('applied', file);
  } catch (error) {
    console.error(`FAILED to apply ${file}: ${error.message}\n${error.where ?? ''} position ${error.position ?? ''}`);
    process.exit(1);
  }
}

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
  } catch (error) {
    failed++;
    console.error(`  FAIL ${name}: ${error.message}`);
  } finally {
    await db.exec('reset role');
  }
}
const equal = (actual, expected, what = '') => {
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(`${what} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
};
const rejects = async (promise, pattern) => {
  try {
    await promise;
  } catch (error) {
    if (pattern.test(error.message)) return;
    throw new Error(`wrong error: ${error.message}`);
  }
  throw new Error(`expected an error matching ${pattern}`);
};

/** Run a query as a signed-in user (or anon when user is null). */
async function as(user, sql, params = []) {
  await db.exec('reset role');
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [user ?? '']);
  await db.exec(`set role ${user ? 'authenticated' : 'anon'}`);
  try {
    return (await db.query(sql, params)).rows;
  } finally {
    await db.exec('reset role');
  }
}
const admin = async (sql, params = []) => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`);
  return (await db.query(sql, params)).rows;
};
const one = async (user, sql, params) => Object.values((await as(user, sql, params))[0])[0];
const count = async (user, table, where = 'true', params = []) =>
  Number(await one(user, `select count(*) from ${table} where ${where}`, params));

async function newUser(name) {
  const [row] = await admin(
    `insert into auth.users (email, email_confirmed_at, raw_user_meta_data)
     values ($1, now(), jsonb_build_object('name', $2::text)) returning id`,
    [`${name.toLowerCase()}@example.com`, name],
  );
  return row.id;
}

const meera = await newUser('Meera');
const arjun = await newUser('Arjun');
const priya = await newUser('Priya');
const suresh = await newUser('Suresh');
const outsider = await newUser('Outsider');
let ev, fn, ids = {}, tokens = {};
const day = (n) => new Date(Date.now() + n * 864e5).toISOString();
const date = (n) => day(n).slice(0, 10);

await test('every public table has row level security', async () => {
  equal(await admin(`select tablename from pg_tables where schemaname in ('public','private') and not rowsecurity
                     and tablename <> 'platform_admins'`), []);
});
await test('anon has no table access and only one function', async () => {
  equal(await admin(`select table_name from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public'`), []);
  const fns = await admin(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public','private') and has_function_privilege('anon', p.oid, 'execute')
      and has_schema_privilege('anon', n.oid, 'usage') order by 1`);
  equal(fns.map((f) => f.proname), ['get_invitation']);
});

await test('creating an event makes the host an accepted admin', async () => {
  ev = await one(meera, `select create_event('Lakshmi''s Birthday', 'birthday', $1)`, [day(10)]);
  [{ id: fn }] = await as(meera, `select id from event_functions where event_id = $1`, [ev]);
  equal(await as(meera, `select m.role, r.status from event_members m join rsvps r on r.member_id = m.id`),
    [{ role: 'admin', status: 'accepted' }]);
  equal(await one(meera, `select event_state(e) from events e where id = $1`, [ev]), 'draft');
});
await test('a past start is rejected', async () => {
  await rejects(as(meera, `select create_event('Old', 'party', $1)`, [day(-1)]), /in the past/);
});
await test('outsiders see nothing and cannot write', async () => {
  for (const t of ['events', 'event_functions', 'event_members', 'rsvps', 'tasks', 'messages', 'media', 'files'])
    equal(await count(outsider, t), 0, t);
  await rejects(as(outsider, `select invite_person($1, 'x', 'x@example.com')`, [ev]), /cannot invite/);
  await rejects(as(outsider, `insert into events (title) values ('x')`), /permission denied/);
});

await test('inviting activates the event, merges duplicates and hides token hashes', async () => {
  for (const [name, user] of [['Arjun', arjun], ['Priya', priya], ['Suresh', suresh]]) {
    const r = await one(meera, `select invite_person($1, $2, $3)`, [ev, name, `${name.toUpperCase()}@example.com`]);
    tokens[user] = r.token;
    ids[user] = r.member_id;
  }
  const again = await one(meera, `select invite_person($1, 'Arjun', 'arjun@example.com')`, [ev]);
  equal(again.member_id, ids[arjun], 'merged member');
  tokens[arjun] = again.token;
  equal(await count(meera, 'event_members'), 4);
  equal(await one(meera, `select status from events where id = $1`, [ev]), 'active');
  await rejects(as(meera, `select token_hash from invitations`), /permission denied/);
});
await test('invitation page works before sign-in and rejects bad tokens', async () => {
  equal((await one(null, `select get_invitation($1)`, [tokens[arjun]])).title, "Lakshmi's Birthday");
  equal(await one(null, `select get_invitation('nope')`), null);
  await rejects(as(null, `select * from events`), /permission denied/);
});
await test('a pending invitee sees basics but not the group', async () => {
  equal(await count(suresh, 'events'), 1);
  equal(await count(suresh, 'event_members'), 1, 'only self');
  equal(await count(suresh, 'tasks'), 0);
  equal(await count(suresh, 'invitations'), 0);
});
await test('replies grant access and counts', async () => {
  for (const u of [arjun, priya]) equal(await one(u, `select respond_rsvp($1, 'accepted')`, [fn]), 'accepted');
  equal(await count(priya, 'event_members'), 3, 'attendees only');
  equal(await count(meera, 'event_members'), 4);
  const [h] = await as(meera, `select accepted, pending from headcount_view where event_id = $1`, [ev]);
  equal([Number(h.accepted), Number(h.pending)], [3, 1]);
});
await test('roles: only admins change roles and the last admin is protected', async () => {
  equal((await as(priya, `update event_members set role = 'admin' where id = $1 returning id`, [ids[priya]])).length, 0);
  await as(meera, `update event_members set role = 'coordinator' where id = $1`, [ids[arjun]]);
  await rejects(as(meera, `select leave_event($1)`, [ev]), /admin first/);
  await rejects(admin(`delete from auth.users where id = $1`, [meera]), /admin first/);
});
await test('coordinator invites only when enabled', async () => {
  await rejects(as(arjun, `select invite_person($1, 'K', 'k@example.com')`, [ev]), /cannot invite/);
});

let task;
await test('managers create tasks; due date and owner are validated', async () => {
  task = await one(arjun, `insert into tasks (event_id, title, owner_member_id, due_date, created_by)
    values ($1, 'Cake', $2, $3, $4) returning id`, [ev, ids[priya], date(3), arjun]);
  await rejects(as(priya, `insert into tasks (event_id, title, created_by) values ($1, 'x', $2)`, [ev, priya]), /row-level security/);
  await rejects(as(meera, `update tasks set due_date = $2 where id = $1`, [task, date(-3)]), /in the past/);
  await rejects(as(meera, `update tasks set owner_member_id = $2 where id = $1`, [task, ids[suresh]]), /event group/);
  equal(await count(priya, 'notifications', `type = 'task_assigned'`), 1);
});
await test('an owner changes status only, and Blocked needs a reason', async () => {
  await rejects(as(priya, `update tasks set title = 'Mine' where id = $1`, [task]), /only change the status/);
  await rejects(as(priya, `update tasks set status = 'blocked' where id = $1`, [task]), /check constraint/);
  await as(priya, `update tasks set status = 'blocked', blocked_reason = 'Shop closed' where id = $1`, [task]);
  await as(priya, `update tasks set status = 'in_progress' where id = $1`, [task]);
  equal(await one(priya, `select blocked_reason from tasks where id = $1`, [task]), null);
});
await test('declining a task unassigns it', async () => {
  await as(priya, `select respond_to_task($1, false)`, [task]);
  equal(await one(meera, `select owner_member_id from tasks where id = $1`, [task]), null);
  await as(meera, `update tasks set owner_member_id = $2 where id = $1`, [task, ids[priya]]);
});

let msg;
await test('chat: members post as themselves; mentions notify; removal hides text', async () => {
  msg = await one(priya, `insert into messages (event_id, author_member_id, body) values ($1, $2, 'Hi @Meera') returning id`, [ev, ids[priya]]);
  await rejects(as(priya, `insert into messages (event_id, author_member_id, body) values ($1, $2, 'fake')`, [ev, ids[arjun]]), /row-level security/);
  await rejects(as(priya, `insert into messages (event_id, author_member_id, kind, body) values ($1, $2, 'announcement', 'x')`, [ev, ids[priya]]), /row-level security/);
  await rejects(as(suresh, `insert into messages (event_id, author_member_id, body) values ($1, $2, 'x')`, [ev, ids[suresh]]), /row-level security/);
  const host = await one(meera, `select id from event_members where user_id = $1`, [meera]);
  await as(priya, `insert into message_mentions values ($1, $2)`, [msg, host]);
  equal(await count(meera, 'notifications', `type = 'mention'`), 1);
  await rejects(as(arjun, `select remove_message($1)`, [msg]), /not allowed/);
  await as(meera, `select remove_message($1)`, [msg]);
  equal(await one(arjun, `select body from messages where id = $1`, [msg]), null);
  equal(await count(arjun, 'audit_log'), 0);
});
await test('muting and read state belong to their owner', async () => {
  await as(priya, `insert into chat_member_state (member_id, muted) values ($1, true)`, [ids[priya]]);
  equal(await count(meera, 'chat_member_state'), 0);
  await rejects(as(meera, `insert into chat_member_state (member_id) values ($1)`, [ids[arjun]]), /row-level security/);
});

await test('photos: quota, path, access and soft removal', async () => {
  const path = `${ev}/a.jpg`;
  await as(priya, `insert into storage.objects (bucket_id, name, owner_id) values ('event-media', $1, $2)`, [path, priya]);
  const id = await one(priya, `insert into media (event_id, uploader_member_id, storage_path, mime_type, size_bytes)
    values ($1, $2, $3, 'image/jpeg', 1000) returning id`, [ev, ids[priya], path]);
  equal(Number(await one(meera, `select storage_used_bytes from events where id = $1`, [ev])), 1000);
  equal(await count(arjun, 'storage.objects'), 1);
  equal(await count(suresh, 'storage.objects'), 0);
  await rejects(as(suresh, `insert into storage.objects (bucket_id, name) values ('event-media', $1)`, [`${ev}/b.jpg`]), /row-level security/);
  await rejects(as(priya, `insert into media (event_id, uploader_member_id, storage_path, mime_type, size_bytes)
    values ($1, $2, 'elsewhere/c.jpg', 'image/jpeg', 1)`, [ev, ids[priya]]), /check constraint/);
  await admin(`update events set storage_quota_bytes = 1500 where id = $1`, [ev]);
  await rejects(as(priya, `insert into files (event_id, uploader_member_id, name, storage_path, mime_type, size_bytes)
    values ($1, $2, 'a', $3, 'text/plain', 600)`, [ev, ids[priya], `${ev}/d.txt`]), /storage is full/);
  await rejects(as(meera, `update events set storage_quota_bytes = 999999 where id = $1`, [ev]), /permission denied/);
  await as(priya, `update media set removed_at = now() where id = $1`, [id]);
  equal(await count(arjun, 'media'), 0);
  equal(await count(arjun, 'storage.objects'), 0, 'removed object hidden');
});

await test('nobody but an admin can restore a photo removed by an admin', async () => {
  const id = await one(priya, `insert into media (event_id, uploader_member_id, storage_path, mime_type, size_bytes)
    values ($1, $2, $3, 'image/jpeg', 10) returning id`, [ev, ids[priya], `${ev}/e.jpg`]);
  await as(priya, `update media set removed_at = now() where id = $1`, [id]);
  await as(priya, `update media set removed_at = null where id = $1`, [id]);
  await as(meera, `update media set removed_at = now() where id = $1`, [id]);
  await rejects(as(priya, `update media set removed_at = null where id = $1`, [id]), /Only an admin/);
  await rejects(as(priya, `update media set approved = false where id = $1`, [id]), /Only an admin/);
  await admin(`delete from media where id = $1`, [id]);
});

await test('changing the date asks for reconfirmation and notifies', async () => {
  await as(meera, `update event_functions set starts_at = $2, ends_at = $3 where id = $1`, [fn, day(12), day(12.2)]);
  equal(await one(priya, `select needs_reconfirm from rsvps where member_id = $1`, [ids[priya]]), true);
  equal(await count(priya, 'notifications', `type = 'event_changed'`), 1);
});
await test('leaving unassigns open tasks and keeps the member row', async () => {
  await as(priya, `select leave_event($1)`, [ev]);
  equal(await one(meera, `select owner_member_id from tasks where id = $1`, [task]), null);
  equal(await count(priya, 'messages'), 0);
  equal(await count(meera, 'event_members'), 4);
});
await test('shared link with approval, and revocation', async () => {
  await as(meera, `update events set require_approval = true where id = $1`, [ev]);
  const link = await one(meera, `select create_event_link($1)`, [ev]);
  const m = await one(outsider, `select accept_invitation($1)`, [link]);
  await as(outsider, `select respond_rsvp($1, 'accepted')`, [fn]);
  equal(await count(outsider, 'messages'), 0, 'not approved yet');
  await as(meera, `update event_members set approved = true where id = $1`, [m]);
  equal(await count(outsider, 'messages'), 1);
  await as(meera, `update event_links set revoked_at = now() where event_id = $1`, [ev]);
  equal(await one(null, `select get_invitation($1)`, [link]), null);
});
await test('a forwarded personal link needs approval', async () => {
  const stranger = await newUser('Stranger');
  const m = await one(stranger, `select accept_invitation($1)`, [tokens[suresh]]);
  equal(await one(stranger, `select approved from event_members where id = $1`, [m]), false);
});
await test('capacity puts people on a waitlist and promotes them', async () => {
  await admin(`update events set capacity = 3 where id = $1`, [ev]);
  equal(await one(suresh, `select respond_rsvp($1, 'accepted')`, [fn]), 'waitlisted');
  await as(arjun, `select respond_rsvp($1, 'declined')`, [fn]);
  equal(await one(suresh, `select status from rsvps where member_id = $1`, [ids[suresh]]), 'accepted');
});
await test('invalid state changes are refused', async () => {
  await rejects(as(meera, `update events set status = 'archived' where id = $1`, [ev]), /has ended/);
  await rejects(as(meera, `update events set status = 'draft' where id = $1`, [ev]), /cannot go from/);
});
await test('invitee who signs up later is linked automatically', async () => {
  const r = await one(meera, `select invite_person($1, 'Late', 'late@example.com')`, [ev]);
  const late = await newUser('Late');
  equal(await one(late, `select id from event_members where user_id = $1`, [late]), r.member_id);
});

await test('planning tools: budget privacy, poll rule, check-in, copy, template', async () => {
  await as(meera, `insert into budget_categories (event_id, name) values ($1, 'Food')`, [ev]);
  await as(suresh, `select 1`);
  equal(await count(suresh, 'budget_categories'), 0);
  const poll = await one(meera, `insert into polls (event_id, question) values ($1, 'Cake?') returning id`, [ev]);
  const options = await as(meera, `insert into poll_options (event_id, poll_id, label) values ($1, $2, 'A'), ($1, $2, 'B') returning id`, [ev, poll]);
  await as(suresh, `insert into poll_votes (poll_id, option_id, member_id) values ($1, $2, $3)`, [poll, options[0].id, ids[suresh]]);
  await rejects(as(suresh, `insert into poll_votes (poll_id, option_id, member_id) values ($1, $2, $3)`, [poll, options[1].id, ids[suresh]]), /one answer/);
  const code = await one(suresh, `select my_check_in_code($1)`, [ev]);
  equal(await one(meera, `select check_in($1, $2)`, [fn, code]), 'checked_in');
  equal(await one(meera, `select check_in($1, $2)`, [fn, code]), 'already_checked_in');
  const copy = await one(meera, `select duplicate_event($1, $2)`, [ev, day(40)]);
  equal(await count(meera, 'tasks', 'event_id = $1', [copy]), 1);
  const added = await one(meera, `select apply_template($1, array(select id from template_tasks limit 3))`, [copy]);
  equal(added, 3);
});

await test('marketplace: approval, search, quote, booking, review', async () => {
  const vendorUser = await newUser('Vendor');
  const vendor = await one(vendorUser, `insert into vendors (owner_id, business_name, phone, address, latitude, longitude)
    values ($1, 'Good Food', '900', 'Bellandur', 12.93, 77.67) returning id`, [vendorUser]);
  await as(vendorUser, `insert into vendor_services (vendor_id, category_id, name, price_min, price_max, preferences)
    select $1, id, 'Lunch', 100, 500, '{vegetarian}' from vendor_categories where slug = 'caterer'`, [vendor]);
  const search = () => as(meera, `select * from search_vendors('caterer', 12.92, 77.66, $1, 40, 1000, '{vegetarian}')`, [date(12)]);
  equal((await search()).length, 0, 'unapproved hidden');
  await rejects(as(vendorUser, `update vendors set status = 'approved' where id = $1`, [vendor]), /permission denied/);
  await rejects(as(vendorUser, `select moderate_vendor($1, 'approved')`, [vendor]), /not allowed/);
  await admin(`update vendors set status = 'approved' where id = $1`, [vendor]);
  equal((await search()).length, 1);
  const enquiry = await one(meera, `insert into enquiries (event_id, vendor_id, created_by, needed_on, message)
    values ($1, $2, $3, $4, 'Lunch?') returning id`, [ev, vendor, meera, date(0)]);
  const quote = await one(vendorUser, `insert into quotes (enquiry_id, amount, terms, valid_until)
    values ($1, 5000, 'Standard', $2) returning id`, [enquiry, date(5)]);
  const booking = await one(meera, `select accept_quote($1)`, [quote]);
  const review = `insert into reviews (booking_id, vendor_id, author_id, rating) values ($1, $2, $3, 5)`;
  await rejects(as(meera, review, [booking, vendor, meera]), /row-level security/);
  await as(vendorUser, `select set_booking_status($1, 'confirmed')`, [booking]);
  await as(vendorUser, `select set_booking_status($1, 'completed')`, [booking]);
  await as(meera, review, [booking, vendor, meera]);
  equal(await count(outsider, 'bookings'), 0);
  await rejects(as(meera, `insert into payments (booking_id, provider, provider_reference, amount, currency)
    values ($1, 'x', 'y', 1, 'INR')`, [booking]), /permission denied/);
});

await test('a customer with a booking can still delete their account', async () => {
  await as(meera, `update event_members set role = 'admin' where id = $1`, [ids[arjun]]);
  await as(arjun, `select respond_rsvp($1, 'accepted')`, [fn]).catch(() => {});
  const customer = await newUser('Customer');
  const [v] = await admin(`select id, owner_id from vendors limit 1`);
  const own = await one(customer, `select create_event('Mine', 'party', $1)`, [day(20)]);
  const q = await one(customer, `insert into enquiries (event_id, vendor_id, created_by, needed_on, message)
    values ($1, $2, $3, $4, 'Hi') returning id`, [own, v.id, customer, date(20)]);
  const quote = await one(v.owner_id, `insert into quotes (enquiry_id, amount, terms, valid_until)
    values ($1, 1, 't', $2) returning id`, [q, date(5)]);
  await as(customer, `select accept_quote($1)`, [quote]);
  await as(customer, `select delete_event($1, 'Mine')`, [own]);
  await admin(`delete from auth.users where id = $1`, [customer]);
  equal(await admin(`select count(*)::int as n from bookings where customer_id is null`), [{ n: 1 }]);
});

await test('reminders are queued once', async () => {
  await admin(`select private.queue_reminders()`);
  const before = await admin(`select count(*)::int as n from notifications`);
  await admin(`select private.queue_reminders()`);
  equal(await admin(`select count(*)::int as n from notifications`), before);
});
await test('delete, restore and purge', async () => {
  await rejects(as(meera, `select delete_event($1, 'wrong')`, [ev]), /confirm/);
  await as(meera, `select delete_event($1, 'Lakshmi''s Birthday')`, [ev]);
  equal(await count(suresh, 'messages'), 0, 'chat hidden');
  equal(await count(meera, 'media'), 1, 'photos still downloadable');
  await as(meera, `select restore_event($1)`, [ev]);
  equal(await count(suresh, 'messages'), 1);
  await as(meera, `select delete_event($1, 'Lakshmi''s Birthday')`, [ev]);
  await admin(`update events set deleted_at = now() - interval '31 days' where id = $1`, [ev]);
  await rejects(as(meera, `select restore_event($1)`, [ev]), /no longer be restored/);
  equal(await admin(`select private.purge_deleted_events() as n`), [{ n: 1 }]);
  equal(await admin(`select count(*)::int as n from messages where event_id = $1`, [ev]), [{ n: 0 }]);
  equal((await admin(`select count(*)::int as n from private.storage_deletion_queue`))[0].n >= 1, true);
  equal(await admin(`select count(*)::int as n from bookings`), [{ n: 2 }], 'booking records kept');
});

const [{ n: tables }] = await admin(`select count(*)::int as n from pg_tables where schemaname = 'public'`);
console.log(`\n${tables} public tables. ${passed} passed, ${failed} failed.`);
process.exit(failed ? 1 : 0);
