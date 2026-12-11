# Event Planning App: Developer Requirements and UX Specification

**Version:** 1.0 (proposed)
**Date:** 2026-11-25
**Audience:** developers, designers, testers
**Basis:** `REQUIREMENTS.md` 0.1, plus product and UX decisions made in this version

> Where this document differs from `REQUIREMENTS.md`, this one is the newer proposal. Numeric limits and targets are starting values chosen for design purposes. They have not been tested with users or costed.

## Contents

1. Product summary
2. Users and UX principles
3. Product decisions
4. Releases
5. Roles and permissions
6. States and business rules
7. Information architecture and screens
8. Key user flows
9. Functional requirements
10. Notifications
11. Design system and UX standards
12. Data model
13. API outline
14. Non-functional, privacy and security
15. Analytics
16. Prototype build guide (R0)
17. Definition of done
18. Open questions

---

## 1. Product summary

**An event workspace:** one place to plan, coordinate, communicate and remember an event.

**Problem:** organisers juggle messaging apps, calendars, spreadsheets, email and photo drives. No single place shows who is coming, what is left to do and who is doing it.

**Promise:** open an event and know its status within 10 seconds.

---

## 2. Users and UX principles

### 2.1 Personas (assumed, to be validated)

| Persona | Context | Needs | Frustration |
|---|---|---|---|
| **Meera, organiser** | Planning a birthday or family function | See headcount, delegate, chase replies | Repeating the same questions |
| **Arjun, helper** | Given two or three tasks | Know what is his, report progress quickly | Tasks buried in group chat |
| **Lakshmi, guest** | Gets a link, may not install anything | Reply in seconds, find the venue and time | Forced sign-up |
| **Ravi, older relative** | Limited comfort with apps | Large text, obvious buttons, own language | Small icons, hidden menus |
| **Vendor** (R3) | Caterer, venue, priest | Receive suitable enquiries | Vague requests |

### 2.2 UX principles

1. **Guest first:** replying needs no install and takes three taps or fewer, plus entering the verification code.
2. **Status before detail:** every event opens on a summary.
3. **One primary action per screen.**
4. **Progressive disclosure:** only name and start date are required to create an event.
5. **Forgiving:** destructive actions are confirmed and reversible where possible.
6. **Quiet by default:** notify people only about things that concern them.
7. **Readable by everyone:** no meaning carried by colour or icon alone.

---

## 3. Product decisions

| ID | Decision |
|---|---|
| D1 | The Event Group is created with the event. RSVP controls access |
| D2 | Sign-in is passwordless: a one-time code by phone or email |
| D3 | Guests reply from a web page after verifying phone or email |
| D4 | Admins can appoint co-admins. The last admin must transfer the role before leaving |
| D5 | Coordinators cannot invite unless the admin enables "Coordinators can invite" (default off) |
| D6 | "Maybe" invitees get chat and task access by default. The admin can turn it off |
| D7 | The RSVP deadline defaults to the event start |
| D8 | Cancel and Postpone are in the MVP |
| D9 | Every event has at least one **Function** (date and venue). The data model supports many from the MVP; the multi-function UI arrives in R2 |
| D10 | A task has exactly one owner, with optional helpers in R2 |
| D11 | Deleted events are recoverable for 30 days |
| D12 | Payments are out of scope until R3. R2 only records expenses |
| D13 | The bottom bar has Create in place of the earlier "My Memories" tab, because creating is a primary action and memories are mostly used after events |

---

## 4. Releases

| Release | Goal | Contents |
|---|---|---|
| **R0 Prototype** | Validate the journey | Clickable responsive web app, mock data |
| **R1 MVP** | Run a real event | Accounts, events, invitations, RSVP, group, tasks, chat, photos, files, notifications, lifecycle, privacy basics |
| **R2 Better planning** | Save the organiser time | Templates, Functions, guest counts, RSVP questions, Event Day, schedule, headcount report, budget, polls, video, calendar sync, drive export, QR, AI assistant |
| **R3 Marketplace** | Find and book services | Vendors, discovery, availability, enquiries, booking, reviews, payments |

