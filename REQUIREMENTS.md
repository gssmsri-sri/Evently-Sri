# Event Planning Mobile App: Requirements

**Version:** 0.1 (draft for review)
**Date:** 2026-11-25
**Positioning:** One place to plan, coordinate, communicate and remember an event. The app answers "What is happening with this event?" at any moment.

## Contents

1. [Sources and comparison](#1-sources-and-comparison)
2. [Core concepts](#2-core-concepts)
3. [Phase I requirements (MVP)](#3-phase-i-requirements-mvp)
4. [Phase I.5 requirements](#4-phase-i5-requirements)
5. [Phase II requirements (marketplace)](#5-phase-ii-requirements-marketplace)
6. [Prototype scope](#6-prototype-scope)
7. [Gaps](#7-gaps)
8. [New feature ideas](#8-new-feature-ideas)
9. [Decisions needed](#9-decisions-needed)

---

## 1. Sources and comparison

| Code | File | Nature |
|---|---|---|
| **B** | `Event planning mobile App..txt` | Original brief: 10 Phase I and 3 Phase II requirements |
| **R** | `Create a event planning mobile App.docx` | The brief, a ChatGPT share link (not opened) and a detailed refinement |
| **P** | `Event_Planning_App_Product_Review.pdf` | Condensed 21-section version of R |
| **T** | `Tech Details.docx` | Note describing a React prototype. The ZIP it mentions is not in this folder |

### 1.1 Coverage

Yes = defined, Partial = mentioned with little detail, No = absent. T only lists prototype screens and features.

| Topic | B | R | P | T |
|---|---|---|---|---|
| Authentication and profile | No | Partial | Partial | No (not connected) |
| Event creation | Partial | Yes | Yes | Partial |
| Invitations | Partial (contacts, email) | Yes | Yes | Partial |
| RSVP | Partial | Yes | Yes | Partial |
| Event Group | Yes | Yes | Yes | Partial |
| Roles and permissions | Partial (admin) | Yes | Partial (names only) | No |
| Tasks and assignment | Yes | Yes | Yes | Partial |
| Task discussion | Partial | Yes | Yes | No |
| Event chat | Yes | Yes | Yes | Partial |
| Photos / Memories | Yes | Yes | Yes | Partial |
| Save to personal or app drive | Yes | Yes | Yes | No (storage indicator only) |
| End-of-event options | Yes | Yes | Yes | Partial |
| Notifications | No | Yes | Yes | No (not connected) |
| Calendar | No | Yes | Yes | No |
| Maps | Partial | Yes | Yes | No (not connected) |
| Event templates | No | Yes | Yes | No |
| Event Day mode | No | Yes | Yes | No |
| Data model | No | Yes | Partial | No |
| Marketplace (Phase II) | Yes | Yes | Yes | No |

### 1.2 Conflicts and how this document resolves them

Resolutions are **proposals** until you confirm them (see section 9).

| # | Conflict | Proposed resolution |
|---|---|---|
| C1 | B3 creates the group from confirmed people. B7 says the group chat is created at event creation. R and P use creation time. | Create the group with the event. Chat access follows RSVP status. |
| C2 | B10 offers keep or delete. R and P add Archive. R's MVP list shows only Active, Completed, Archived/Deleted. | Offer Keep Active, Archive and Delete. Delete has a 30-day recovery period. |
| C3 | R's delete message says data is deleted after 30 days, while another passage says "permanently removed". | Soft delete for 30 days, then permanent. |
| C4 | R and P list a "No Response" RSVP state. R's MVP list omits it. | Pending = invited, deadline not passed. No Response = deadline passed without a reply. |
| C5 | R and P list phone, WhatsApp and QR invitations. R's MVP has only contacts, email and link. | MVP: contacts, email, link (which covers WhatsApp sharing). QR and SMS in I.5. |
| C6 | Chat: R and P list replies, mentions, polls, announcements. R's MVP has text, photos, files. | MVP: text, photos, files, mentions. Replies, polls, announcements, video and location in I.5. |
| C7 | Videos appear in Memories, but "video uploads" is in I.5. | Photos in MVP, video in I.5. |
| C8 | R says calendar integration belongs in Phase I, then lists it in I.5. | MVP: downloadable `.ics` file. Direct calendar sync in I.5. |
| C9 | B9 requires saving photos to a drive. R's MVP omits it and puts Personal Memories in I.5. | MVP: select and download photos. Cloud drive connection and app drive space in I.5. |
| C10 | Task reminders appear under notifications, but are listed in I.5. | MVP: assignment and mention alerts. Scheduled reminders in I.5. |
| C11 | B asks for "HTML and React JS". R, P and T use React, TypeScript and Vite. | React + TypeScript + Vite. |
| C12 | R's data relationship includes Files. The core object lists omit it. | Add `File` as a core object. |

---

## 2. Core concepts

The **Event** is the central object. People, RSVPs, tasks, chat, media, files and notifications belong to an event.

### 2.1 Event lifecycle

`Draft → Active → Event Day → Completed → Archived → Deleted`

| State | Meaning |
|---|---|
| Draft | Created, invitations not sent |
| Active | Invitations sent, planning in progress |
| Event Day | Between start date and end date (automatic) |
| Completed | End time passed. Admin chooses what happens next |
| Archived | Read-only. Members can view and download, not post |
| Deleted | Hidden, recoverable for 30 days, then permanently removed |

**Keep Active** leaves a completed event usable. See gap G1 for the missing Cancelled and Postponed cases.

### 2.2 Roles

| Permission | Admin | Coordinator | Member | Guest |
|---|:-:|:-:|:-:|:-:|
| View event details | Yes | Yes | Yes | Limited |
| RSVP | Yes | Yes | Yes | Yes |
| Edit event | Yes | No | No | No |
| Invite and remove people | Yes | No | No | No |
| Create and assign tasks | Yes | Yes | No | No |
| Update any task | Yes | Yes | No | No |
| Update own assigned task | Yes | Yes | Yes | No |
| Event chat | Yes | Yes | Yes | No |
| Upload photos and files | Yes | Yes | Yes | No |
| Manage photos and group | Yes | No | No | No |
| Archive or delete event | Yes | No | No | No |

Cells not stated in R are proposed defaults. A **Guest** is someone viewing through an invitation link who has not joined the group.

### 2.3 RSVP and group access (proposed)

| RSVP | In Event Group | Chat and tasks |
|---|---|---|
| Accepted | Confirmed | Full member access |
| Maybe | Listed as Maybe | Admin decides (default: allowed) |
| Pending / No Response | Listed | No access |
| Declined | Listed as Declined | No access |

### 2.4 Data objects

- **Phase I:** User, Event, EventMember, Invitation, RSVP, Task, TaskComment, Message, Media, File, Notification
- **Phase II:** Vendor, Venue, Service, Availability, Booking, Review, Payment

---

## 3. Phase I requirements (MVP)

Priority: **Must** = needed for MVP, **Should** = include if time allows.

### 3.1 Account

| ID | Requirement | Priority | Source |
|---|---|---|---|
| AUTH-1 | Sign in with phone number or email | Must | R, P |
| AUTH-2 | Maintain a profile (name, photo, contact details) | Must | R |

### 3.2 Event creation

| ID | Requirement | Priority | Source |
|---|---|---|---|
| EVT-1 | Create an event with name, type, description, cover image, start and end date and time | Must | B2, R, P |
| EVT-2 | Store location name, address, latitude and longitude, and show it on a map | Must | B2, R, P |
| EVT-3 | "Open in Maps" hands navigation to an external map app | Must | R, P |
| EVT-4 | Optional instructions, dress code, budget and private/public setting | Should | R (P: instructions only) |
| EVT-5 | Event types: Birthday, Wedding, Anniversary, Housewarming, Religious, Graduation, Corporate, Family, Trip, School/College, Sports, Party, Conference, Other | Should | R |

**Acceptance:** an event cannot be saved without a name and start time, or with an end earlier than its start. The creator becomes Admin.

### 3.3 Invitations

| ID | Requirement | Priority | Source |
|---|---|---|---|
| INV-1 | Invite from phone contacts, with search and multi-select | Must | B1, R, P |
| INV-2 | Invite by email | Must | B1, R, P |
| INV-3 | Share an invitation link through other apps, including WhatsApp | Must | R, P |
| INV-4 | A recipient can open the link and respond without installing the app | Must | R |

**Acceptance:** the invitation page shows event name, date, time, location and Accept, Maybe and Decline buttons.

### 3.4 RSVP

| ID | Requirement | Priority | Source |
|---|---|---|---|
| RSVP-1 | States: Pending, Accepted, Maybe, Declined, No Response | Must | B3, R, P |
| RSVP-2 | Admin sees counts and the people in each state | Must | R, P |
| RSVP-3 | Invitees can change their response until the event starts | Should | Proposed |

### 3.5 Event Group

| ID | Requirement | Priority | Source |
|---|---|---|---|
| GRP-1 | Create the "Event Group" automatically with the event | Must | B3, B7, R, P |
| GRP-2 | Update membership and access from RSVP status (section 2.3) | Must | R, P |
| GRP-3 | Assign Admin, Coordinator, Member and Guest roles | Must | R, P |
| GRP-4 | Admin can control chat participation and remove people | Must | R |

### 3.6 Tasks and checklist

| ID | Requirement | Priority | Source |
|---|---|---|---|
| TSK-1 | Create, edit and delete checklist tasks | Must | B4, R, P |
| TSK-2 | Assign a task to a group member | Must | B5, R, P |
| TSK-3 | Due date, and priority (Low, Medium, High) | Must | R, P |
| TSK-4 | Status: Not Started, In Progress, Blocked, Completed | Must | B6, R, P |
| TSK-5 | A discussion thread on each task | Must | B6, R, P |
| TSK-6 | Attachments on tasks | Should | R, P |

**Acceptance:** the assignee is notified, and status changes show on the event dashboard.

### 3.7 Event chat

| ID | Requirement | Priority | Source |
|---|---|---|---|
| CHT-1 | One group chat per event, usable before, during and after the event | Must | B7, R, P |
| CHT-2 | Send text, photos and files | Must | R, P |
| CHT-3 | Mention members with `@name` | Should | R, P |
| CHT-4 | Show unread counts | Must | R, P |

### 3.8 Memories and files

| ID | Requirement | Priority | Source |
|---|---|---|---|
| MEM-1 | Members upload photos to the event's storage | Must | B8, R, P |
| MEM-2 | Photo gallery per event | Must | R, P |
| MEM-3 | Select photos and download them to the device | Must | B9 (see C9) |
| MEM-4 | Files area for event documents | Should | R |
| MEM-5 | Show storage used by the event | Should | T |

### 3.9 Event dashboard

| ID | Requirement | Priority | Source |
|---|---|---|---|
| DSH-1 | People: invited, confirmed, maybe, pending | Must | R, P |
| DSH-2 | Tasks: completed, in progress, not started, blocked | Must | R, P |
| DSH-3 | Unread messages, photo count, date, time and location | Must | R, P |
| DSH-4 | Quick actions: Add Task, Chat, Invite, Share Moment | Should | P |

### 3.10 Notifications

| ID | Requirement | Priority | Source |
|---|---|---|---|
| NTF-1 | Invitation, task assignment and mention notifications | Must | R, P |
| NTF-2 | RSVP reminder and event reminder | Should | R, P |
| NTF-3 | Users can configure which notifications they receive | Should | R, P |

### 3.11 Completion and retention

| ID | Requirement | Priority | Source |
|---|---|---|---|
| END-1 | After completion, Admin chooses Keep Active, Archive or Delete | Must | B10, R, P |
| END-2 | Archive makes the event read-only | Must | R |
| END-3 | Delete removes the group, chats, photos and files after a 30-day recovery period | Must | B10, R, P |
| END-4 | Delete requires confirmation that states what will be removed and when | Must | R |

### 3.12 Navigation

- **App:** Home, My Events, Notifications, My Memories, Profile
- **Inside an event:** Overview, People, Tasks, Chat, Memories, Files, Settings

---

## 4. Phase I.5 requirements

| ID | Requirement | Source |
|---|---|---|
| I5-1 | Calendar sync (Google, Apple, Outlook) | R, P |
| I5-2 | QR code and SMS invitations | R, P |
| I5-3 | Guest +1 and guest counts | R, P |
| I5-4 | RSVP questions (guest count, food preference, transport, accommodation, special needs) | R, P |
| I5-5 | Replies, polls, announcements and location sharing in chat | R, P |
| I5-6 | Task reminders and event-day alerts | R, P |
| I5-7 | Event templates that create a starter checklist | R, P |
| I5-8 | Event Day mode: headcount, urgent tasks, location, chat, Share Moment | R, P |
| I5-9 | Video uploads and better photo organisation | R |
| I5-10 | My Memories across events, Save to My Drive and app drive space | B9, R, P |
| I5-11 | Search | R |

---

## 5. Phase II requirements (marketplace)

| ID | Requirement | Source |
|---|---|---|
| MKT-1 | Venues and hotels can register | B, R, P |
| MKT-2 | Service providers can register: priests, caterers, decorators, photographers, videographers, DJs, makeup artists, planners, florists, cake and transport providers, accommodation | B, R, P |
| MKT-3 | Recommend by location and preference | B, R, P |
| MKT-4 | Ranking inputs: event type, date, guest count, budget, cuisine, rating, distance, availability | R, P |
| MKT-5 | Show providers available for a given date and requirement, leading to booking | R, P |
| MKT-6 | Monetisation (leads or subscriptions), outside the first prototype | R |

---

## 6. Prototype scope

- **Goal:** a clickable, mobile-responsive prototype of the whole journey.
- **Stack:** React, TypeScript, Vite, CSS or Tailwind, React Router, mock JSON data, LocalStorage.
- **No backend:** contacts, email, maps, sign-in, live chat, notifications and cloud storage are simulated.
- **Screens:** Home, Create Event, Invite People, RSVP, Event Dashboard, People, Tasks, Task Detail, Event Chat, Memories, Event Completion, Archive/Delete.
- **Journey:** Create → Invite → RSVP → Dashboard → Tasks → Chat → Memories → Complete → Keep / Archive / Delete.
- **Later production direction:** React Native or Flutter, an API with authentication, event, task, chat, media and notification services, a database and object storage.

---

## 7. Gaps

None of the source files adequately defines these. **High** = settle before backend design.

### 7.1 Product behaviour

| ID | Gap | Why it matters | Suggested answer | Rank |
|---|---|---|---|---|
| G1 | No cancel or postpone | Plans change, and guests must be told | Add Cancelled state. A date change notifies everyone and asks them to reconfirm | High |
| G2 | One event has one date and place | Weddings and similar events have several functions | Sub-events, each with date, venue and RSVP | High |
| G3 | Admin handover | An event is stuck if the only admin leaves | Allow co-admins. Require transfer before leaving | High |
| G4 | Leaving or removal | Unclear what happens to tasks, messages and photos | Unassign tasks, keep content labelled, let owners delete their photos | High |
| G5 | Link security | A forwarded link can admit strangers | Expiring, revocable links and optional admin approval | High |
| G6 | Identity of web RSVPs | Responses cannot be tied to a person, and duplicates occur | Verify by one-time code. Merge matching phone and email | High |
| G7 | Role details | Maybe-member access and coordinator invite rights are only partly set | Confirm sections 2.2 and 2.3 | High |
| G8 | RSVP deadline and capacity | Needed for catering and venue limits, and for No Response | Optional deadline, capacity and waitlist | Medium |
| G9 | Task rules | Overdue, multiple owners and declining a task are undefined | One owner, accept or decline, overdue flag | Medium |
| G10 | Time zones and multi-day events | Remote guests see wrong times | Store the event time zone and show local time | Medium |

### 7.2 Privacy, safety and data

| ID | Gap | Suggested answer | Rank |
|---|---|---|---|
| G11 | Consent for contact access and storage of non-users' details | Ask permission, upload only selected contacts, let invitees opt out | High |
| G12 | Data protection obligations | Assess India's DPDP Act (the examples suggest India) and GDPR if used in the EU. Get legal advice | High |
| G13 | Children and photo consent | Age rules, photo removal requests, remove location data from uploads | High |
| G14 | Moderation | Report, block, and admin removal of messages and photos | High |
| G15 | Media ownership on delete | Warn members before deletion so they can download | High |
| G16 | Account deletion and data export | Provide both in Profile (app stores require account deletion) | High |
| G17 | Storage limits and cost | Per-event quota, file size limits, compression, retention period for archives | High |

### 7.3 Non-functional and business

| ID | Gap | Suggested answer | Rank |
|---|---|---|---|
| G18 | Security | Encryption in transit and at rest, access checks per event, rate limits on invites | High |
| G19 | Performance and scale | Set targets: largest event size, messages and photos per event, load time | Medium |
| G20 | Poor or no network | Queue messages and uploads, cache event details | Medium |
| G21 | Languages and accessibility | Decide languages, support large text and screen readers | Medium |
| G22 | Supported devices | Define screen widths, browsers and minimum OS versions | Medium |
| G23 | Drive providers | Choose Google Drive, OneDrive or iCloud, and set the app drive quota | Medium |
| G24 | Target users and success measures | Pick a first segment and track events created, RSVP rate and task completion | Medium |
| G25 | Revenue before Phase II | Decide free limits and any paid storage | Medium |

### 7.4 Phase II

| ID | Gap |
|---|---|
| G26 | Vendor verification, approval and profile management |
| G27 | Quotes, booking, cancellation, refunds and disputes |
| G28 | Payments, commission and taxes |
| G29 | Review rules and fake-review handling |
| G30 | Vendor and platform administrator roles and dashboards |

---

## 8. New feature ideas

These are additions beyond the source files. Value and effort are rough estimates, not validated with users.

| ID | Feature | Value | Effort | Suggested phase |
|---|---|---|---|---|
| F1 | Budget and expense tracker, building on the optional budget field | High | Medium | I.5 |
| F2 | Headcount and meal summary to share with caterers | High | Low | I.5 |
| F3 | Itinerary or run sheet with times and owners | High | Low | I.5 |
| F4 | Guest photo upload by QR code, without installing the app | High | Medium | I.5 |
| F5 | Duplicate a past event, including its checklist | Medium | Low | I.5 |
| F6 | Guest list import and export (CSV) | Medium | Low | I.5 |
| F7 | QR check-in at the venue | Medium | Medium | I.5 |
| F8 | Invitation card designer with templates | Medium | Medium | I.5 |
| F9 | Key contacts card (venue, caterer, priest) with one-tap call | Medium | Low | I.5 |
| F10 | Transport and accommodation coordination | Medium | Medium | II |
| F11 | Gift list and group contributions (payments need extra compliance) | Medium | High | II |
| F12 | Split shared costs among members | Medium | High | II |
| F13 | AI assistant that drafts checklists, schedules and reminder messages | High | Medium | II |
| F14 | Seating plan | Low | Medium | II |
| F15 | Thank-you messages and a memory slideshow after the event | Medium | Medium | II |
| F16 | Opt-in "on my way" status on event day | Low | Medium | II |

**Suggested first additions:** F2, F3 and F5 are low effort and use data the app already holds.

---

## 9. Decisions needed

1. Do you accept the conflict resolutions C1 to C12?
2. Are the role and RSVP access tables (2.2, 2.3) correct?
3. Should sub-events (G2) and cancel/postpone (G1) move into the MVP? Recommended: yes for G1, and yes for G2 if weddings are the first target.
4. Who is the first target user, and which country and languages?
5. Which new features from section 8 do you want?
