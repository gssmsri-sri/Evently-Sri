# Event Workspace prototype (R0)

A clickable, mobile-first prototype built from `../DEVELOPER_REQUIREMENTS.md`. There is no backend: data stays in your browser.

## Run

Needs Node.js (built and tested with version 24).

```powershell
npm install
```

```powershell
npm run dev
```

Open the address Vite prints, normally http://localhost:5173.

| Command | Purpose |
|---|---|
| `npm test` | Tests for business rules and permissions |
| `npm run build` | Type check and production build |

## Try it

1. **Create** an event, then invite sample contacts.
2. On the invite screen choose **Preview as guest**, reply, and use code `123456`.
3. Open **Demo controls** at the top to switch person (admin, coordinator, member, pending guest) or move the date to event day or after.
4. After the event, **Wrap up**: Keep Active, Archive or Delete.
5. Open **Files** from the ⋮ menu inside an event.
6. **Sign out** from Profile to see sign-in. Use `+91 90000 10000` (organiser) or any new email, with code `123456`.
7. **Reset demo data** starts over.

## Theme

Light only. Colours are defined in `src/index.css`, and event-type pastels in `src/components/theme.tsx`.

## Dates

The app uses your computer's real date. Sample data is placed so its main event is 6 days from today. Demo controls can pretend it is the event day or the day after; choose **Today (real date)** to return. New event starts and task due dates cannot be in the past, and a task shows Overdue once its saved date passes.

Data saved by an earlier version keeps its old 2027 sample dates until you choose **Reset demo data**.

## Simulated

Sign-in and codes, phone contacts, sending invitations and notifications, live chat between devices, file storage (the Files area keeps content up to 500 KB; chat files keep only their name and do not appear in Files), venue search and map pin (Maps opens externally). A copied invitation link only works in the same browser.

## Not built

| Item | Requirement or screen |
|---|---|
| Account export, deletion and notification settings | AUTH-3, S17 |
| Task attachments | TSK-4 (comments work) |
| Chat send states and blocking a person | CHT-1, CHT-3 (report and delete work) |
| Compressed archive download | MEM-4 (photos download one by one) |
| Time zones | BR-2 |
| Two-pane desktop layout | Section 11 |
| All R2 and R3 features | |

## Interpretation to confirm

A completed event still allows posting until an admin archives or deletes it. "Keep Active" records the choice and hides the wrap-up prompt.

## Layout

```text
src/
  app/         routes and shell
  components/  shared UI and helpers
  features/    screens
  data/        demo data
  store/       state, actions, rules and tests
  types/       data types
```
