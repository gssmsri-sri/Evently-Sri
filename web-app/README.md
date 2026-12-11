# Event Workspace web app (scaffold)

Web app scaffold for the event planning product. It has every route and screen from `DEVELOPER_REQUIREMENTS.md` section 7.2 as a placeholder, plus the shared layouts and a sign-in guard. Each placeholder lists what the screen must show and the states it must handle. Build the real screens over these files.

The prototype in `../prototype` is the clickable reference. This app is the production starting point, and it is meant to connect to the Supabase backend in `../supabase`.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type check and production build
```

Copy `.env.example` to `.env.local` and fill in the Supabase project URL and publishable key. Without them the app still runs, but `supabase` in `src/lib/supabase.ts` is `null`.

## Folder layout

```text
src/
  main.tsx                  entry point: router and session provider
  styles.css                minimal styles (replace with the design system)
  app/
    App.tsx                 route table: public, signed-in, and event routes
    routes.ts               route paths in one place
    screens.ts              screen inventory (S01 to S18) with what each must show
    AppLayout.tsx           bottom bar: Home, Events, Create, Alerts, Profile
    EventLayout.tsx         event header, five tabs, and the Files and Settings menu
    RequireSignedIn.tsx     sends signed-out people to sign-in
  components/
    ScreenPlaceholder.tsx   placeholder used until a screen is built
  lib/
    supabase.ts             Supabase client (null until configured)
    session.ts              session context (placeholder until Supabase Auth)
  pages/
    auth/                   S01 sign-in, privacy notice
    invite/                 S06 invitation page (public, by token)
    home/                   S02 home, S16 alerts, S17 profile
    events/                 S03 events list, S04 create event, S18 event day (R2)
    event/                  event screens inside an event (S05, S07 to S15)
    NotFoundPage.tsx        unknown routes
```

## Screen map

| ID | Screen | Route | File |
|---|---|---|---|
| S01 | Welcome and sign in | `/login` | `pages/auth/LoginPage.tsx` |
| – | Privacy notice | `/privacy` | `pages/auth/PrivacyPage.tsx` |
| S06 | Invitation page | `/i/:token` | `pages/invite/InvitationPage.tsx` |
| S02 | Home | `/` | `pages/home/HomePage.tsx` |
| S03 | Events | `/events` | `pages/events/EventsPage.tsx` |
| S04 | Create event | `/events/new` | `pages/events/CreateEventPage.tsx` |
| S16 | Alerts | `/notifications` | `pages/home/AlertsPage.tsx` |
| S17 | Profile | `/profile` | `pages/home/ProfilePage.tsx` |
| S07 | Overview | `/events/:id` | `pages/event/OverviewPage.tsx` |
| S05 | Invite | `/events/:id/invite` | `pages/event/InvitePage.tsx` |
| S08 | People | `/events/:id/people` | `pages/event/PeoplePage.tsx` |
| S09 | Tasks | `/events/:id/tasks` | `pages/event/TasksPage.tsx` |
| S10 | Task detail | `/events/:id/tasks/:taskId` | `pages/event/TaskDetailPage.tsx` |
| S11 | Chat | `/events/:id/chat` | `pages/event/ChatPage.tsx` |
| S12 | Memories | `/events/:id/memories` | `pages/event/MemoriesPage.tsx` |
| S13 | Files | `/events/:id/files` | `pages/event/FilesPage.tsx` |
| S14 | Settings | `/events/:id/settings` | `pages/event/SettingsPage.tsx` |
| S15 | Wrap-up | `/events/:id/complete` | `pages/event/WrapUpPage.tsx` |
| S18 | Event Day (R2) | `/events/:id/live` | `pages/events/EventDayPage.tsx` |

Not in the table: `pages/NotFoundPage.tsx` for unknown routes.

## Rules for building screens

- Keep the route in `routes.ts` and the spec in `screens.ts` in step with the requirements.
- Each screen handles **loading, empty, error, offline and no-permission** states (section 7.2).
- Check permissions on the server (row-level security in `../supabase`). The UI only hides what a person cannot do.
- Use `SCREENS` for the copy checklist, then remove `ScreenPlaceholder` once the real screen is in place.
