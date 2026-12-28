# Regression suite

Runs [Test-Plan-Detailed.md](../Test-Plan-Detailed.md) end to end against a fresh local copy of the backend.

## Run

You need Docker (running) and Node.js. `web-app/` must have had `npm install`.

```bash
cd web-app/test/e2e
npm run setup     # first time only: installs packages and the test browser
npm test          # run the regression
npm run test:stop # run it, then stop the Supabase containers
```

A run takes several minutes. The first one also downloads the Supabase images.

`npm test` does all of this itself:

1. Copies `supabase/migrations` to `.stack/`, replacing any hosted Supabase URL so local jobs cannot call a live project.
2. Builds an empty local database (the previous test data is discarded).
3. Starts the web app on port 5174, pointed at that database. Your own dev server can stay running.
4. Runs `run-test-plan.mjs` and compares the results with `known-failures.json`.

It never uses `.env.local` and stops if the app is not pointed at the local stack. Email is captured locally (http://127.0.0.1:54324).

Set `QA_PORT` if 5174 is taken. The local ports 54320 to 54324 must be free.

## Reading the result

| Exit code | Meaning |
|---|---|
| 0 | No new failures |
| 1 | Something that used to pass now fails, a check errored, or a baseline check did not run |
| 2 | The run could not be set up (Docker off, port in use, migration failed) |

Output is in `qa-out/`: `summary.md` (read this first), `results.json`, `console.log` and `shots/`.

## Keeping the baseline

`known-failures.json` lists the checks that fail today, with the reason. It stops old problems from hiding new ones.

- **A bug is fixed:** the summary lists it under "Fixed". Remove it from the file, so it cannot come back unnoticed.
- **A rule changes** (for example, "Maybe" guests are meant to have chat): change the expected result in `run-test-plan.mjs` and the plan. Do not leave it as a known failure.
- **A known failure only matches on ID and event.** It can fail for a different reason without being reported, so glance at the details when you change that area.
- Add an entry only when the team accepts the failure for now.

## Changing the tests

- People, events, replies and tasks are in the `EVENTS` table at the top of `run-test-plan.mjs`.
- Event dates move to the next year by themselves once January has passed.
- Every check needs a unique ID and event pair. The script stops on a duplicate.
- The tests find controls by their visible labels, so renaming a button can show up as an error here.

The database rules test (`supabase/tests/schema.test.mjs`) and the type check are not part of this run.