---

## 5. Roles and permissions

| Action | Admin | Coordinator | Member | Guest |
|---|:-:|:-:|:-:|:-:|
| View event basics | Yes | Yes | Yes | Yes |
| View guest list | Yes | Yes | Names of attendees | No |
| RSVP for self | Yes | Yes | Yes | Yes |
| Edit, postpone, cancel event | Yes | No | No | No |
| Invite people | Yes | If enabled | No | No |
| Remove people, change roles | Yes | No | No | No |
| Create, assign, edit any task | Yes | Yes | No | No |
| Update status of own task | Yes | Yes | Yes | No |
| Comment on tasks | Yes | Yes | Yes | No |
| Post in chat | Yes | Yes | Yes | No |
| Post announcements | Yes | Yes | No | No |
| Upload photos and files | Yes | Yes | Yes | No |
| Delete own content | Yes | Yes | Yes | No |
| Delete others' content | Yes | No | No | No |
| View and edit budget (R2) | Yes | If enabled | No | No |
| Complete, archive, delete event | Yes | No | No | No |

The server must enforce every permission. Hiding a button is not enough.

---

## 6. States and business rules

### 6.1 Event states

| From | Trigger | To |
|---|---|---|
| Draft | First invitation sent | Active |
| Active | Start time reached | Event Day |
| Event Day | End time passed | Completed |
| Draft, Active | Admin cancels | Cancelled |
| Active | Admin postpones without a new date | Postponed |
| Postponed | New date set | Active |
| Completed | Admin archives | Archived |
| Completed, Archived | Admin selects Keep Active | Completed, with posting enabled |
| Any | Admin deletes | Deleted (30 days), then purged |
| Deleted | Admin restores within 30 days | Previous state |

### 6.2 RSVP states

`Pending → Accepted | Maybe | Declined`, and `Pending → No Response` when the deadline passes.

| Status | Chat and tasks | Counted in headcount |
|---|---|---|
| Accepted | Yes | Yes |
| Maybe | Yes, unless disabled | Shown separately |
| Pending, No Response | No | No |
| Declined | No | No |
| Waitlisted (R2) | No | No |

### 6.3 Business rules

| ID | Rule |
|---|---|
| BR-1 | End must be after start |
| BR-2 | Times are stored in UTC with the event's time zone, and shown in event time with local time when different |
| BR-3 | Changing date or venue notifies all invitees. A date change marks Accepted and Maybe replies "Please reconfirm" |
| BR-4 | Invitations matching the same verified phone or email are merged |
| BR-5 | Invitation links can be revoked and expire when the event ends |
| BR-6 | Admins can require approval for people joining by a shared link |
| BR-7 | Removing or leaving a member unassigns their open tasks and notifies admins |
| BR-8 | A departed member's messages remain, labelled "Former member". They can delete their own photos |
| BR-9 | A task past its due date and not Completed shows as Overdue (derived, not a status) |
| BR-10 | Setting a task to Blocked requires a short reason |
| BR-11 | Archived and Cancelled events are read-only |
| BR-12 | Deletion warns all members and offers a download before purge |
| BR-13 | A new or changed event start must be in the future, and a new or changed task due date cannot be before today |

---

## 7. Information architecture and screens

### 7.1 Navigation

- **Bottom bar (app):** Home, Events, **Create (+)**, Alerts, Profile
- **My Memories** is reached from Home and Profile
- **Event tabs:** Overview, People, Tasks, Chat, Memories
- **Event menu:** Files, Schedule (R2), Budget (R2), Settings

Five tabs is the limit on small screens, so Files and Settings sit in the menu.

### 7.2 Screens

