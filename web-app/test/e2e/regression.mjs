// One command for the whole regression: builds a fresh local Supabase stack from ../../../supabase,
// serves the web app against it, runs run-test-plan.mjs, and compares the result with known-failures.json.
//
//   npm test                 run the regression (leaves the Supabase containers running)
//   npm run test:stop        run it, then stop the containers
//
// Exit code: 0 no new failures, 1 new failures or errors, 2 the run could not be set up.
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const webApp = join(here, '..', '..');
const repo = join(webApp, '..');
const out = join(here, 'qa-out');
const stack = join(here, '.stack'); // generated, not committed
const PORT = Number(process.env.QA_PORT ?? 5174);
const APP = `http://localhost:${PORT}`;
const API = 'http://127.0.0.1:54321';

class SetupError extends Error {}

function run(command, args, options = {}) {
  const r = spawnSync(command, args, { encoding: 'utf8', shell: process.platform === 'win32', ...options });
  if (r.status !== 0) throw new SetupError(`${command} ${args.join(' ')} failed:\n${(r.stderr || r.stdout || '').slice(-2000)}`);
  return r.stdout;
}
const supabase = (...args) => run('npx', ['supabase', ...args, '--workdir', '.stack'], { cwd: here });

const portFree = (port) => new Promise((done) => {
  const s = createServer().once('error', () => done(false)).once('listening', () => s.close(() => done(true)));
  s.listen(port, 'localhost');
});

/** A copy of supabase/ that cannot call any hosted project, with local test settings. */
function buildStack() {
  mkdirSync(join(stack, 'supabase'), { recursive: true });
  const target = join(stack, 'supabase', 'migrations');
  rmSync(target, { recursive: true, force: true });
  cpSync(join(repo, 'supabase', 'migrations'), target, { recursive: true });
  for (const file of readdirSync(target)) {
    const path = join(target, file);
    const sql = readFileSync(path, 'utf8');
    const safe = sql.replace(/https:\/\/[a-z0-9]+\.supabase\.co/g, 'http://127.0.0.1:9');
    if (safe !== sql) writeFileSync(path, safe);
  }
  const config = ['config.jsonc', 'config.toml'].map((f) => join(stack, 'supabase', f));
  config.forEach((f) => rmSync(f, { force: true }));
  supabase('init');
  const path = config.find(existsSync);
  const json = path.endsWith('.jsonc');
  let text = readFileSync(path, 'utf8');
  const sep = json ? ':' : ' =';
  const key = (name) => (json ? `"${name}"` : name);
  /** Sets the first `name` after `section` to value; fails loudly if the CLI's config layout changes. */
  const set = (section, name, value) => {
    const start = section ? text.search(new RegExp(json ? `\\n\\s*"${section}": \\{` : `\\n\\[${section.replace('.', '\\.')}\\]`)) : 0;
    const re = new RegExp(`\\n(\\s*)${key(name)}\\s*${json ? ':' : '='}\\s*[^\\n]*?(,?)(?=\\r?\\n)`);
    const found = start >= 0 && re.exec(text.slice(start));
    if (!found) throw new SetupError(`Setting ${section}.${name} not found in ${path}`);
    const line = `\n${found[1]}${key(name)}${json ? ':' : ' ='} ${value}${found[2]}`;
    text = text.slice(0, start) + text.slice(start).replace(found[0], () => line);
  };
  set('', 'project_id', '"evently-qa"');
  set('auth', 'site_url', `"${APP}"`);
  set('auth', 'additional_redirect_urls', `["${APP}/**"]`);
  set(json ? 'email' : 'auth.email', 'enable_confirmations', 'true');
  for (const limit of ['email_sent', 'token_refresh', 'sign_in_sign_ups', 'token_verifications']) {
    set(json ? 'rate_limit' : 'auth.rate_limit', limit, '5000');
  }
  for (const off of ['studio', 'edge_runtime', 'analytics']) {
    // the last top-level block with this name (storage has a nested "analytics" block too)
    const marker = json ? `\n  "${off}": {` : `\n[${off}]`;
    const at = text.lastIndexOf(marker);
    if (at < 0) continue;
    text = text.slice(0, at) + text.slice(at).replace(json ? /"enabled": true/ : /enabled = true/, json ? '"enabled": false' : 'enabled = false');
  }
  writeFileSync(path, text);
}

