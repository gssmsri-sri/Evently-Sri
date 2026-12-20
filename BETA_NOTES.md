# Beta notes: items still open

Written 20 December 2026 after the pre-test review. Done items are not listed.

## Needs you (settings, not code)
- Vercel: add `VITE_CONTACT_EMAIL`, `VITE_LEGAL_OPERATOR`, `VITE_LEGAL_JURISDICTION`, then redeploy. The privacy page still shows "[contact email address]" until then. Set `VITE_LEGAL_REVIEWED=true` only after a lawyer approves the text.
- Supabase: set the `ALLOWED_ORIGIN` secret to `https://event-workspace-supabase.vercel.app`, then redeploy `delete-account` and `export-account`. Until then any website may call them.
- Supabase Auth: turn on leaked-password protection (may need a paid plan).
- Confirm the invitation email sender address and `APP_URL` by sending a real invitation.
- Have a lawyer review the privacy notice and terms.
- Work out why 10 live events were gone from the database (only recent ones remain). No deletion is in the audit log.

## Code, to do later
- Members cannot leave an event, be removed, opt out, delete a chat message, accept or decline a task, restore an event, or report or block someone from the screens. The database already supports these.
- No automated tests (`npm test` finds none).
- Every page has the same browser-tab title and there is no description for link previews. Add per-page titles.
- Home-screen install (web manifest and icons).
- Emoji icons in the tab bar and event icons look different on each phone. Consider a drawn icon set.
- Photo placeholder tints in `lib/workspace.tsx` (`MEDIA_TINTS`) are still written in code. Move to the theme if they are used.
- Supabase migration history does not match the files in `supabase/migrations`.
- Veg and non-veg meal option: skipped on request until the details are ready.
- HEIC photos: other browsers than Safari may not read them. Consider a converter.
- Check every signed-in screen on a phone (Overview, People, Chat, task detail, Alerts, Profile) with two or three test accounts.