| ID | Screen | Route | Primary action | Must show |
|---|---|---|---|---|
| S01 | Welcome and sign in | `/login` | Send code | Phone or email, privacy link |
| S02 | Home | `/` | Create event | Next event card, my open tasks, pending invitations |
| S03 | Events | `/events` | Open event | Filters: Upcoming, Drafts, Past |
| S04 | Create event | `/events/new` | Create | 3 steps: What, When and where, Review |
| S05 | Invite | `/events/:id/invite` | Send invitations | Contacts, email, link, selected count |
| S06 | Invitation page | `/i/:token` | Accept | Basics, map link, Accept, Maybe, Decline |
| S07 | Overview | `/events/:id` | Context action | Countdown, RSVP counts, task progress, unread, photos, location |
| S08 | People | `/events/:id/people` | Invite | Grouped by RSVP, role badges, remind |
| S09 | Tasks | `/events/:id/tasks` | Add task | Filters: Mine, All, Overdue, Blocked |
| S10 | Task detail | `/events/:id/tasks/:taskId` | Update status | Owner, due, priority, attachments, thread |
| S11 | Chat | `/events/:id/chat` | Send | Messages, pinned announcement, mentions |
| S12 | Memories | `/events/:id/memories` | Add photos | Grid, uploader, multi-select download |
| S13 | Files | `/events/:id/files` | Upload | Name, size, uploader, date |
| S14 | Settings | `/events/:id/settings` | Save | Permissions, link control, cancel, delete |
| S15 | Wrap-up | `/events/:id/complete` | Archive | Summary, Keep Active, Archive, Delete |
| S16 | Alerts | `/notifications` | Open item | Grouped by day, unread state |
| S17 | Profile | `/profile` | Save | Details, notifications, language, export, delete account |
| S18 | Event Day (R2) | `/events/:id/live` | Share moment | Headcount, urgent tasks, schedule, venue, contacts |

**Every screen must define:** loading, empty, error, offline and no-permission states.

### 7.3 Overview wireframe (mobile)

```text
┌──────────────────────────────┐
│ ←  Lakshmi's 18th Birthday  ⋮│
│ In 6 days · 12:30 PM         │
│ Zaatar, Bellandur   [Map]    │
├──────────────────────────────┤
│ Needs attention              │
│ ! Cake pickup is overdue     │
│ ! 3 people have not replied  │
├──────────────────────────────┤
│ 26 Yes · 4 Maybe · 2 Pending │
│ Tasks 18/25 ███████░░░       │
│ 12 unread · 147 photos       │
├──────────────────────────────┤
│ [+ Task] [Invite] [+ Photo]  │
├──────────────────────────────┤
│ Overview People Tasks Chat ▣ │
└──────────────────────────────┘
```

### 7.4 Empty states

| Screen | Message | Button |
|---|---|---|
| Home | "No events yet. Plan your first one." | Create event |
| Tasks | "Nothing to do yet." | Add task |
| Chat | "Say hello to your event group." | Focus message box |
| Memories | "Photos from your event will appear here." | Add photos |

---

## 8. Key user flows

**F-A Organiser creates and invites:** Home → Create → name and type → date and venue → review → Create → Invite → choose contacts or share link → Send → Overview. Target: under 2 minutes.

**F-B Guest replies:** open link → see basics → choose Accept, Maybe or Decline → verify by code → confirmation with "Add to calendar" and "Open event".
Errors: expired link, revoked link, cancelled event, event full, wrong code.

**F-C Delegate a task:** Tasks → Add → title → owner → due date → Save. Owner is notified → opens task → In Progress → comments → Completed.

**F-D Event day:** reminder → Overview or Event Day → check urgent tasks → chat → share photos.

**F-E Wrap up:** event ends → admin prompt → summary → Keep Active, Archive or Delete → if Delete, list contents, offer download, confirm by typing the event name.

---

## 9. Functional requirements

Priority: **M** must, **S** should, **C** could. Acceptance criteria (AC) are testable.

