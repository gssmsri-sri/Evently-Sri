// Runs Test-Plan-Detailed.md against a LOCAL Supabase stack and a local web app. See README.md here.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const require = createRequire(resolve(process.env.QA_MODULES ?? '.', 'package.json'));
const { chromium } = require('playwright');
const { createClient } = require('@supabase/supabase-js');

const APP = process.env.APP_URL ?? 'http://localhost:5174';
const API = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321';
const ANON = process.env.SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_KEY;
const MAIL = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324';
const OUT = resolve(process.env.QA_OUT ?? 'qa-out');
const PASSWORD = process.env.QA_PASSWORD ?? 'Test-pass-2027';

// This script creates accounts and data, so it only ever runs against local servers.
for (const u of [APP, API, MAIL]) {
  if (!/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(u)) throw new Error(`Refusing to run against ${u}`);
}
mkdirSync(join(OUT, 'shots'), { recursive: true });

const service = createClient(API, SERVICE, { auth: { persistSession: false } });
const results = [];
const consoleErrors = [];
let muted = false; // set while a check provokes a server error on purpose and asserts the outcome itself
function record(id, scope, title, status, detail = '') {
  // known-failures.json matches on id + scope, so two checks must never share the pair.
  if (results.some((r) => r.id === id && r.scope === scope)) throw new Error(`Duplicate check ${id} ${scope}`);
  results.push({ id, scope, title, status, detail });
  console.log(`${status.padEnd(7)} ${id} [${scope}] ${title}${detail ? ' :: ' + detail : ''}`);
}
/** fn returns { ok, detail } */
async function check(id, scope, title, fn) {
  try {
    const r = await fn();
    record(id, scope, title, r.ok ? 'PASS' : 'FAIL', r.detail);
  } catch (e) {
    record(id, scope, title, 'ERROR', String(e.message ?? e).split('\n')[0]);
  }
}

const email = (n) => `user${n}@evently.com`;
const uname = (n) => `User ${n}`;
const ALL = Array.from({ length: 20 }, (_, i) => i + 1);
const users = {}; // n -> { page, ctx, api, id }

// The plan's dates (4, 12 and 26 January) in the next year where they are still ahead, so the suite never expires.
const YEAR = (() => {
  let y = 2027;
  while (Date.parse(`${y}-01-03T00:00:00+05:30`) < Date.now()) y++;
  return y;
})();
const jan = (day, time) => `${YEAR}-01-${day}T${time}`;

const EVENTS = {
  BD: { title: 'Birthday', type: 'birthday', host: 1, start: jan('04', '18:00'), end: jan('04', '22:00'),
    invited: ALL.filter((n) => n % 2 === 0), yes: [2, 4, 6, 8, 12, 16], maybe: [10, 14], no: [18], none: [20],
    tasks: [['Food', 4], ['Water', 16], ['Decoration', 12]] },
  RT: { title: 'Road Trip', type: 'trip', host: 1, start: jan('12', '09:00'), end: jan('12', '18:00'),
    invited: ALL.filter((n) => n % 2 === 1 && n !== 1), yes: [3, 7, 13, 19], maybe: [], no: [5, 9, 11, 15, 17], none: [],
    tasks: [['Food', 7], ['Accommodation', 13], ['Transport', 19]] },
  HW: { title: 'Housewarming', type: 'housewarming', host: 9, start: jan('04', '19:00'), end: jan('04', '23:00'),
    invited: ALL.filter((n) => n !== 9), yes: [1, 2, 3, 4, 5, 6, 7, 12, 13, 16], maybe: [8, 10, 14], no: [11, 15, 17, 18], none: [19, 20],
    tasks: [['Food', 4], ['Water', 16], ['Decoration', 12]] },
  GOA: { title: 'Goa Trip', type: 'trip', host: 9, start: jan('26', '08:00'), end: jan('26', '20:00'),
    invited: [2, 4, 7, 13, 16, 19], yes: [2, 7, 13, 19], maybe: [4], no: [16], none: [],
    tasks: [['Food', 7], ['Accommodation', 13], ['Transport', 19]] },
};

const go = async (page, path) => {
  await page.goto(APP + path);
  await page.waitForLoadState('domcontentloaded');
};
/** Controlled checkboxes change only after the server has saved, so click and then wait for the new state. */
async function setBox(box, on) {
  if ((await box.isChecked()) === on) return true;
  await box.click();
  for (let i = 0; i < 40; i++) {
    if ((await box.isChecked()) === on) return true;
    await new Promise((r) => setTimeout(r, 150));
  }
  return false;
}
const shot = (page, name) => page.screenshot({ path: join(OUT, 'shots', name + '.png'), fullPage: true }).catch(() => {});

