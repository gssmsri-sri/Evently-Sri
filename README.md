# Evently-Sri

An event planning app: one place to plan, coordinate, communicate and remember an event. Invite people, track RSVPs, assign tasks, chat with the event group, and share photos.

## Contents

| Path | What it is |
|---|---|
| `prototype/` | Clickable mobile-first React + Vite prototype. No backend: data is kept in the browser. |
| `supabase/` | Postgres migrations for the planned Supabase backend (releases R1 to R3), with row-level security and tests. Not yet connected to the prototype. |
| `REQUIREMENTS.md` | Product requirements, scope by phase, and open decisions. |
| `DEVELOPER_REQUIREMENTS.md` | Developer and UX specification, including the prototype build guide. |

## Run the prototype

Needs Node.js (tested with version 24).

```bash
cd prototype
npm install
npm run dev
```

Open the address Vite prints, normally http://localhost:5173.

| Command | Purpose |
|---|---|
| `npm test` | Tests for business rules and permissions |
| `npm run build` | Type check and production build |

Demo sign-in uses any email or phone with the code `123456`. No code is really sent.

## Deploy

The prototype is linked to a Vercel project. From `prototype/`, run `npx vercel deploy --prod`. The `.vercel/` folder holds the project link and is not committed.

## Database

See [`supabase/README.md`](supabase/README.md) for the schema, the access rules, and the steps to apply the migrations to a Supabase project. Test on a non-production project first.

## Status

Early prototype. Sign-in, contacts, invitations, notifications and maps are simulated. The database has been tested only on a local stand-in Postgres.
