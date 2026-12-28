# Evently (Event Workspace): test report

**Date:** 28 December 2026. **Build:** `main` at `cb18cde`. **Plan:** [Test-Plan-Detailed.md](Test-Plan-Detailed.md), from [Test-Plan.txt](Test-Plan.txt).

## 1. Summary

The main journey works for all four events: 20 sign-ups, creating events, inviting, replying, group chat, assigning tasks and following up. People who declined, did not reply or were not invited are kept out of chat, and events do not leak into each other.

**Update, same day:** defects B1 and B2 are fixed in the repo and pass on the local stack. **They are not yet applied to the live project** (see section 3).

**It still does not fully meet the plan.** Steps 10, 11, 13 and 14 fail in part.

| Result | First run | After the fixes |
|---|---|---|
| Passed | 94 | 104 |
| Failed | 27 | 18 |
| Missing feature | 2 | 2 |
| Not applicable (no one to remind in Road Trip) | 1 | 1 |
| **Total** | **124** | **125** |

The 20 remaining failed and missing checks come from two defects, one missing feature and three rules where the product and your plan disagree.

| Ref | What | Severity | Steps |
|---|---|---|---|
| B1 | A guest who changes to "No" keeps their task, and the admin cannot reassign it | High, **fixed** | 10, 15 |
| B2 | "Hide this task from guests" never works | Medium, **fixed** | 14 |
| B3 | No button to delete a chat message or a photo | Medium | 13 |
| B4 | Members can list files that the screen says are for admins only | Low | 13 |
| M1 | One-to-one chat is not built | Missing | 11 |
| D1 | "Maybe" guests can chat and can be given tasks | Decision | 10, 11 |
| D2 | Members can delete their own messages and photos | Decision | 13 |
| D3 | Every member sees every task | Decision | 14 |

## 2. Result for each step

| Step | Requirement | Result | Notes |
|---|---|---|---|
| 1, 2 | 20 users | **Pass** | Duplicate email, weak password and mismatch are refused |
| 3 | Two events for user1 | **Pass** | |
| 4 | Even users to Birthday, odd to Road Trip | **Pass** | 10 and 9 invitees; user1 hosts, so is not invited |
| 5 | Replies | **Pass** | Birthday 6 yes, 2 maybe, 1 no, 1 no reply. Road Trip 4 yes, 5 no |
| 6 | Group chat, no overlap | **Pass** | Each chat shows only its own event; new messages arrive in about 1 to 1.5 s |
| 7, 8 | Assign tasks | **Pass** | All assignees got an alert |
| 9 | Follow up | **Pass** | Status changes, comments and reminders work |
| 10 | No tasks or chat for declined or Maybe | **Fail** | Declined and no-reply are blocked, and tasks are released when someone declines (B1 fixed). Maybe is not blocked (D1) |
| 11 | Group and individual chat, accepted only | **Fail** | Group chat includes Maybe (D1). No individual chat (M1) |
| 12 | Events do not mix | **Pass** | Six kinds of cross-event write were refused. Overlapping times give a warning only |
| 13 | Only the admin deletes chat and memories | **Fail** | Others' content is protected. Members can delete their own (D2). Admin has no delete button (B3) |
| 14 | See only unassigned and own tasks | **Fail** | Everyone sees all tasks (D3). Hiding a task now works (B2 fixed) |
| 15 | Admin reassigns | **Pass** | Including after the assignee declines (B1 fixed) |
| 16, 17 | Two events for user9 | **Pass** | 19 invited to Housewarming; 6 to Goa, not user1 |
| 18 | Repeat 6 to 15 | **Done** | Same outcomes as the first two events |

## 3. Defects

### Applying the B1 and B2 fixes to the live project

Two new migrations:

- [20261228100000_release_declined_tasks.sql](../../supabase/migrations/20261228100000_release_declined_tasks.sql)
- [20261228110000_grant_task_hidden_flag.sql](../../supabase/migrations/20261228110000_grant_task_hidden_flag.sql)

The live migration history may not match the repo, so check it before using `supabase db push`, or run the two files in the SQL editor in that order. Run the first one once only. It also releases open tasks already held by people who have said No, and alerts those events' admins (by email too, if they chose email). No web app redeploy is needed.


### B1. A declined guest keeps their task and the admin is stuck (High, fixed)

**Steps to reproduce**
1. Assign a task to an accepted guest.
2. That guest changes their reply to **No**.
3. As the admin, open the task and tick another guest.

**Expected:** the task is released, or the admin can move it.
**Actual:** the declined guest still owns it and has no checkbox, so cannot be unticked. Ticking anyone else shows *"Tasks can only go to people in the event group"*. Seen in all four events. The only way out found was for the guest to reply Yes again.