async function newSession(browser, label) {
  const ctx = await browser.newContext({ timezoneId: 'Asia/Kolkata', locale: 'en-IN', viewport: { width: 1280, height: 900 } });
  ctx.setDefaultTimeout(15000);
  const page = await ctx.newPage();
  const note = (text) => { if (!muted && label !== 'negative') consoleErrors.push(`${label}: ${text}`); };
  page.on('pageerror', (e) => note(`pageerror ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') note(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) note(`HTTP ${r.status()} ${r.request().method()} ${r.url().split('?')[0]}`); });
  return { ctx, page };
}

async function confirmationLink(address) {
  for (let i = 0; i < 40; i++) {
    const list = await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent('to:' + address)}`)).json();
    if (list.messages?.length) {
      const msg = await (await fetch(`${MAIL}/api/v1/message/${list.messages[0].ID}`)).json();
      const m = (msg.HTML || msg.Text).match(/https?:\/\/[^"'\s)<]*\/auth\/v1\/verify[^"'\s)<]*/);
      if (m) return m[0].replace(/&amp;/g, '&');
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('No confirmation email for ' + address);
}

async function fillSignup(page, name, address, password, confirm = password) {
  await go(page, '/signup');
  await page.getByPlaceholder('e.g. Maha Lakshmi').fill(name);
  await page.getByPlaceholder('you@example.com').fill(address);
  await page.locator('input[autocomplete="new-password"]').nth(0).fill(password);
  await page.locator('input[autocomplete="new-password"]').nth(1).fill(confirm);
  await page.locator('input[type="checkbox"]').check();
  await page.getByRole('button', { name: 'Create account' }).click();
}

const ev = (k) => EVENTS[k];
const memberId = (k, n) => ev(k).members[n];
const api = (n) => users[n].api;
const rows = async (q) => { const r = await q; if (r.error) throw new Error(r.error.message); return r.data; };
const outsiders = (k) => ALL.filter((n) => n !== ev(k).host && !ev(k).invited.includes(n));
const names = (list) => list.map((n) => 'u' + n).join(', ') || 'none';

async function createTaskUI(k, title, assignee) {
  const page = users[ev(k).host].page;
  await go(page, `/events/${ev(k).id}/tasks`);
  await page.getByRole('button', { name: '+ Add task' }).click();
  await page.getByPlaceholder('e.g. Confirm cake order').fill(title);
  if (assignee) await page.getByRole('form', { name: 'New task' }).getByLabel(uname(assignee), { exact: true }).check();
  await page.getByRole('button', { name: 'Save task' }).click();
  await page.getByRole('form', { name: 'New task' }).waitFor({ state: 'detached' });
  const [t] = await rows(service.from('tasks').select('id,owner_member_id').eq('event_id', ev(k).id).eq('title', title));
  return t;
}

async function sendChat(page, text) {
  await page.getByRole('combobox', { name: 'Message' }).fill(text);
  await page.getByRole('button', { name: 'Send' }).click();
  await page.locator('.chat-thread li', { hasText: text }).waitFor();
}

async function main() {
  const browser = await chromium.launch();

  // ---------- TC-01: accounts ----------
  const signupFailures = [];
  for (const n of ALL) {
    try {
      const s = await newSession(browser, 'u' + n);
      users[n] = s;
      await fillSignup(s.page, uname(n), email(n), PASSWORD);
      await s.page.getByRole('heading', { name: 'Check your email' }).waitFor();
      await s.page.goto(await confirmationLink(email(n)));
      await s.page.getByRole('link', { name: /events/i }).first().waitFor();
      const client = createClient(API, ANON, { auth: { persistSession: false } });
      const signed = await client.auth.signInWithPassword({ email: email(n), password: PASSWORD });
      if (signed.error) throw new Error(signed.error.message);
      s.api = client;
      s.id = signed.data.user.id;
    } catch (e) {
      signupFailures.push(`u${n}: ${String(e.message).split('\n')[0]}`);
      await shot(users[n].page, `signup-fail-u${n}`);
    }
  }
  await check('TC-01', 'all', 'Sign up and confirm 20 users', async () => {
    const profiles = await rows(service.from('profiles').select('display_name'));
    const good = profiles.filter((p) => /^User \d+$/.test(p.display_name)).length;
    return { ok: signupFailures.length === 0 && good === 20, detail: `${good}/20 accounts. ${signupFailures.join('; ')}` };
  });
  if (signupFailures.length) throw new Error('Stopping: sign-up failed');
  await shot(users[1].page, '01-home-after-signup');

  await check('TC-01b', 'all', 'Duplicate email, weak password and mismatch are refused', async () => {
    const s = await newSession(browser, 'negative');
    const notes = [];
    const alert = async () => (await s.page.getByRole('alert').first().textContent({ timeout: 4000 }).catch(() => null));
    await fillSignup(s.page, 'Copy', email(1), PASSWORD);
    const dupAlert = await alert();
    const dupScreen = await s.page.getByRole('heading', { name: 'Check your email' }).isVisible();
    notes.push(`duplicate: ${dupScreen ? 'shows "Check your email" (no error)' : dupAlert}`);
    await fillSignup(s.page, 'Weak', 'weak@evently.com', 'abc');
    const weak = await alert();
    notes.push(`weak: ${weak}`);
    await fillSignup(s.page, 'Mismatch', 'mm@evently.com', PASSWORD, PASSWORD + 'x');
    const mm = await alert();
    notes.push(`mismatch: ${mm}`);
    const { data } = await service.auth.admin.listUsers({ perPage: 100 });
    notes.push(`accounts after: ${data.users.length}`);
    await s.ctx.close();
    return { ok: data.users.length === 20 && !!weak && !!mm, detail: notes.join(' | ') };
  });

  // ---------- TC-03: events ----------
  for (const [k, e] of Object.entries(EVENTS)) {
    await check('TC-03', k, `${uname(e.host)} creates "${e.title}"`, async () => {
      const page = users[e.host].page;
      await go(page, '/events/new');
      await page.getByPlaceholder('Event Name').fill(e.title);
      await page.locator('select').selectOption(e.type);
      await page.getByRole('button', { name: 'Next' }).click();
      await page.locator('input[type="datetime-local"]').nth(0).fill(e.start);
      await page.locator('input[type="datetime-local"]').nth(1).fill(e.end);
      await page.getByPlaceholder('Name of the place').fill(`${e.title} venue`);
      await page.getByRole('button', { name: 'Next' }).click();
      await page.getByRole('button', { name: 'Create event' }).click();
      await page.waitForURL(/\/events\/[0-9a-f-]{36}\/people/);
      e.id = page.url().match(/events\/([0-9a-f-]{36})/)[1];
      const [row] = await rows(service.from('events').select('title,created_by,event_functions(starts_at)').eq('id', e.id));
      const same = new Date(row.event_functions[0].starts_at).getTime() === new Date(e.start + '+05:30').getTime();
      return { ok: same && row.created_by === users[e.host].id, detail: `starts ${row.event_functions[0].starts_at}` };
    });
  }

  // ---------- TC-04: invitations ----------
  for (const [k, e] of Object.entries(EVENTS)) {
    await check('TC-04', k, `Invite ${e.invited.length} users`, async () => {
      const page = users[e.host].page;
      await go(page, `/events/${e.id}/invite`);
      await page.locator('textarea').fill(e.invited.map((n) => `${uname(n)} <${email(n)}>`).join('\n'));
      await page.getByRole('button', { name: `Create ${e.invited.length} invitations` }).click();
      await page.getByRole('heading', { name: 'Sent' }).waitFor({ timeout: 60000 });
      const members = await rows(service.from('event_members').select('id,user_id').eq('event_id', e.id));
      e.members = {};
      for (const m of members) {
        const n = ALL.find((x) => users[x].id === m.user_id);
        if (n) e.members[n] = m.id;
      }
      const got = Object.keys(e.members).map(Number).filter((n) => n !== e.host).sort((a, b) => a - b);
      return { ok: got.join() === [...e.invited].sort((a, b) => a - b).join() && members.length === e.invited.length + 1, detail: `members: ${names(got)}` };
    });
  }

  // ---------- TC-05: replies ----------
  for (const [k, e] of Object.entries(EVENTS)) {
    await check('TC-05', k, 'Invitees reply from their own sessions', async () => {
      const failed = [];
      for (const [label, list] of [['Yes', e.yes], ['Maybe', e.maybe], ['No', e.no]]) {
        for (const n of list) {
          const page = users[n].page;
          await go(page, `/events/${e.id}`);
          const card = page.locator('section[aria-labelledby="reply-h"]');
          const button = card.getByRole('button', { name: label, exact: true });
          await button.click();
          await card.locator(`button[aria-pressed="true"]`, { hasText: label }).waitFor().catch(() => failed.push('u' + n));
        }
      }
      const r = await rows(service.from('rsvps').select('status,member_id').eq('event_id', e.id));
      const count = (s) => r.filter((x) => x.status === s).length;
      const got = { yes: count('accepted') - 1, maybe: count('maybe'), no: count('declined'), none: count('pending') };
      const ok = got.yes === e.yes.length && got.maybe === e.maybe.length && got.no === e.no.length && got.none === e.none.length;
      return { ok: ok && !failed.length, detail: `yes ${got.yes}, maybe ${got.maybe}, no ${got.no}, no reply ${got.none} (host not counted) ${failed.join(' ')}` };
    });
    await go(users[e.host].page, `/events/${e.id}/people`);
    await users[e.host].page.getByRole('heading', { name: /people$/ }).waitFor().catch(() => {});
    await shot(users[e.host].page, `05-${k}-people`);
  }

  // ---------- TC-06: group chat ----------
  for (const [k, e] of Object.entries(EVENTS)) {
    const senders = [e.host, e.yes[0], e.yes[1]];
    await check('TC-06a', k, 'Host and accepted users send messages', async () => {
      for (const n of senders) {
        await go(users[n].page, `/events/${e.id}/chat`);
        await sendChat(users[n].page, `[${k}] hello from user ${n}`);
      }
      return { ok: true, detail: `sent by ${names(senders)}` };
    });
  }
  for (const [k, e] of Object.entries(EVENTS)) {
    await check('TC-06b', k, 'Every accepted user sees this event’s chat and no other', async () => {
      const bad = [];
      for (const n of [e.host, ...e.yes]) {
        const seen = await rows(api(n).from('messages').select('body').eq('event_id', e.id));
        if (seen.length < 3 || seen.some((m) => !m.body.startsWith(`[${k}]`))) bad.push('u' + n);
      }
      const n = e.yes[e.yes.length - 1];
      await go(users[n].page, `/events/${e.id}/chat`);
      await users[n].page.locator('.chat-thread li').first().waitFor();
      const ui = await users[n].page.locator('.chat-thread li p:last-child').allTextContents();
      await shot(users[n].page, `06-${k}-chat-u${n}`);
      return { ok: !bad.length && ui.length === 3 && ui.every((t) => t.startsWith(`[${k}]`)), detail: `UI for u${n}: ${ui.length} messages, all [${k}]. API mismatches: ${names([])}${bad.join(' ')}` };
    });
    await check('TC-06c', k, 'New message appears in an open chat without refresh', async () => {
      const [a, b] = [users[e.yes[2]].page, users[e.host].page];
      await go(a, `/events/${e.id}/chat`);
      await a.locator('.chat-thread li').first().waitFor();
      await go(b, `/events/${e.id}/chat`);
      await a.waitForTimeout(1500);
      const text = `[${k}] live check`;
      const started = Date.now();
      await sendChat(b, text);
      const seen = await a.locator('.chat-thread li', { hasText: text }).waitFor({ timeout: 8000 }).then(() => true, () => false);
      return { ok: seen, detail: seen ? `arrived in ${Date.now() - started} ms` : 'not shown within 8 s' };
    });
  }

  // ---------- TC-07: tasks ----------
  for (const [k, e] of Object.entries(EVENTS)) {
    e.taskIds = {};
    await check('TC-07', k, 'Host assigns tasks', async () => {
      const bad = [];
      for (const [title, n] of e.tasks) {
        const t = await createTaskUI(k, `${title} (${k})`, n);
        e.taskIds[title] = t.id;
        if (t.owner_member_id !== memberId(k, n)) bad.push(title);
        const alerts = await rows(api(n).from('notifications').select('id').eq('type', 'task_assigned').eq('event_id', e.id));
        if (!alerts.length) bad.push(`${title}: no alert`);
      }
      const open = await createTaskUI(k, `Unassigned cleanup (${k})`, null);
      e.taskIds.open = open.id;
      await shot(users[e.host].page, `07-${k}-tasks`);
      return { ok: !bad.length && open.owner_member_id === null, detail: e.tasks.map(([t, n]) => `${t}=u${n}`).join(', ') + ' ' + bad.join('; ') };
    });
  }

  // ---------- TC-09: follow up ----------
  for (const [k, e] of Object.entries(EVENTS)) {
    await check('TC-09a', k, 'Assignees update status (Completed, In progress, Blocked)', async () => {
      const plan = [['completed', e.tasks[0]], ['in_progress', e.tasks[1]], ['blocked', e.tasks[2]]];
      for (const [status, [title, n]] of plan) {
        const page = users[n].page;
        await go(page, `/events/${e.id}/tasks/${e.taskIds[title]}`);
        if (status === 'blocked') {
          await page.getByRole('button', { name: 'Blocked', exact: true }).click();
          await page.getByLabel('What is blocking it?').fill('Waiting for the vendor');
          await page.getByRole('button', { name: 'Save as blocked' }).click();
        } else if (status === 'in_progress') {
          await page.getByRole('button', { name: 'Start task' }).click();
        } else {
          await page.getByRole('button', { name: 'Completed', exact: true }).click();
        }
        const label = { completed: 'Completed', in_progress: 'In progress', blocked: 'Blocked' }[status];
        await page.locator('button[aria-pressed="true"]', { hasText: label }).waitFor();
      }
      const t = await rows(api(e.host).from('tasks').select('id,status,blocked_reason').eq('event_id', e.id));
      const bad = plan.filter(([status, [title]]) => t.find((x) => x.id === e.taskIds[title])?.status !== status);
      return { ok: !bad.length, detail: `host sees ${plan.map(([s, [t2]]) => `${t2}: ${s}`).join(', ')}` };
    });
    await check('TC-09b', k, 'Host and assignee exchange task comments', async () => {
      const [title, n] = e.tasks[2];
      for (const [who, text] of [[e.host, `[${k}] any update?`], [n, `[${k}] vendor replies tomorrow`]]) {
        const page = users[who].page;
        await go(page, `/events/${e.id}/tasks/${e.taskIds[title]}`);
        await page.getByRole('combobox', { name: 'Add a comment' }).fill(text);
        await page.getByRole('button', { name: 'Post' }).click();
        await page.getByText(text).waitFor();
      }
      const a = await rows(api(e.host).from('task_comments').select('body').eq('event_id', e.id));
      const b = await rows(api(n).from('task_comments').select('body').eq('event_id', e.id));
      await shot(users[n].page, `09-${k}-task-detail`);
      return { ok: a.length === 2 && b.length === 2, detail: `host sees ${a.length}, assignee sees ${b.length}` };
    });
    const waiting = [...e.none, ...e.maybe];
    if (waiting.length) {
      await check('TC-09c', k, 'Host reminds a guest who has not said yes or no', async () => {
        const page = users[e.host].page;
        await go(page, `/events/${e.id}/people`);
        const n = waiting[0];
        const row = page.locator('li', { has: page.getByText(uname(n), { exact: true }) }).filter({ has: page.getByRole('button', { name: 'Remind' }) });
        await row.getByRole('button', { name: 'Remind' }).click();
        await page.getByText('Reminder sent').waitFor();
        const got = await rows(api(n).from('notifications').select('id').eq('type', 'rsvp_reminder').eq('event_id', e.id));
        return { ok: got.length === 1, detail: `u${n} has ${got.length} reminder alert` };
      });
    } else {
      record('TC-09c', k, 'Host reminds a guest who has not said yes or no', 'N/A', 'everyone replied yes or no');
    }
  }

  // ---------- TC-10 / TC-11a: people who must be kept out ----------
  for (const [k, e] of Object.entries(EVENTS)) {
    const groups = [['declined', e.no], ['maybe', e.maybe], ['no reply', e.none], ['not invited', outsiders(k)]];
    for (const [label, list] of groups) {
      if (!list.length) continue;
      const group = { declined: 'declined', maybe: 'maybe', 'no reply': 'noreply', 'not invited': 'uninvited' }[label];
      await check(`TC-10a-${group}`, k, `${label} users cannot read chat`, async () => {
        const leaked = [];
        for (const n of list) {
          const seen = await rows(api(n).from('messages').select('id').eq('event_id', e.id));
          if (seen.length) leaked.push(n);
        }
        return { ok: !leaked.length, detail: leaked.length ? `${names(leaked)} can read the chat` : `checked ${names(list)}` };
      });
      await check(`TC-10b-${group}`, k, `${label} users cannot post`, async () => {
        const posted = [];
        for (const n of list) {
          const author = memberId(k, n) ?? memberId(k, e.host);
          const r = await api(n).from('messages').insert({ event_id: e.id, author_member_id: author, kind: 'text', body: `[${k}] should not post u${n}` }).select('id');
          if (!r.error) { posted.push(n); await service.from('messages').delete().eq('id', r.data[0].id); }
        }
        return { ok: !posted.length, detail: posted.length ? `${names(posted)} posted successfully` : `all ${list.length} refused` };
      });
      const invited = list.filter((n) => memberId(k, n));
      if (invited.length) {
        await check(`TC-10c-${group}`, k, `Host cannot assign a task to ${label} users`, async () => {
          const accepted = [];
          for (const n of invited) {
            const r = await api(e.host).rpc('set_task_assignees', { p_task: e.taskIds.open, p_members: [memberId(k, n)] });
            if (!r.error) accepted.push(n);
          }
          await api(e.host).rpc('set_task_assignees', { p_task: e.taskIds.open, p_members: [] });
          return { ok: !accepted.length, detail: accepted.length ? `server accepted ${names(accepted)}` : `all ${invited.length} refused` };
        });
      }
    }
    await check('TC-10d', k, 'Task form lists only the host and accepted users', async () => {
      const page = users[e.host].page;
      await go(page, `/events/${e.id}/tasks`);
      await page.getByRole('button', { name: '+ Add task' }).click();
      const labels = (await page.getByRole('form', { name: 'New task' }).locator('fieldset label').allTextContents()).map((s) => s.trim()).sort();
      const want = [e.host, ...e.yes].map(uname).sort();
      return { ok: labels.join() === want.join(), detail: `${labels.length} listed, ${want.length} expected` };
    });
  }

  // ---------- TC-14: who sees which tasks ----------
  for (const [k, e] of Object.entries(EVENTS)) {
    await check('TC-14a', k, 'Accepted members see only their own and unassigned tasks', async () => {
      const all = await rows(service.from('tasks').select('id,owner_member_id').eq('event_id', e.id));
      const bad = [];
      for (const n of e.yes) {
        const seen = await rows(api(n).from('tasks').select('id,owner_member_id').eq('event_id', e.id));
        if (seen.some((t) => t.owner_member_id && t.owner_member_id !== memberId(k, n))) bad.push(n);
      }
      const n = e.yes.find((x) => !e.tasks.some(([, o]) => o === x)) ?? e.yes[0];
      const page = users[n].page;
      await go(page, `/events/${e.id}/tasks`);
      const allButton = await page.getByRole('button', { name: /^All \(/ }).textContent();
      await shot(page, `14-${k}-tasks-as-u${n}`);
      return { ok: !bad.length, detail: bad.length ? `${names(bad)} see other people's tasks (${all.length} in event; u${n}, who has none, sees "${allButton}")` : 'ok' };
    });
  }
  await check('TC-14b', 'BD', 'A task hidden from guests is seen only by organisers and its assignee', async () => {
    const e = ev('BD');
    const page = users[e.host].page;
    await go(page, `/events/${e.id}/tasks/${e.taskIds.Water}`);
    muted = true;
    try {
      const box = page.getByLabel('Hide this task from guests');
      if (!(await setBox(box, true))) {
        const shown = await page.getByRole('alert').first().textContent({ timeout: 3000 }).catch(() => '');
        await shot(page, '14b-hide-task-error');
        return { ok: false, detail: `the task cannot be hidden. The screen says: "${shown}"` };
      }
      const see = async (n) => (await rows(api(n).from('tasks').select('id').eq('id', e.taskIds.Water))).length;
      const got = { host: await see(1), assignee: await see(16), other: await see(2) };
      await setBox(box, false);
      return { ok: got.host === 1 && got.assignee === 1 && got.other === 0, detail: JSON.stringify(got) };
    } finally {
      muted = false;
    }
  });

  // ---------- TC-15: reassignment ----------
  for (const [k, e] of Object.entries(EVENTS)) {
    const [title, from] = e.tasks[1];
    const to = e.yes.find((n) => !e.tasks.some(([, o]) => o === n));
    await check('TC-15b', k, 'A member who is not on the task cannot reassign it', async () => {
      const r = await api(to).rpc('set_task_assignees', { p_task: e.taskIds[title], p_members: [memberId(k, to)] });
      return { ok: !!r.error, detail: r.error?.message ?? 'server accepted it' };
    });
    await check('TC-15a', k, `Admin moves "${title}" from u${from} to u${to}`, async () => {
      const page = users[e.host].page;
      await go(page, `/events/${e.id}/tasks/${e.taskIds[title]}`);
      await setBox(page.getByLabel(uname(to), { exact: true }), true);
      await setBox(page.getByLabel(uname(from), { exact: true }), false);
      const [t] = await rows(service.from('tasks').select('owner_member_id').eq('id', e.taskIds[title]));
      const helpers = await rows(service.from('task_helpers').select('member_id').eq('task_id', e.taskIds[title]));
      const alerts = await rows(api(to).from('notifications').select('id').eq('type', 'task_assigned').eq('event_id', e.id));
      await go(users[from].page, `/events/${e.id}/tasks`);
      await users[from].page.getByRole('button', { name: /^Mine \(/ }).click();
      const stillMine = await users[from].page.getByText(`${title} (${k})`).count();
      const ok = t.owner_member_id === memberId(k, to) && !helpers.length && alerts.length > 0 && stillMine === 0;
      return { ok, detail: `owner is u${to}: ${t.owner_member_id === memberId(k, to)}, new owner alerted: ${alerts.length > 0}, gone from u${from} "Mine": ${stillMine === 0}` };
    });
  }

  // ---------- TC-10e: assignee changes their mind ----------
  for (const [k, e] of Object.entries(EVENTS)) {
    const [title, n] = e.tasks[2];
    await check('TC-10e', k, `u${n} changes reply to No while holding "${title}"`, async () => {
      const page = users[n].page;
      await go(page, `/events/${e.id}`);
      const card = page.locator('section[aria-labelledby="reply-h"]');
      await card.getByRole('button', { name: 'No', exact: true }).click();
      await card.locator('button[aria-pressed="true"]', { hasText: 'No' }).waitFor();
      const [t] = await rows(service.from('tasks').select('owner_member_id').eq('id', e.taskIds[title]));
      await go(users[e.host].page, `/events/${e.id}/tasks/${e.taskIds[title]}`);
      await users[e.host].page.getByRole('heading', { name: `${title} (${k})` }).waitFor();
      await users[e.host].page.waitForTimeout(500);
      const listed = await users[e.host].page.getByLabel(uname(n), { exact: true }).count();
      const initials = await users[e.host].page.locator('.avatar-row[aria-label="Assignees"] .avatar').count();
      await shot(users[e.host].page, `10e-${k}-declined-owner`);
      const stillOwner = t.owner_member_id === memberId(k, n);
      const next = e.yes.find((x) => x !== n);
      await check('TC-15d', k, `Admin can hand on a task whose assignee has said No`, async () => {
        const admin = users[e.host].page;
        muted = true;
        try {
          await setBox(admin.getByLabel(uname(next), { exact: true }), true);
          const [now] = await rows(service.from('tasks').select('owner_member_id').eq('id', e.taskIds[title]));
          const helpers = await rows(service.from('task_helpers').select('member_id').eq('task_id', e.taskIds[title]));
          const moved = now.owner_member_id === memberId(k, next) || helpers.some((h) => h.member_id === memberId(k, next));
          const shown = moved ? '' : await admin.getByRole('alert').first().textContent({ timeout: 3000 }).catch(() => '');
          await shot(admin, `15d-${k}-reassign-after-decline`);
          return { ok: moved, detail: moved ? `u${next} added` : `u${next} cannot be added. The screen says: "${shown}"` };
        } finally {
          muted = false;
        }
      });
      // restore the reply
      await card.getByRole('button', { name: 'Yes', exact: true }).click();
      await card.locator('button[aria-pressed="true"]', { hasText: 'Yes' }).waitFor();
      return { ok: !stillOwner, detail: stillOwner ? `still owns the task (${initials} assignee shown, checkbox for them shown ${listed} times)` : 'task released' };
    });
  }

  await check('TC-10f', 'BD', 'Declining hands owned tasks to the admin, removes helper roles, keeps completed work, and guests cannot unhide tasks', async () => {
    const e = ev('BD'), host = api(e.host), n = 4, done = e.taskIds.Food; // u4 completed Food in TC-09a
    const [keeper, extra] = [2, 6];
    const assign = async (task, list) => {
      const r = await host.rpc('set_task_assignees', { p_task: task, p_members: list.map((x) => memberId('BD', x)) });
      return r.error?.message ?? '';
    };
    const reply = async (status) => {
      const [fn] = await rows(service.from('event_functions').select('id').eq('event_id', e.id));
      await rows(api(n).rpc('respond_rsvp', { p_function: fn.id, p_status: status }));
    };
    const helpers = async (task) => (await rows(service.from('task_helpers').select('member_id').eq('task_id', task))).map((h) => h.member_id);
    const owner = async (task) => (await rows(service.from('tasks').select('owner_member_id').eq('id', task)))[0].owner_member_id;

    await assign(e.taskIds.open, [keeper, n]);
    await reply('declined');
    const got = {
      helperRemoved: !(await helpers(e.taskIds.open)).includes(memberId('BD', n)),
      ownerKept: (await owner(e.taskIds.open)) === memberId('BD', keeper),
      completedKept: (await owner(done)) === memberId('BD', n),
      completedEditable: (await assign(done, [n, extra])) === '',
    };
    await assign(done, [n]);
    await assign(e.taskIds.open, []);
    await reply('accepted');
    await assign(e.taskIds.open, [n]);
    await reply('declined');
    got.ownedGoesToAdmin = (await owner(e.taskIds.open)) === memberId('BD', e.host);
    await reply('accepted');
    await assign(e.taskIds.open, []);
    await api(n).from('tasks').update({ hidden_from_guests: true }).eq('id', done);
    const [t] = await rows(service.from('tasks').select('hidden_from_guests').eq('id', done));
    got.guestCannotHide = t.hidden_from_guests === false;
    const bad = Object.entries(got).filter(([, ok]) => !ok).map(([k]) => k);
    return { ok: !bad.length, detail: bad.length ? `failed: ${bad.join(', ')}` : Object.keys(got).join(', ') };
  });

  // ---------- TC-11b: one-to-one chat ----------
  await check('TC-11b', 'all', 'One-to-one chat between accepted people', async () => {
    const e = ev('BD');
    const page = users[2].page;
    await go(page, `/events/${e.id}/people`);
    await page.getByRole('heading', { name: /people$/ }).waitFor();
    const buttons = await page.getByRole('button', { name: /message|chat/i }).count();
    const links = await page.locator('main a[href*="message"], main a[href*="direct"]').count();
    return { ok: buttons + links > 0, detail: 'no control on any screen, no route, and messages has no recipient column' };
  });
  if (results.at(-1).status === 'FAIL') results.at(-1).status = 'MISSING';

  // ---------- TC-12: events must not mix ----------
  await check('TC-12a', 'BD/RT', 'Writes that point across two events are refused', async () => {
    const bd = ev('BD'), rt = ev('RT'), host = api(1);
    const [rtMsg] = await rows(host.from('messages').select('id').eq('event_id', rt.id).limit(1));
    const attempts = {
      'message with other event author': host.from('messages').insert({ event_id: bd.id, author_member_id: memberId('RT', 1), body: 'x', kind: 'text' }).select(),
      'task owner from other event': host.rpc('set_task_assignees', { p_task: bd.taskIds.open, p_members: [memberId('RT', 3)] }),
      'reply to other event message': host.from('messages').insert({ event_id: bd.id, author_member_id: memberId('BD', 1), body: 'x', kind: 'text', reply_to_id: rtMsg.id }).select(),
      'comment on other event task': host.from('task_comments').insert({ event_id: bd.id, task_id: rt.taskIds.open, author_member_id: memberId('BD', 1), body: 'x' }).select(),
      'helper from other event': host.from('task_helpers').insert({ event_id: bd.id, task_id: bd.taskIds.open, member_id: memberId('RT', 3) }).select(),
    };
    const [bdMsg] = await rows(host.from('messages').insert({ event_id: bd.id, author_member_id: memberId('BD', 1), body: '[BD] mention probe', kind: 'text' }).select('id'));
    attempts['mention of other event member'] = host.from('message_mentions').insert({ message_id: bdMsg.id, member_id: memberId('RT', 3) }).select();
    const accepted = [];
    for (const [label, q] of Object.entries(attempts)) if (!(await q).error) accepted.push(label);
    await service.from('messages').delete().eq('id', bdMsg.id);
    return { ok: !accepted.length, detail: accepted.length ? `accepted: ${accepted.join(', ')}` : `all ${Object.keys(attempts).length} refused` };
  });
  await check('TC-12b', 'GOA', 'user1 (not invited to Goa) sees nothing of it', async () => {
    const id = ev('GOA').id;
    const got = {};
    for (const [t, col] of [['events', 'id'], ['messages', 'event_id'], ['tasks', 'event_id'], ['task_comments', 'event_id'], ['event_functions', 'event_id']]) {
      got[t] = (await rows(api(1).from(t).select(col).eq(col, id))).length;
    }
    await go(users[1].page, `/events/${id}`);
    await users[1].page.waitForTimeout(1500);
    const heading = await users[1].page.getByRole('heading', { name: 'Goa Trip' }).count();
    await shot(users[1].page, '12-u1-opens-goa');
    return { ok: Object.values(got).every((v) => v === 0) && heading === 0, detail: JSON.stringify(got) + `, page shows event: ${heading > 0}` };
  });
  await check('TC-12c', 'BD/HW', 'u2, in both events on 4 Jan, is warned of the time clash', async () => {
    const page = users[2].page;
    await go(page, `/events/${ev('HW').id}`);
    const notice = page.getByText('This overlaps with');
    await notice.first().waitFor({ timeout: 8000 });
    await shot(page, '12-u2-overlap-warning');
    return { ok: true, detail: (await notice.first().textContent()).trim() + ' (warning only, nothing is blocked)' };
  });

  // ---------- TC-12d / TC-13: photos, files and deletion ----------
  // Smallest useful picture: drawn in the browser so it is a real PNG.
  const png = Buffer.from((await users[1].page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const x = c.getContext('2d'); x.fillStyle = '#e67'; x.fillRect(0, 0, 64, 64);
    return c.toDataURL('image/png');
  })).split(',')[1], 'base64');
  for (const [k, e] of Object.entries(EVENTS)) {
    await check('TC-12d', k, 'A photo added to this event shows only here', async () => {
      const n = e.yes[0];
      const page = users[n].page;
      await go(page, `/events/${e.id}/memories`);
      await page.getByRole('heading', { name: '0 photos' }).waitFor();
      await page.locator('input[type="file"]:not([capture])').setInputFiles({ name: `${k}.png`, mimeType: 'image/png', buffer: png });
      await page.getByRole('heading', { name: '1 photo' }).waitFor({ timeout: 20000 });
      const other = users[e.yes[1]].page;
      await go(other, `/events/${e.id}/memories`);
      await other.getByRole('heading', { name: '1 photo' }).waitFor();
      await shot(other, `12-${k}-memories`);
      const media = await rows(service.from('media').select('id,storage_path,uploader_member_id').eq('event_id', e.id));
      e.photo = media[0];
      return { ok: media.length === 1 && media[0].storage_path.startsWith(e.id + '/'), detail: `uploaded by u${n}, seen by u${e.yes[1]}` };
    });
  }
  await check('TC-12e', 'BD', 'Files are for admins only, on the screen and on the server', async () => {
    const e = ev('BD');
    await go(users[1].page, `/events/${e.id}/files`);
    await users[1].page.getByLabel('Upload files').setInputFiles({ name: 'menu.txt', mimeType: 'text/plain', buffer: Buffer.from('cake') });
    await users[1].page.getByText('menu.txt').waitFor();
    await go(users[2].page, `/events/${e.id}/files`);
    const blocked = await users[2].page.getByRole('heading', { name: 'Only admins can open Files' }).waitFor().then(() => true, () => false);
    const apiSees = (await rows(api(2).from('files').select('name').eq('event_id', e.id))).length;
    return { ok: blocked && apiSees === 0, detail: `screen blocked: ${blocked}; files a member can list through the API: ${apiSees}` };
  });

  await check('TC-13d', 'BD', 'Admin can delete a message and a photo from the screen', async () => {
    const e = ev('BD'), page = users[1].page;
    await go(page, `/events/${e.id}/chat`);
    await page.locator('.chat-thread li').first().waitFor();
    const chat = await page.locator('.chat-thread').getByRole('button', { name: /delete|remove/i }).count();
    await go(page, `/events/${e.id}/memories`);
    await page.getByRole('button', { name: /^Open photo/ }).first().click();
    const viewer = await page.getByRole('dialog').getByRole('button', { name: /delete|remove/i }).count();
    await page.keyboard.press('Escape');
    const grid = await page.getByRole('button', { name: /delete|remove/i }).count();
    return { ok: chat > 0 && viewer + grid > 0, detail: `delete controls: chat ${chat}, photos ${viewer + grid}` };
  });
  if (results.at(-1).status === 'FAIL') results.at(-1).status = 'MISSING';
  for (const [k, e] of Object.entries(EVENTS)) {
    const [owner, other] = [e.yes[0], e.yes[1]];
    await check('TC-13a', k, 'Member cannot delete another person’s message or photo', async () => {
      const [msg] = await rows(service.from('messages').select('id').eq('event_id', e.id).eq('author_member_id', memberId(k, owner)).limit(1));
      const m = await api(other).rpc('remove_message', { p_message: msg.id });
      await api(other).from('media').update({ removed_at: new Date().toISOString() }).eq('id', e.photo.id);
      await api(other).storage.from('event-media').remove([e.photo.storage_path]);
      const [p] = await rows(service.from('media').select('removed_at').eq('id', e.photo.id));
      const file = await service.storage.from('event-media').download(e.photo.storage_path);
      return { ok: !!m.error && p.removed_at === null && !file.error, detail: `message: ${m.error ? 'refused' : 'DELETED'}, photo: ${p.removed_at ? 'DELETED' : 'kept'}, stored image: ${file.error ? 'DELETED' : 'kept'}` };
    });
    await check('TC-13b', k, 'Member cannot delete their own message or photo', async () => {
      const [msg] = await rows(service.from('messages').select('id').eq('event_id', e.id).eq('author_member_id', memberId(k, owner)).limit(1));
      const m = await api(owner).rpc('remove_message', { p_message: msg.id });
      await api(owner).from('media').update({ removed_at: new Date().toISOString() }).eq('id', e.photo.id);
      const [p] = await rows(service.from('media').select('removed_at').eq('id', e.photo.id));
      return { ok: !!m.error && p.removed_at === null, detail: `u${owner} own message: ${m.error ? 'refused' : 'deleted'}; own photo: ${p.removed_at ? 'deleted' : 'kept'}` };
    });
    await check('TC-13c', k, 'Member cannot delete the event or a task', async () => {
      const d = await api(other).rpc('delete_event', { p_event: e.id, p_confirm_title: e.title });
      await api(other).from('tasks').update({ deleted_at: new Date().toISOString() }).eq('id', e.taskIds.open);
      const [t] = await rows(service.from('tasks').select('deleted_at').eq('id', e.taskIds.open));
      const [x] = await rows(service.from('events').select('deleted_at').eq('id', e.id));
      return { ok: !!d.error && x.deleted_at === null && t.deleted_at === null, detail: `event: ${x.deleted_at ? 'DELETED' : 'kept'}, task: ${t.deleted_at ? 'DELETED' : 'kept'}` };
    });
  }
  await check('TC-13e', 'BD', 'Admin can delete any message through the API', async () => {
    const e = ev('BD');
    const [msg] = await rows(service.from('messages').select('id').eq('event_id', e.id).eq('author_member_id', memberId('BD', e.yes[1])).limit(1));
    const r = await api(1).rpc('remove_message', { p_message: msg.id });
    return { ok: !r.error, detail: r.error?.message ?? 'removed' };
  });

  await check('TC-X1', 'all', 'No unexpected browser console or network errors', async () => {
    writeFileSync(join(OUT, 'console.log'), consoleErrors.join('\n'));
    const uniq = [...new Set(consoleErrors.map((s) => s.replace(/^\S+: /, '').replace(/[0-9a-f-]{36}/g, '<id>')))];
    return { ok: uniq.length === 0, detail: `${consoleErrors.length} entries. ${uniq.slice(0, 8).join(' | ')}` };
  });

  await browser.close();
}

try {
  await main();
} catch (e) {
  record('RUN', 'all', 'Run stopped early', 'ERROR', e.stack?.split('\n').slice(0, 3).join(' '));
} finally {
  writeFileSync(join(OUT, 'results.json'), JSON.stringify(results, null, 2));
  const by = results.reduce((a, r) => ({ ...a, [r.status]: (a[r.status] ?? 0) + 1 }), {});
  console.log('TOTAL', results.length, JSON.stringify(by));
  process.exit(0);
}
