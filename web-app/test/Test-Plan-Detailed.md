# Evently (Event Workspace): detailed test plan

Built from [Test-Plan.txt](Test-Plan.txt). Results are in [Test-Report.md](Test-Report.md).

## 1. Scope and approach

| Layer | What it proves | Tool |
|---|---|---|
| UI (end to end) | A person can do the step in the browser | Playwright, one browser session per user |
| API (permission) | The server refuses what the step forbids, even if the screen hides it | `supabase-js`, signed in as that user |
| Static | The code type-checks and the existing tests run | `tsc`, `supabase/tests/schema.test.mjs` |

**Environment.** A throwaway local Supabase stack built from `supabase/migrations`, with the web app on `http://localhost:5174`. All email is captured locally. The live project is not touched and no mail is sent to `evently.com`.

**Result values:** PASS (behaves as the step requires), FAIL (behaves differently), MISSING (the feature does not exist), N/A (nothing to test for that event), ERROR (the check could not run).

**Regression use.** Current failures are recorded in [e2e/known-failures.json](e2e/known-failures.json). A run fails only when something else breaks.

## 2. Test data

- 20 users: `user1@evently.com` to `user20@evently.com`, names "User 1" to "User 20".
- Events:

| Key | Event | Host | Date and time (IST) | Invited |
|---|---|---|---|---|
| BD | Birthday | user1 | 4 Jan 2027, 18:00 to 22:00 | 10 even users |
| RT | Road Trip | user1 | 12 Jan 2027, 09:00 to 18:00 | 9 odd users (user1 is the host) |
| HW | Housewarming | user9 | 4 Jan 2027, 19:00 to 23:00 | all 19 other users |
| GOA | Goa Trip | user9 | 26 Jan 2027, 08:00 to 20:00 | users 2, 4, 7, 13, 16, 19 |

BD and HW deliberately overlap in time, to test step 12. Once January has passed, the suite uses the same days in the next year.

- Replies (BD and RT counts come from step 5; HW and GOA are assumptions):

| Event | Yes | Maybe | No | No reply |
|---|---|---|---|---|
| BD | 2, 4, 6, 8, 12, 16 | 10, 14 | 18 | 20 |
| RT | 3, 7, 13, 19 | none | 5, 9, 11, 15, 17 | none |
| HW | 1, 2, 3, 4, 5, 6, 7, 12, 13, 16 | 8, 10, 14 | 11, 15, 17, 18 | 19, 20 |
| GOA | 2, 7, 13, 19 | 4 | 16 | none |

- Tasks:

| Event | Task and assignee |
|---|---|
| BD, HW | Food: user4. Water: user16. Decoration: user12 |
| RT, GOA | Food: user7. Accommodation: user13. Transport: user19 |

Each event also gets one unassigned task, to test step 14.

## 3. Test cases

Cases TC-06 to TC-15 cover all four events (step 18), except these single-event checks: TC-11b, TC-12a, TC-12b, TC-12c, TC-12e, TC-13d, TC-13e and TC-14b. In TC-10a-* to TC-10c-*, the ending names the group: declined, maybe, noreply or uninvited.

| ID | Step | Test case | Expected result | Layer |
|---|---|---|---|---|
| TC-01 | 1, 2 | Sign up 20 users and confirm each email | 20 accounts, each can sign in | UI |
| TC-01b | 1 | Sign up again with an existing email; weak password; mismatched passwords | Refused, no second account | UI |
| TC-03 | 3, 16 | Each host creates two events | Events saved with the given dates; host is admin | UI |
| TC-04 | 4, 17 | Invite the listed users | Exactly those users are members; user1 is not in GOA | UI |
| TC-05 | 5 | Each invitee answers in their own session | Counts match the reply table | UI |
| TC-06a | 6 | Accepted users send chat messages | Messages saved and shown to the group | UI |
| TC-06b | 6 | Each accepted user reads chat | Only that event's messages appear | UI, API |
| TC-06c | 6 | A message arrives while the chat is open | Appears without a refresh | UI |
| TC-07 | 7, 8 | Host creates and assigns the tasks | Each task has the right owner; owner is alerted | UI |
| TC-09a | 9 | Assignees update status: Completed, In progress, Blocked with reason | Saved and visible to the host | UI |
| TC-09b | 9 | Host comments on a task; assignee replies | Both comments visible to both | UI |
| TC-09c | 9 | Host reminds someone who has not replied or said Maybe | "Reminder sent" | UI |
| TC-10a-* | 10 | Declined, Maybe, no-reply and uninvited users try to read chat | Nothing returned | API |
| TC-10b-* | 10 | The same users try to post | Refused | API |
| TC-10c-* | 10 | Host tries to assign a task to each of them | Refused | API |
| TC-10d | 10 | Task form lists only accepted people | No Maybe, declined or no-reply names | UI |
| TC-10e | 10 | An assignee changes their reply to No | They no longer hold the task | UI, API |
| TC-10f | 10 | A helper with a completed task replies No | Helper role removed, completed task kept and still editable, admin alerted; a guest cannot hide tasks. Birthday only | API |
| TC-11a | 11 | Group chat limited to accepted people | Same as TC-10a and TC-10b (no separate run) | API |
| TC-11b | 11 | One-to-one chat between accepted people | Available | UI |
| TC-12a | 12 | Write data that points across two events (message author, task owner, reply-to, mention, helper) | Refused | API |
| TC-12b | 12 | A user not in an event reads it | Nothing returned | API |
| TC-12c | 12 | A user in both BD and HW opens them | Told that the times overlap | UI |
| TC-12d | 12 | Photos stay in their event | Shown only under the event they were added to | UI, API |
| TC-12e | 13 (extra) | Files are admin-only on the screen and on the server | A member can neither open nor list them | UI, API |
| TC-13d | 13 | Admin deletes a message and a photo from the screen | A delete control exists and works | UI |
| TC-13a | 13 | Member deletes someone else's message or photo | Refused | API |
| TC-13b | 13 | Member deletes their own message or photo | Refused (only the admin may delete) | API |
| TC-13c | 13 | Member deletes the event or a task | Refused | API |
| TC-13e | 13 | Admin deletes another person's message through the server | Allowed | API |
| TC-14a | 14 | Accepted member lists tasks | Only their own and unassigned tasks | UI, API |
| TC-14b | 14 | Host hides a task from guests | Other guests no longer see it | UI, API |
| TC-15a | 15 | Admin moves a task to another accepted user | New owner holds it and is alerted; old owner does not | UI |
| TC-15b | 15 | A member who is not on a task tries to reassign it | Refused | API |
| TC-15d | 15 | Admin hands on a task whose assignee has said No | The task moves to the new person | UI |
| TC-X1 | extra | Browser console and network during the whole run | No unexpected errors | UI |
| TC-X2 | extra | Type check and existing automated tests (run by hand) | Pass | Static |

## 4. How to run it

```bash
cd web-app/test/e2e
npm run setup   # first time only
npm test
```

Details are in [e2e/README.md](e2e/README.md).