function compare() {
  const results = JSON.parse(readFileSync(join(out, 'results.json'), 'utf8'));
  const known = JSON.parse(readFileSync(join(here, 'known-failures.json'), 'utf8'));
  const id = (r) => `${r.id} ${r.scope}`;
  const bad = (r) => ['FAIL', 'MISSING', 'ERROR'].includes(r.status);
  const expected = new Map(known.flatMap((k) => k.scopes.map((s) => [`${k.id} ${s}`, k])));
  const ran = new Set(results.map(id));
  const groups = {
    'New failures': results.filter((r) => bad(r) && (r.status === 'ERROR' || !expected.has(id(r)))),
    'Did not run': [...expected.keys()].filter((k) => !ran.has(k)).map((k) => ({ id: k, scope: '', status: 'NOT RUN', title: '', detail: '' })),
    'Fixed (remove from known-failures.json)': results.filter((r) => r.status === 'PASS' && expected.has(id(r))),
    'Known failures': results.filter((r) => bad(r) && r.status !== 'ERROR' && expected.has(id(r))),
  };
  const passed = results.filter((r) => r.status === 'PASS').length;
  const lines = [`# Regression run, ${new Date().toISOString()}`, '',
    `${results.length} checks, ${passed} passed. ` + Object.entries(groups).map(([n, l]) => `${n.replace(/ \(.*/, '')}: ${l.length}`).join('. ') + '.', ''];
  for (const [name, list] of Object.entries(groups)) {
    if (!list.length) continue;
    lines.push(`## ${name}`, '', ...list.map((r) => `- ${r.status} ${r.id} ${r.scope}: ${r.title}${r.detail ? ` (${r.detail})` : ''}`), '');
  }
  writeFileSync(join(out, 'summary.md'), lines.join('\n'));
  console.log('\n' + lines.join('\n'));
  return groups['New failures'].length || groups['Did not run'].length ? 1 : 0;
}

let vite;
let code = 2;
try {
  if (spawnSync('docker', ['info'], { stdio: 'ignore' }).status !== 0) throw new SetupError('Docker is not running. Start Docker Desktop and try again.');
  if (!(await portFree(PORT))) throw new SetupError(`Port ${PORT} is in use. Stop that program or set QA_PORT to another port.`);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });

  console.log('Building a fresh local database…');
  spawnSync('npx', ['supabase', 'stop', '--no-backup', '--workdir', '.stack'], { cwd: here, stdio: 'ignore', shell: process.platform === 'win32' });
  buildStack();
  supabase('start');
  const env = Object.fromEntries([...supabase('status', '-o', 'env').matchAll(/^([A-Z_]+)="?([^"\r\n]*)"?/gm)].map((m) => [m[1], m[2]]));
  if (!env.ANON_KEY || !env.SERVICE_ROLE_KEY) throw new SetupError('Could not read the local Supabase keys.');

  console.log(`Starting the web app on ${APP}…`);
  // --bypass-lock: a developer's own dev server may be running for the same folder.
  vite = spawn(process.execPath, [join(webApp, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(PORT), '--strictPort', '--bypass-lock'], {
    cwd: webApp, stdio: 'ignore', env: { ...process.env, VITE_SUPABASE_URL: API, VITE_SUPABASE_ANON_KEY: env.ANON_KEY },
  });
  let served = '';
  for (let i = 0; i < 60 && !served; i++) {
    await new Promise((r) => setTimeout(r, 500));
    served = await fetch(`${APP}/src/lib/supabase.ts`).then((r) => r.text(), () => '');
  }
  // Never let the tests reach a hosted project, whatever .env.local says.
  if (!served.includes(API)) throw new SetupError('The test web app is not pointed at the local Supabase stack.');

  console.log('Running the test plan…');
  const test = spawnSync(process.execPath, [join(here, 'run-test-plan.mjs')], {
    stdio: 'inherit', timeout: 20 * 60 * 1000,
    env: { ...process.env, APP_URL: APP, SUPABASE_URL: API, SUPABASE_ANON_KEY: env.ANON_KEY, SUPABASE_SERVICE_KEY: env.SERVICE_ROLE_KEY, QA_MODULES: here, QA_OUT: out },
  });
  if (test.status !== 0 || !existsSync(join(out, 'results.json'))) throw new SetupError('The test run did not finish.');
  code = compare();
} catch (e) {
  console.error(e instanceof SetupError ? e.message : e);
} finally {
  vite?.kill();
  if (process.argv.includes('--stop')) spawnSync('npx', ['supabase', 'stop', '--workdir', '.stack'], { cwd: here, stdio: 'ignore', shell: process.platform === 'win32' });
}
process.exit(code);