### 9.1 Account (AUTH)

| ID | Requirement | Rel | Pri | Acceptance criteria |
|---|---|---|:-:|---|
| AUTH-1 | One-time code sign-in | R1 | M | Code expires in 10 minutes; 5 wrong tries locks it |
| AUTH-2 | Profile: name, photo, phone, email | R1 | M | Name is required |
| AUTH-3 | Export data and delete account | R1 | M | Deletion explains the effect on owned events and forces admin transfer or event deletion |
| AUTH-4 | Language and text size settings | R2 | S | Choice persists across devices |

### 9.2 Events (EVT)

| ID | Requirement | Rel | Pri | Acceptance criteria |
|---|---|---|:-:|---|
| EVT-1 | Create with name, type, start; optional end, description, cover | R1 | M | End defaults to start plus 3 hours; draft is saved if the user leaves |
| EVT-2 | Venue search and map pin | R1 | M | Stores name, address, latitude, longitude; manual entry works if search fails |
| EVT-3 | Open venue in external maps | R1 | M | One tap from Overview and invitation |
| EVT-4 | Optional instructions, dress code, budget, privacy | R1 | S | Hidden under "More details". Private is the default |
| EVT-5 | Edit, postpone, cancel | R1 | M | Applies BR-3; cancel needs confirmation and an optional message |
| EVT-6 | Duplicate event | R2 | S | Copies details and tasks, not people, chat or photos |
| EVT-7 | Templates per event type | R2 | S | Preview and untick tasks before adding |
| EVT-8 | Multiple Functions per event | R2 | S | Each has date, venue, invitees and RSVP |

**Event types:** Birthday, Wedding, Anniversary, Housewarming, Religious, Graduation, Corporate, Family, Trip, School/College, Sports, Party, Conference, Other.

### 9.3 Invitations and RSVP (INV, RSVP)

| ID | Requirement | Rel | Pri | Acceptance criteria |
|---|---|---|:-:|---|
| INV-1 | Invite from contacts | R1 | M | Permission asked in context; only selected contacts are uploaded |
| INV-2 | Invite by email | R1 | M | Several addresses can be pasted; invalid ones are flagged |
| INV-3 | Share link (messaging apps) | R1 | M | Preview shows event name and date |
| INV-4 | Reply without install | R1 | M | Works in current mobile browsers |
| INV-5 | Revoke link and approve joiners | R1 | M | A revoked link shows a clear message and no event details |
| INV-6 | QR code and SMS | R2 | S | QR opens the same page as the link |
| INV-7 | Invitation card designer | R2 | C | Card exports as an image |
| INV-8 | Guest list CSV import and export | R2 | C | Import previews duplicates and errors |
| RSVP-1 | Accept, Maybe, Decline; change until deadline | R1 | M | Admin can set the deadline (see D7); counts update within 5 seconds |
| RSVP-2 | Remind non-responders | R1 | S | Limited to one manual reminder per person per day |
| RSVP-3 | Opt out of invitations | R1 | M | No further messages for that event |
| RSVP-4 | Guest count and RSVP questions | R2 | S | Question types: number, single choice, text |
| RSVP-5 | Capacity and waitlist | R2 | C | Waitlist promotes in order when a place opens |

### 9.4 Group and roles (GRP)

| ID | Requirement | Rel | Pri | Acceptance criteria |
|---|---|---|:-:|---|
| GRP-1 | Auto-create Event Group | R1 | M | Creator is Admin |
| GRP-2 | RSVP-driven access | R1 | M | Access changes immediately per 6.2 |
| GRP-3 | Manage roles and co-admins | R1 | M | The last admin cannot leave without transfer |
| GRP-4 | Leave or remove | R1 | M | Applies BR-7 and BR-8 |

### 9.5 Tasks (TSK)

