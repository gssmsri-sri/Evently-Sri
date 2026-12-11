# Evently-Sri (Event Workspace)

Event Workspace helps one person plan an event and the group around it. An organiser creates an event, invites people by link, email or phone, tracks who is coming, assigns tasks, runs a group chat, shares photos and files, and keeps a record afterwards.

The app is built with React and Vite on the front end, and Supabase (Postgres, sign-in, file storage, realtime and scheduled jobs) on the back end. The web app is deployed on Vercel.

## What the app does

**Sign-in and account**
- Sign up and sign in with email and password through Supabase Auth.
- Change your email, set your display name and language, and choose which notifications you get.
- Download a copy of your data as JSON (built on the server) and delete your account.

**Events**
- Create an event with functions (for example a lunch and a party on the same day), a venue (searchable through OpenStreetMap), a time zone and a description.
- Set visibility of the guest list, let coordinators invite people, and set an RSVP deadline.
- Admins can edit settings, cancel, archive or delete an event. Deleted events are kept for 30 days and then removed.
- Add an event to your calendar as an .ics file.

**People and invitations**
- Invite people by email or phone. The invitation link opens a public page that shows the event. Signed-in guests can accept and reply Yes, Maybe or No.
- Admins can make a coordinator or return them to a member.
- Remind people who have not replied. A reminder goes to an in-app notification for people with accounts, and by email, with a fresh link, for invitees with an email address.

**Tasks**
- Create tasks with a status (not started, in progress, blocked, completed), a priority, a due date and one or more owners.
- Comment on tasks and @mention people. Overdue and due-soon tasks raise notifications.

**Chat**
- A group chat for each event with @mentions. Messages that fail to send stay in the box, so you can press Send again.

**Memories and files**
- Upload photos and files. Photos are re-encoded in the browser, which removes location (GPS) and other metadata.
- A photo viewer opens each photo in a gallery. Selected photos can be downloaded.
- Each event has a storage limit. The storage meter warns at 80% and says when storage is full.
- Admins manage shared files.

**On the day and afterwards**
- An event-day view shows urgent tasks, the schedule, key contacts and the venue, and lets guests share a photo to Memories.
- Wrap up an event by keeping it, archiving it or deleting it.

**Live updates**
- Chat, replies, tasks, photos, files and event details update on their own, without a page refresh.

**Legal**
- A privacy notice (`/privacy`) and terms (`/terms`) are linked from sign-in and from a footer on every screen. The text is a generic draft and needs review by counsel before launch.

## Repository layout

| Path | What it is |
|---|---|
| `web-app/` | The Event Workspace web app (React, Vite, TypeScript, Supabase). This is the main app. |
| `supabase/` | Database migrations, row-level security, Edge Functions and tests for the Supabase project. |
| `prototype/` | The first clickable prototype. It has no backend and keeps data in the browser. Kept for reference. |
| `REQUIREMENTS.md` | Product requirements, scope by release (R1 to R3) and open decisions. |
| `DEVELOPER_REQUIREMENTS.md` | Developer and UX specification. |

### `web-app/` structure

| Folder | Contents |
|---|---|
| `src/app/` | Route table, the app shell (sidebar on desktop, bottom bar on phones), and the event frame with its tabs |
| `src/pages/auth/` | Sign in, sign up, privacy notice and terms |
| `src/pages/home/` | Home, alerts and profile |
| `src/pages/events/` | Events list, create event, event day |
| `src/pages/event/` | Overview, invite, people, tasks, task detail, chat, memories, files, settings and wrap-up |
| `src/pages/invite/` | Public invitation page |
| `src/components/` | Shared pieces: photo viewer, venue search, storage meter, mention input, footer |
| `src/lib/` | Supabase client, session, the workspace (data loading and actions), shared types, media and calendar helpers, upload queue |

## Run the web app

You need a current Node.js LTS release and a Supabase project.

