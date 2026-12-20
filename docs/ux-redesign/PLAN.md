# UX redesign: implementation plan

Source: `UXDesign.docx` (user feedback) · Mockups: [mockups.html](mockups.html)

## What the feedback says, and what it means

| # | Feedback | Root cause in the code | Fix |
|---|----------|------------------------|-----|
| 1 | Remove emojis, use icon/SVG design | Emojis are hard-coded in `AppLayout.tsx` (nav), `EventLayout.tsx` (tabs), `workspace.tsx` (event type), `FilesPage`, `EventDayPage`, `PhotoViewer`, and `event.emoji` is shown on `HomePage`, `EventsPage` | One `Icon` component, one icon set, emoji map in the mockups |
| 2 | Pages show data but fields are "everywhere" | Forms are flat stacks of inputs and checkboxes with no grouping; review step is a plain table | Group under headings, switch rows, segmented control, sticky action bar, icon-row review |
| 3 | Loading page has no header or footer, just text | `RequireSignedIn`, `workspace.tsx:873` and 4 auth pages return a bare `<p>Loading…</p>` | `PageSkeleton` inside the real shell; branded splash for first session check |
| 4 | Empty pages need decent padding, illustration, less clutter | `.empty` is text only; many pages use a one-line `<p class="muted">` | `EmptyState` (full-page) and `InlineEmpty` components |
| 5 | Landing page for visitors, with facts, login and sign up | `/` is behind `RequireSignedIn`, so visitors are sent straight to `/login` | `LandingPage` at `/` for signed-out visitors |

## Decisions needed from you (pick from the mockups)

1. **Landing hero:** A centred, B split and product-led (my recommendation), or C bold gradient.
2. **Loading:** A skeleton (recommended; use B splash for first session check only).
3. **Empty state:** full-page plus inline, as shown.
4. **Nav active style:** A filled icon (recommended) or B soft pill.
5. **Landing copy:** I have only used facts the app really does (RSVP counts, clash warnings, guest-list privacy, tasks, chat, memories, files, event-day view). No user counts or testimonials, because we have none. Tell me if you want to add any real ones.

## Design principles (so the whole app stays consistent)

- No new colours. Use existing tokens: `--accent` gradient for primary actions only; the five pastel tints for icon badges and illustrations; `--success/--warn/--danger` only for status.
- Icons: 24px grid, 1.8px stroke, round caps, `currentColor`. Filled variant for the active nav item.
- Every tappable thing is at least 44px high (already the rule in `styles.css`).
- Motion: shimmer and logo pulse only, both already covered by the existing `prefers-reduced-motion` rule.
- Accessibility: icons are `aria-hidden` when next to a text label; icon-only buttons get `aria-label`. Skeletons sit in a container with `aria-busy="true"` and a visually hidden "Loading" status.

## Phases

Each phase is shippable on its own and can be a separate commit.

### Phase 1: Icon system (small, no behaviour change)
- Add `src/components/Icon.tsx`: a typed map `name → path` and `<Icon name="home" filled />`.
- Replace emojis in `AppLayout.tsx` (nav array becomes `icon: 'home'`), `EventLayout.tsx` tabs, `FilesPage`, `EventDayPage`, `PhotoViewer`, `MemoriesPage` status marks.
- Event type: replace `emoji` on `EventItem` display with `<EventTypeIcon type=… />` (`cake`, `heart`, `house`, `plane`, `party`, `spark`). Keep the stored `emoji` field in the database untouched so no migration is needed; just stop rendering it.
- Update `.bottom-nav` / `.sidebar` CSS for the chosen active style.
- **Check:** `grep` for emoji characters returns nothing in `src/`; typecheck; look at nav at phone and desktop widths.

### Phase 2: Loading and empty states
- `src/components/Skeleton.tsx` (`SkeletonLine`, `SkeletonCard`, `PageSkeleton`) and `.sk` shimmer CSS.
- `src/components/EmptyState.tsx` (illustration slot, title, text, action) and `InlineEmpty.tsx`.
- Move the shell (header, bottom nav, footer) so it renders **before** data loads: in `RequireSignedIn` show the skeleton inside `AppLayout` rather than returning a bare paragraph; `workspace.tsx:873` renders `PageSkeleton` instead of text.
- A small set of illustrations as inline SVG (calendar, photos, tasks, files, bell) using the tints.
- Replace the one-line empty `<p>`s on Home, Events, Tasks, People, Files, Memories, Chat, Alerts, Event Day.
- Auth pages and the invitation page: branded splash instead of `Loading…`.
- **Check:** throttle the network in the browser, confirm no layout shift and that header and footer are visible while loading.

### Phase 3: Landing page
- New `src/pages/landing/LandingPage.tsx`, split into sections: `Hero`, `EventTypes`, `HowItWorks`, `Features`, `Facts`, `FinalCta`, `LandingFooter`.
- Routing: keep `/` for both audiences. `Home` route renders `LandingPage` when signed out and `HomePage` when signed in, so no links or bookmarks break. The sign-in check moves from a wrapper around everything to the `index` route only.
- Signed-in users who open `/` keep seeing their dashboard. A small "Open my events" link replaces the Sign up button in the landing header if someone signed-in lands on `/landing` (optional).
- Header: Log in and Sign up buttons, always visible. Sign up goes to `/signup`, Log in to `/login` (existing pages, unchanged).
- Footer: reuse the Privacy and Terms links; a signed-out footer replaces the small one for the landing page only.
- SEO and sharing: real `<title>`, meta description, Open Graph tags in `index.html`; semantic headings (one `h1`).
- Performance: no images to download; the hero illustration is built from SVG and CSS. Poppins is already loaded.
- **Check:** Lighthouse mobile, keyboard-only walk-through, signed-out and signed-in behaviour at `/`.

### Phase 4: Form and review polish
- `FormSection` (icon heading plus card), `SwitchRow` (replaces stand-alone checkboxes, still a real `<input type="checkbox" role="switch">` underneath), `Segmented` (replaces two-option radio groups), `StickyActions` bar.
- Apply to `CreateEventPage` (all three steps), then `SettingsPage`, `InvitePage`, `ProfilePage`, task form.
- Review step becomes the icon-row summary with **Edit** links that jump back to the right step.
- Step indicator: three-segment progress bar plus "Step 2 of 3" text.
- **Check:** complete the create-event flow on a 360px-wide screen; confirm the sticky bar never covers the last field.

### Phase 5: Sweep
- Run through every screen at 360px, 768px and 1280px. Fix spacing drift.
- Update `README` screenshots if any.

## Risks and notes

- **Route change on `/`:** low risk, but the `RequireSignedIn` wrapper must move carefully so `WorkspaceProvider` only loads for signed-in routes.
- **Signup entry from invitations** (`/i/:token`) stays as is; the landing page does not interfere.
- **White text on the orange end of the gradient** (option C only) is about 4.3:1; fine for large headings, not for small copy. This is why B is recommended.
- **Event `emoji` field** stays in the data. If you later want custom icons per event, that is a separate change.
- **No analytics or tracking** added to the landing page unless you ask.

## Suggested order and effort

Phase 1 → 2 → 3 → 4, each roughly half a day to a day. Phase 3 is the one visitors see first, so if you want the biggest visible change quickly, do Phase 3 first and Phase 1 right after.