**Cause:** the screen sends the current owner along with the new person ([TaskDetailPage.tsx](../src/pages/event/TaskDetailPage.tsx), `toggleAssignee`), and `set_task_assignees` rejects the whole list. Tasks are released when someone leaves or opts out, but not when they reply No (`private.after_member_departs`).

**Fix:** when a reply changes to No, their open tasks (as owner or helper) are released and the admins are told. A helper is not promoted to owner. Completed tasks keep their record, and can still be edited because people already on a task may now stay on it.

### B2. "Hide this task from guests" never works (Medium, fixed)

**Steps:** as admin, open a task and tick the box.
**Actual:** the box stays unticked and the screen shows *"permission denied for table tasks"*. The task stays visible to all guests.
**Cause:** [20261213110000_visibility_rules.sql](../../supabase/migrations/20261213110000_visibility_rules.sql) adds `tasks.hidden_from_guests` but never grants `update` on it.
**Fix:** a migration grants that update. Only admins and coordinators can change the flag, as before.

Check whether the live project has the same fault, as its migrations may differ from the repo:

```sql
select has_column_privilege('authenticated', 'public.tasks', 'hidden_from_guests', 'UPDATE');
```

### B3. No delete control for chat messages or photos (Medium)

The server lets an admin delete a message (tested), but the chat, photo grid and photo viewer have no button for it. [BETA_NOTES.md](../../BETA_NOTES.md) already lists message deletion as not built.

### B4. Members can list admin-only files (Low)

The Files screen says "Only admins can open Files", but a signed-in member can read the file list directly. Decide which is intended, then make the screen and the server agree.

### M1. No one-to-one chat (Missing)

There is no screen, route or database field for it. It is new work, not a fix.

## 4. Decisions for you

In these three, the app behaves as its spec or code intends, which differs from your plan. Each needs a yes or no before it is "fixed".

| Ref | Your plan says | The product does | Source |
|---|---|---|---|
| D1 | Only accepted guests get chat and tasks | "Maybe" gets both by default; the admin can turn it off | Spec decision D6. There is **no screen** to turn it off |
| D2 | Only the admin deletes | Members delete their own content | Spec section 5 |
| D3 | Users see only unassigned and their own tasks | All members see all tasks unless hidden | Comment in the 13 December visibility migration |

On D1: the task form offers only accepted guests, so a "Maybe" guest can be given a task only by calling the server directly. Chat and posting are open to them on the screen's normal path.

If you keep the current behaviour, the expected results in the suite should be changed to match.

## 5. Other findings

| # | Finding | Why it matters |
|---|---|---|
| O1 | Your server at `localhost:5173` had no Supabase settings (no `.env.local`, no `VITE_*` variables) | Nobody can sign up there until it is configured |
| O2 | [The email schedule migration](../../supabase/migrations/20261207210000_email_schedule.sql) hardcodes the live project URL and key | Any new database built from the repo, including a test one, calls production every minute |
| O3 | `supabase/tests/schema.test.mjs` cannot run: it stops at the 16th migration (`pg_net` not available) | The database rules have no working automated test |
| O4 | With stand-ins for the two missing extensions it reports 22 passed, 8 failed | Some failures expect older rules (coordinator lock, past-start message, removed vendor search). The rest were not diagnosed |
| O5 | `npm test` in `web-app/` finds no tests; the type check passes | No unit tests |
| O6 | `evently.com` is a real domain | Do not run these users against the live project: it would send mail to addresses you do not own |

## 6. How it was tested

- A local Supabase stack built from the repo's migrations, with the web app on a spare local port.
- One browser session per user for the screen steps. Permission rules were also tried directly against the server as each user.
- Email confirmation was on, and the confirmation links were opened from a local mail catcher.
- The live project and your dev server were not used or changed.

**Assumptions I made:** replies for Housewarming and Goa Trip, event start and end times, and which six users go to Goa. All are listed in the plan.

**Not tested**
- The live or deployed site. Its database may differ from the repo's migrations.
- Delivery of invitation and reminder emails (the sending functions were off).
- Inviting someone who has no account yet, share links, and phone invitations. All 20 users signed up first.
- Phone-sized screens, Safari and Firefox (Chromium only, desktop width).
- Password reset, account export and deletion, event settings, wrap-up, and load.

## 7. Using this as a regression suite

```bash
cd web-app/test/e2e
npm run setup   # first time only
npm test
```

Today's failures are recorded in [known-failures.json](e2e/known-failures.json), so the run exits 0 now and 1 when something new breaks. The B1 and B2 entries have been removed, so those bugs cannot return unnoticed. When you fix an item, the summary lists it under "Fixed"; remove it from that file. See [e2e/README.md](e2e/README.md).

The suite is not wired into CI. It needs Docker, so a GitHub Actions job on each pull request would be the natural next step.