| ID | Requirement | Rel | Pri | Acceptance criteria |
|---|---|---|:-:|---|
| TSK-1 | Create, edit, delete; title only needed; add owner, due date, priority (Low, Medium, High) later | R1 | M | Quick add stays open for the next task; delete can be undone from the toast |
| TSK-2 | Statuses: Not Started, In Progress, Blocked, Completed | R1 | M | Changed in two taps; applies BR-10 |
| TSK-3 | Owner accepts or declines | R1 | S | Decline unassigns and notifies the assigner |
| TSK-4 | Comment thread with attachments | R1 | M | Mentions notify the person |
| TSK-5 | Filter and sort | R1 | M | Default order: overdue, due date, priority |
| TSK-6 | My Tasks across events | R1 | S | Shown on Home |
| TSK-7 | Scheduled reminders | R2 | S | Day before and when overdue; can be muted |
| TSK-8 | Subtasks and helpers | R2 | C | Parent shows progress |

### 9.6 Chat (CHT)

| ID | Requirement | Rel | Pri | Acceptance criteria |
|---|---|---|:-:|---|
| CHT-1 | Real-time text, photos, files | R1 | M | Shows Sending, Sent, Failed with retry |
| CHT-2 | Mentions and unread counts | R1 | M | Opens at the first unread message |
| CHT-3 | Report, block, delete | R1 | M | Admin removal leaves a "Removed" marker |
| CHT-4 | Mute event | R1 | M | Mentions can still notify if chosen |
| CHT-5 | Replies, announcements, pins | R2 | S | Pinned announcement shows on Overview |
| CHT-6 | Polls | R2 | S | Single or multiple choice, optional close time |
| CHT-7 | Share location | R2 | C | Static pin only |
| CHT-8 | Create task from message | R2 | C | Task links back to the message |

### 9.7 Memories and files (MEM)

| ID | Requirement | Rel | Pri | Acceptance criteria |
|---|---|---|:-:|---|
| MEM-1 | Upload multiple photos | R1 | M | Up to 30 at once, 20 MB each, with progress and retry |
| MEM-2 | Remove location metadata on upload | R1 | M | Downloaded copies carry no GPS data |
| MEM-3 | Gallery and full-screen view | R1 | M | Thumbnails load progressively |
| MEM-4 | Select and download | R1 | M | Large selections arrive as a compressed archive |
| MEM-5 | Request photo removal | R1 | M | Admin is notified and can remove |
| MEM-6 | Files area and storage meter | R1 | S | Warn at 80%; proposed free quota 2 GB per event |
| MEM-7 | Video upload | R2 | S | Limit set after cost review |
| MEM-8 | Save to Google Drive or OneDrive; app drive space | R2 | S | Needs explicit authorisation; originals unchanged |
| MEM-9 | Guest upload by QR | R2 | S | Admin moderation can be enabled |
| MEM-10 | Albums and slideshow | R2 | C | Slideshow plays in the browser |

### 9.8 Lifecycle (END)

| ID | Requirement | Rel | Pri | Acceptance criteria |
|---|---|---|:-:|---|
| END-1 | Wrap-up choice | R1 | M | If ignored, the event stays Completed; nothing is auto-deleted |
| END-2 | Archive | R1 | M | View and download only |
| END-3 | Delete, restore, purge | R1 | M | Purge after 30 days removes group, chat, media and files |
| END-4 | Thank-you message | R2 | C | Sent to attendees only |

### 9.9 Planning tools (PLN)

