# Database scheme for Supabase

Built from [DEVELOPER_REQUIREMENTS.md](../DEVELOPER_REQUIREMENTS.md), covering releases R1, R2 and R3.

**Status:** tested on PGlite (a local Postgres) with stand-ins for Supabase's sign-in, storage and realtime. It has **not** been run on a real Supabase project, and the prototype app does not use it yet.

## Files

| Migration | Release | Contents |
|---|---|---|
| `…000100_core_tables.sql` | R1 | Types, tables, constraints, indexes |
| `…000200_rules_and_functions.sql` | R1 | Business rules, app functions, scheduled jobs |
| `…000300_security_storage_realtime.sql` | R1 | Row level security, privileges, storage buckets, realtime |
| `…000400_planning_tools.sql` | R2 | Templates, schedule, budget, polls, albums, check-in |
| `…000500_marketplace.sql` | R3 | Vendors, bookings, payments, reviews, seating, gifts |
| `tests/schema.test.mjs` | All | Automated checks of rules and access |

Release 1 can be applied alone (the first three files). Add the others when needed.

## Main relationships

```mermaid
erDiagram
  profiles ||--o{ event_members : "joins as"
  events ||--|{ event_functions : has
  events ||--|{ event_members : has
  event_members ||--o{ rsvps : replies
  event_functions ||--o{ rsvps : receives
  event_members ||--o| invitations : "invited by"
  events ||--o{ event_links : shares
  events ||--o{ tasks : has
  event_members |o--o{ tasks : owns
  tasks ||--o{ task_comments : has
  events ||--o{ messages : has
  event_members ||--o{ messages : writes
  events ||--o{ media : stores
  events ||--o{ files : stores
  profiles ||--o{ notifications : receives
  vendors ||--o{ vendor_services : offers
  events ||--o{ enquiries : sends
  vendors ||--o{ enquiries : receives
  enquiries ||--o{ quotes : gets
  enquiries ||--o| bookings : becomes
  bookings ||--o{ payments : "paid by"
  bookings ||--o| reviews : reviewed
```

## Tables

| Area | Tables |
|---|---|
| People | `profiles`, `user_blocks`, `data_requests` |
| Events | `events`, `event_functions`, `event_members`, `rsvps`, `invitations`, `event_links` |
| Tasks | `tasks`, `task_comments`, `task_comment_mentions`, `attachments`, `task_helpers` |
| Chat | `messages`, `message_mentions`, `chat_member_state`, `polls`, `poll_options`, `poll_votes` |
| Memories and files | `media`, `files`, `media_removal_requests`, `albums`, `album_media`, `cloud_connections`, `drive_exports` |
| Notices and safety | `notifications`, `notification_preferences`, `push_tokens`, `reports`, `audit_log` |
| Planning | `event_templates`, `template_tasks`, `schedule_items`, `budget_categories`, `expenses`, `expense_shares`, `key_contacts`, `rsvp_questions`, `rsvp_answers`, `check_ins`, `invitation_cards`, `ai_drafts` |
| Extras | `seating_tables`, `seat_assignments`, `travel_arrangements`, `location_shares`, `gift_items`, `contributions` |
| Marketplace | `vendor_categories`, `vendors`, `vendor_category_links`, `vendor_photos`, `vendor_services`, `vendor_unavailability`, `vendor_plans`, `service_requirements`, `enquiries`, `enquiry_messages`, `quotes`, `bookings`, `payments`, `refunds`, `disputes`, `reviews` |

Views: `rsvp_status_view` (adds "no response") and `headcount_view`.

## Design choices

- **An invitee is a member row.** `event_members.user_id` stays empty until the person verifies the invited email or phone, then links automatically.
- **Replies are per function.** One row in `rsvps` for each member and function, so multi-function events need no change.
- **State is derived where possible.** Use `event_state` for "event day" and "completed". Overdue is `due_date` before today and status not completed.
- **Soft delete.** Events, photos, files, tasks and messages are marked first. Deleted events are purged after 30 days.
- **Tokens are hashed.** An invitation token is returned once and cannot be read back.
- **No card or bank details.** Payment tables hold a licensed provider's references only.
- **Removed chat text** is cleared from the message and kept in `audit_log`, readable by event admins. Confirm this is acceptable in your privacy policy.

## Who can do what