1. Copy the example settings file and fill in your project's values:

   ```bash
   cd web-app
   cp .env.example .env.local
   ```

   Set `VITE_SUPABASE_URL` to your project URL and `VITE_SUPABASE_ANON_KEY` to its publishable (anon) key. Never commit `.env.local`.

2. Install and start the app:

   ```bash
   npm install
   npm run dev
   ```

   Open the address Vite prints, normally http://localhost:5173.

| Command | Purpose |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Type check and build for production (output in `dist/`) |
| `npm run typecheck` | Type check only |
| `npm run preview` | Serve the production build locally |

Without the two settings, the app still starts, but sign-in and data are unavailable.

## Set up the Supabase backend

The database is defined in `supabase/migrations/`. Apply the files in order to a new Supabase project. Test on a non-production project first. See [`supabase/README.md`](supabase/README.md) for the table list and access rules.

Migrations from `20261210100000` onward were added during development: invitation reminders, cleanup jobs, realtime tables and account export. Each one was applied to the live project directly, so the migration history on the project may not match these files one-to-one. Check the project's migration list before running `supabase db push`.

### Edge Functions

Deploy these from `supabase/functions/`. Each one is called by a scheduled job, or by the app.

| Function | Called by | What it does |
|---|---|---|
| `send-notifications` | Scheduled, every minute | Sends queued notification emails through Resend |
| `send-invitation-reminders` | Scheduled, every minute | Sends invitation reminder emails, each with a new invitation link |
| `process-storage-deletions` | Scheduled, every 5 minutes | Deletes queued photos and files from storage |
| `export-account` | The app (profile page) | Builds the signed-in person's data as a JSON file |
| `delete-account` | The app (profile page) | Deletes the signed-in person's account |

The email functions need the `RESEND_API_KEY` secret, and may use `EMAIL_FROM` and `APP_URL`. Set these in the Supabase project's function secrets, not in the code.

### Scheduled jobs

| Job | Schedule | What it does |
|---|---|---|
| `send-email-notifications` | Every minute | Runs `send-notifications` |
| `send-invitation-reminders` | Every minute | Runs `send-invitation-reminders` |
| `process-storage-deletions` | Every 5 minutes | Runs `process-storage-deletions` |
| `queue-reminders` | Every 15 minutes | Creates event and task reminders |
| `purge-deleted-events` | Daily, 03:00 UTC | Permanently removes events deleted more than 30 days ago |

The scheduled jobs call the functions with the project's anon key, which is stored in the `cron.job` table. Rotate the key in the database if it is ever exposed.

## Deploy

The web app deploys to Vercel. From `web-app/`, run:

```bash
npx vercel deploy --prod
```

Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to the Vercel project's environment variables for the production environment. The `web-app/vercel.json` file sets the build output and the single-page-app rewrite.

## Status

**Built and connected to the Supabase project:** sign-up and sign-in, events, invitations and replies, tasks, chat, photo and file uploads, the photo viewer, storage limits, live updates, reminders by email and in-app notification, the scheduled cleanup jobs, and account export and deletion.

**Not built yet (R1 items):**
- Opting out of invitations, leaving an event, and removing a member
- Deleting a chat message
- Accepting or declining a task
- Restoring a deleted event
- A join-approval screen

**Not checked end to end:** the signed-in screens were tested in the database and by code review, but not all of them have been run in a browser with a real account. Test the flows listed above on a staging project before a launch.

**Before launch:**
- Replace the generic privacy notice and terms with text reviewed by counsel, and fill in the contact address and governing law.
- Turn on leaked-password protection in Supabase Auth, and confirm the one-time code settings.
- Review the database advisor warnings.

## Earlier prototype

`prototype/` is the first clickable version. It has no backend, uses demo sign-in (any email or phone, code `123456`), and keeps data in the browser. To run it:

```bash
cd prototype
npm install
npm run dev
```

Its tests (`npm test`) cover the business rules and permissions.