| ID | Requirement | Rel | Pri | Acceptance criteria |
|---|---|---|:-:|---|
| PLN-1 | Calendar file download | R1 | S | Opens in common calendar apps |
| PLN-2 | Calendar sync with updates | R2 | S | Date changes update the entry |
| PLN-3 | Event Day mode | R2 | S | Becomes default view on the day |
| PLN-4 | Schedule (run sheet) | R2 | S | Items have time, title, owner |
| PLN-5 | Headcount and meal summary | R2 | S | Shareable and exportable |
| PLN-6 | Budget and expenses | R2 | S | Planned against actual by category; receipt photo |
| PLN-7 | Key contacts card | R2 | S | One-tap call |
| PLN-8 | QR check-in | R2 | C | Duplicate scans are flagged |
| PLN-9 | AI assistant for checklists, schedules, reminders | R2 | C | Output is a draft; nothing is sent or created without approval |
| PLN-10 | Event readiness score and suggestions | R2 | C | Explains which items lower the score |
| PLN-11 | Activity feed | R2 | C | Shows who changed what |
| PLN-12 | Search | R2 | S | Across events, tasks, messages the user can access |
| PLN-13 | Seating plan, transport, accommodation, "on my way" | R3 | C | Location sharing is opt-in and time-limited |
| PLN-14 | Gift list, contributions, cost splitting | R3 | C | Requires payment and compliance review |

### 9.10 Marketplace (MKT, all R3)

| ID | Requirement | Pri | Acceptance criteria |
|---|---|:-:|---|
| MKT-1 | Vendor registration and verification | M | Not listed until approved |
| MKT-2 | Categories: venues, hotels, caterers, decorators, photographers, videographers, priests, DJs, makeup, planners, florists, cakes, transport, accommodation | M | A vendor can hold several |
| MKT-3 | Profile: photos, services, price range, capacity, service area | M | Required fields enforced |
| MKT-4 | Recommendations by location, preference, type, date, guests, budget, cuisine, rating, distance, availability | M | Sponsored results are labelled |
| MKT-5 | Availability calendar | M | Unavailable vendors excluded for the date |
| MKT-6 | Enquiry, quote, booking, cancellation | M | Both sides see status and terms |
| MKT-7 | Reviews | S | Only after a completed booking |
| MKT-8 | Payments, commission, taxes, refunds, disputes | S | Uses a licensed payment provider |
| MKT-9 | Vendor and platform admin dashboards | M | Access separated by role |
| MKT-10 | Leads or subscriptions | C | Terms shown before charging |

---

## 10. Notifications

| Event | Recipient | Channel | Can mute | Rel |
|---|---|---|:-:|:-:|
| Invitation | Invitee | Email or SMS, push | Opt out | R1 |
| Date or venue change, cancellation | All invitees | Push, email | No (unless opted out) | R1 |
| RSVP received | Admins | In-app, daily digest | Yes | R1 |
| RSVP reminder | Non-responders | Push or email | Yes | R1 |
| Task assigned or declined | Owner or assigner | Push | Yes | R1 |
| Task due or overdue | Owner | Push | Yes | R2 |
| Mention | Mentioned person | Push | Yes | R1 |
| Chat message | Group | Grouped push | Yes | R1 |
| Event tomorrow | Accepted, Maybe | Push or email | Yes | R1 |
| Starts in 1 hour | Accepted | Push | Yes | R2 |
| Deletion scheduled | Members | Push, email | No | R1 |

Each notification deep-links to the related item. No non-urgent push between 10 PM and 8 AM local time.

---

## 11. Design system and UX standards

| Area | Standard |
|---|---|
| Layout | Mobile first from 360 px; single column; two panes from 900 px |
| Spacing | 4 px grid |
| Type | 16 px minimum body text; supports 200% scaling |
| Touch targets | At least 44 × 44 px |
| Colour | Light theme only: coral-to-pink accent (`#D9480F` to `#D6336C`), pastel cards (peach, mint, lavender, sky, rose), pill buttons, floating bottom bar; status always has a text label |
| Status colours | Green done or yes, amber in progress or maybe, red blocked or overdue, grey pending |
| Accessibility | Aim for WCAG 2.2 AA; keyboard and screen reader support; reduced motion |
| Forms | Visible labels; inline errors; keep input after errors |
| Feedback | Respond within 100 ms; skeletons for loading; undo toast for reversible actions |
| Language | Plain words; externalised strings; locale dates and numbers |