Row level security enforces section 5 of the requirements. Anonymous visitors can call only `get_invitation`.

| Data | Admin | Coordinator | Member | Invitee without access |
|---|---|---|---|---|
| Event basics | Read, edit | Read | Read | Read |
| Guest list | All | All | Attendees and contributors | Self |
| Contact details | Read | No | No | No |
| Tasks | Manage | Manage | Read; update own status | No |
| Chat, photos, files | Use and moderate | Use | Use | No |
| Budget | Manage | If enabled | No | No |
| Audit log | Read | No | No | No |

## Functions the app calls

| Function | Use |
|---|---|
| `create_event` | Event, host membership and first function in one step |
| `invite_person` | Invite or merge one person; returns the token to send |
| `create_event_link` | New shareable link |
| `get_invitation` | Invitation page, before sign-in |
| `accept_invitation` | Join after verification |
| `respond_rsvp` | Reply, with deadline, capacity and waitlist |
| `opt_out`, `leave_event`, `remove_member`, `remind_member` | Membership |
| `respond_to_task` | Accept or decline a task |
| `remove_message`, `pin_message` | Chat moderation |
| `delete_event`, `restore_event` | Delete with confirmation, restore within 30 days |
| `duplicate_event`, `apply_template`, `check_in`, `my_check_in_code` | R2 |
| `search_vendors`, `accept_quote`, `set_booking_status`, `moderate_vendor`, `claim_gift` | R3 |

```js
const { data: eventId, error } = await supabase.rpc('create_event', {
  p_title: "Lakshmi's 18th Birthday", p_type: 'birthday',
  p_starts_at: '2027-05-31T12:30:00+05:30', p_venue_name: 'Zaatar',
})
```

## Things to know when writing the app

- **Name the columns** when reading `event_members`, `invitations` and `event_links`. `select('*')` is refused because some columns are private.
- **Upload paths** must start with the event id, such as `<eventId>/<uuid>.jpg`. Upload the object, then insert the `media` or `files` row.
- **Create events and replies through functions.** Direct inserts into `events`, `event_members` and `rsvps` are refused.
- **Soft delete** photos and files by setting `removed_at`.
- **Sign-in** uses Supabase Auth one-time codes. Pass `name` in the sign-up metadata. The 10-minute expiry and attempt limits are Auth settings.
- **Status names** differ from the prototype: `notStarted` is `not_started`, `inProgress` is `in_progress`, `eventDay` is `event_day`.

## Applying it later

These commands use the Supabase CLI, which `npx` downloads on first use. Run them from the project folder, and try a test project first.

```powershell
npx supabase init
```

```powershell
npx supabase link --project-ref YOUR_PROJECT_REF
```

```powershell
npx supabase db push
```

Then:

1. Enable email and phone one-time codes in Auth (phone needs an SMS provider).
2. Enable the `pg_cron` extension and schedule the jobs below in the SQL editor.
3. For R3, add your platform staff to `private.platform_admins`.
4. Run the security and performance advisors in the dashboard.

```sql
select cron.schedule('purge-deleted-events', '0 3 * * *',  $$select private.purge_deleted_events()$$);
select cron.schedule('queue-reminders',      '*/15 * * * *', $$select private.queue_reminders()$$);
```

## Not handled by the database

These need Edge Functions or another server process.

| Job | Notes |
|---|---|
| Send invitations, push, email and SMS | Read `notifications` where `sent_at` is empty; apply preferences, mute, quiet hours and chat grouping |
| Delete purged files | Process `private.storage_deletion_queue` through the Storage API |
| Check uploads | Strip location data, scan files, make thumbnails, remove uploads that never got a row. The quota counts rows, so an upload without a row is not counted |
| Account export and deletion | Process `data_requests`. A sole admin must hand over or delete events first; a vendor with bookings cannot be deleted yet |
| Delete unused invitee details (PRV-2) | Retention period still to be decided |
| Automatic RSVP reminders | Only manual reminders exist |
| Rate limits | Only a daily invitation limit exists |
| Payments, AI drafts, drive export | Provider webhooks and secrets stay on the server |

## Test

The test needs the `@electric-sql/pglite` package (version 0.6.0 was used). Pass the path to it:

```powershell
node supabase/tests/schema.test.mjs C:\path\to\node_modules\@electric-sql\pglite\dist\index.js
```