**Components:** AppShell, BottomNav, EventTabs, EventCard, StatTile, RsvpButtons, PersonRow, RoleBadge, StatusChip, TaskRow, MessageBubble, Composer, PhotoGrid, BottomSheet, ConfirmDialog, Toast, EmptyState, ErrorState.

**Error copy pattern:** what happened, then what to do. Example: "Photo not uploaded. Check your connection and tap Retry."

---

## 12. Data model

All entities have `id`, `createdAt`, `updatedAt`.

| Entity | Key fields |
|---|---|
| User | name, phone?, email?, photoUrl?, locale |
| Event | title, type, description?, coverUrl?, status, timeZone, visibility, createdBy, settings, deletedAt? |
| Function | eventId, title, startsAt, endsAt, venue {name, address, lat, lng} |
| EventMember | eventId, userId, role, chatEnabled, joinedAt, leftAt? |
| Invitation | eventId, contact, tokenHash, channel, expiresAt, revokedAt? |
| RSVP | invitationId, functionId, status, guestCount, answers, respondedAt? |
| Task | eventId, title, ownerId?, dueAt?, priority, status, blockedReason?, acceptedAt? |
| TaskComment | taskId, authorId, body |
| Message | eventId, authorId, body?, mentions, replyToId?, removedAt? |
| Media | eventId, uploaderId, storageKey, type, size, removedAt? |
| File | eventId, uploaderId, name, storageKey, size |
| Attachment | ownerType, ownerId, fileId or mediaId |
| Notification | userId, type, payload, readAt? |
| Report | reporterId, targetType, targetId, reason, status |
| AuditLog | eventId, actorId, action, target |

**Later:** ScheduleItem, Expense, Poll, Vote, CheckIn (R2); Vendor, Venue, Service, Availability, Booking, Review, Payment (R3).

**Relationships:** an Event has many Functions, Members, Invitations, Tasks, Messages, Media and Files. An Invitation has one RSVP per Function. A Task has many Comments.

---

## 13. API outline

REST with JSON under `/v1`, plus a real-time channel per event.

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/code`, `POST /auth/verify`, `POST /auth/logout` |
| Me | `GET/PATCH /me`, `POST /me/export`, `DELETE /me` |
| Events | `GET/POST /events`, `GET/PATCH/DELETE /events/:id`, `POST /events/:id/{postpone,cancel,archive,restore}` |
| Invitations | `POST /events/:id/invitations`, `DELETE /invitations/:id`, `GET /invite/:token`, `POST /invite/:token/rsvp` |
| Members | `GET /events/:id/members`, `PATCH/DELETE /events/:id/members/:memberId` |
| Tasks | `GET/POST /events/:id/tasks`, `GET/PATCH/DELETE /tasks/:id`, `GET/POST /tasks/:id/comments` |
| Chat | `GET/POST /events/:id/messages`, `DELETE /messages/:id` |
| Media and files | `POST /events/:id/uploads`, `GET /events/:id/media`, `GET /events/:id/files`, `DELETE /media/:id`, `DELETE /files/:id` |
| Other | `GET /notifications`, `POST /reports` |

- Lists use cursor pagination.
- Errors return `{ code, message, field? }`.
- Uploads use short-lived signed URLs.
- Create requests accept an idempotency key so retries do not duplicate.

**Suggested production stack (confirm before R1):** React Native or Flutter for apps, the web app for guests, a managed Postgres backend with authentication, real-time and object storage, and a push notification service.

---

## 14. Non-functional, privacy and security

| ID | Requirement (proposed target) |
|---|---|
| NFR-1 | Invitation page usable within 3 seconds on a 4G connection |
| NFR-2 | Chat delivery under 2 seconds in normal conditions |
| NFR-3 | Support 500 invitees, 2,000 photos and 10,000 messages per event |
| NFR-4 | 99.5% monthly availability for R1 |
| NFR-5 | Daily backups with a tested restore |
| NFR-6 | Offline: cached event details; messages and uploads queued |
| NFR-7 | Latest two versions of Chrome and Safari; minimum app OS versions to be set |
| SEC-1 | Encryption in transit and at rest |
| SEC-2 | Server-side authorisation on every request, including media links |
| SEC-3 | Unguessable invitation tokens, stored hashed |
| SEC-4 | Rate limits on codes, invitations and uploads |
| SEC-5 | Validate upload type and size; scan files |
| PRV-1 | Consent for contacts, notifications and drive access |
| PRV-2 | Collect the minimum data; delete unused invitee details after a set period |
| PRV-3 | Age rules and guardian handling for children, set with legal advice |
| PRV-4 | Review obligations under India's DPDP Act, and GDPR if serving the EU |
| PRV-5 | Publish privacy policy and terms before R1 |

---

## 15. Analytics

| Measure | Definition | Starting target |
|---|---|---|
| Activation | New organisers who send an invitation within 24 hours | 60% |
| RSVP response | Invitees replying before the deadline | 70% |
| Delegation | Events with at least one task given to someone else | 50% |
| Completion | Tasks completed by event start | 70% |
| Memories | Events with at least 10 photos | 40% |
| Repeat | Organisers creating a second event within 6 months | 25% |

Track funnel events (`event_created`, `invite_sent`, `invite_opened`, `rsvp_submitted`, `task_assigned`, `task_completed`, `photo_uploaded`) without message content or contact details.

---

## 16. Prototype build guide (R0)

**Stack:** React, TypeScript, Vite, React Router, Tailwind CSS, state in context or a small store, saved to LocalStorage.

```text
src/
  app/         routes, layout, providers
  components/  shared UI
  features/    events, invites, tasks, chat, memories, lifecycle
  data/        seed data
  store/       state and persistence
  types/       entity types from section 12
```

**Build order**
1. Types, seed data, store, app shell
2. Home, Events, Create event
3. Invite, invitation page, People
4. Overview
5. Tasks and task detail
6. Chat and Memories
7. Wrap-up, empty and error states

**Seed data:** "Lakshmi's 18th Birthday", Zaatar, Bellandur, May 31, 2027, 12:30 to 3:30 PM; 32 invited (26 accepted, 4 maybe, 2 pending); 25 tasks (18 completed, 5 in progress, 2 not started), including one overdue; sample messages and placeholder photos.

The app uses the real date. The prototype moves all seed dates together so the event is 6 days from today.

**Simulate:** sign-in, contacts, sending, maps (external link), live chat, uploads and notifications. Add a role switcher and an "event date" control to demonstrate permissions and states.

**R0 screens:** S02 to S12, S14 and S15.

**R0 done when:** the journey Create → Invite → RSVP → Overview → Task → Chat → Memories → Complete works at 360 px, survives a refresh, and has a "Reset demo data" control.

---

## 17. Definition of done

- Acceptance criteria pass
- Permissions tested for every role
- Loading, empty, error and offline states handled (R1 onward)
- Checked at 360 px, tablet and desktop widths
- Keyboard and screen reader check passed
- Automated tests for business rules and main flows
- No secrets or personal data in code or logs

---

## 18. Open questions

| # | Question | Blocks | Default if unanswered |
|---|---|---|---|
| Q1 | First target user and event type? | R2 order | Family functions |
| Q2 | Launch country and languages? | R1 | India, English |
| Q3 | Native apps at R1, or web first? | R1 | Web first |
| Q4 | Free storage quota and archive retention? | R1 | 2 GB; review after cost estimate |
| Q5 | Which SMS and email providers, and budget? | R1 | Email first |
| Q6 | Which cloud drives? | R2 | Google Drive first |
| Q7 | Marketplace revenue model? | R3 | Decide after R2 |

**To validate before R1:** test the R0 prototype with 5 to 8 organisers and guests, including at least two older users.
