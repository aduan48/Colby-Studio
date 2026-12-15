/**
 * API tests: starts the real server on a throwaway database and checks the rules
 * the browser tests don't reach (auth on every admin route, input validation, the booking cutoff).
 * Run with `npm test` in server/. No email is sent (NODE_ENV=test) and bookings.db is never touched.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const dir = mkdtempSync(path.join(tmpdir(), 'studio-api-test-'));
const PORT = 3300 + Math.floor(Math.random() * 600);
const BASE = `http://127.0.0.1:${PORT}/api`;
let server;

before(async () => {
  server = spawn('node', ['index.js'], {
    cwd: new URL('..', import.meta.url),
    env: {
      ...process.env,
      NODE_ENV: 'test', HOST: '127.0.0.1', PORT: String(PORT), DB_PATH: path.join(dir, 'test.db'),
      SITE_PASSWORD: 'site', ADMIN_PASSWORD: 'admin',
      // blank, so a developer's server/.env can't fill in real Gmail / Google Sheets settings
      GMAIL_USER: '', GMAIL_APP_PASSWORD: '', GOOGLE_SCRIPT_URL: '',
      STUDIO_EMAIL: 'studio@example.com', SECRETARY_EMAIL: '',
    },
    stdio: 'inherit',
  });
  for (let i = 0; i < 50; i++) {
    try { await fetch(`${BASE}/unlock`); return; } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  throw new Error('API did not start');
});

after(() => {
  server?.kill();
  rmSync(dir, { recursive: true, force: true });
});

/** A tiny client that keeps cookies, like a browser */
function client() {
  const cookies = new Map();
  return async (method, url, body) => {
    const res = await fetch(BASE + url, {
      method,
      headers: { 'Content-Type': 'application/json', Cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join('; ') },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const [k, v] = pair.split('=');
      cookies.set(k, v);
    }
    return { status: res.status, body: await res.json().catch(() => null) };
  };
}

async function visitor() {
  const call = client();
  await call('POST', '/unlock', { password: 'site' });
  return call;
}

async function admin() {
  const call = await visitor();
  assert.equal((await call('POST', '/admin/auth/login', { password: 'admin' })).status, 200);
  return call;
}

/** A date N days from today, YYYY-MM-DD in the studio's timezone */
const daysFromNow = (n) =>
  new Date(Date.now() + n * 864e5).toLocaleDateString('sv-SE', { timeZone: 'America/New_York' });

/** The first date at least `min` days out that falls on `weekday` (0 = Sun … 6 = Sat) */
function nextWeekday(min, weekday) {
  for (let n = min; ; n++) {
    const date = daysFromNow(n);
    if (new Date(`${date}T12:00`).getDay() === weekday) return date;
  }
}

test('a fresh database starts with the old schedule, bios and cutoff', async () => {
  const call = await admin();
  const engineers = (await call('GET', '/admin/engineers')).body;
  assert.equal(engineers.length, 7);
  assert.equal(engineers[0].name, 'Rafi Aronson'); // About page order
  assert.equal((await call('GET', '/admin/shifts')).body.length, 7);
  assert.deepEqual((await call('GET', '/availability/last-day')).body, { lastDay: '2026-12-12' });
});

test('every admin route needs an admin session', async () => {
  const call = await visitor(); // past the site lock, but not signed in
  for (const [method, url] of [
    ['GET', '/admin/types'], ['GET', '/admin/engineers'], ['GET', '/admin/shifts/1'],
    ['POST', '/admin/shifts'], ['PUT', '/admin/engineers/1'], ['DELETE', '/admin/sessions/1'],
    ['PUT', '/admin/last-day'],
  ]) {
    assert.equal((await call(method, url, {})).status, 401, `${method} ${url}`);
  }
});

test('unknown admin types are refused', async () => {
  const call = await admin();
  assert.equal((await call('GET', '/admin/sqlite_master')).status, 404);
  assert.equal((await call('POST', '/admin/settings', { key: 'x' })).status, 404);
});

test('the About page list never exposes emails, and skips engineers without a bio', async () => {
  const call = await visitor();
  const list = (await call('GET', '/engineers')).body;
  assert.equal(list.length, 6); // Alex Duan has no bio
  for (const e of list) assert.deepEqual(Object.keys(e).sort(), ['bio', 'id', 'name', 'year']);
});

test('engineer input is validated', async () => {
  const call = await admin();
  assert.equal((await call('POST', '/admin/engineers', { name: '', email: 'a@b.co' })).body.error, 'Please enter a name');
  assert.equal((await call('POST', '/admin/engineers', { name: 'A', email: 'nope' })).body.error, 'Please enter a valid email');
  const { status, body } = await call('POST', '/admin/engineers', { name: 'A', email: 'a@b.co', year: '20290', bio: 'x'.repeat(5000) });
  assert.equal(status, 201);
  const saved = (await call('GET', `/admin/engineers/${body.id}`)).body;
  assert.equal(saved.year, '2029'); // capped
  assert.equal(saved.bio.length, 3000);
});

test('shift input is validated', async () => {
  const call = await admin();
  const { body: { id } } = await call('POST', '/admin/engineers', { name: 'Shift Tester', email: 's@b.co' });
  const shift = { engineer_id: id, day: 6, start_hour: 9, length: 2 };
  const error = async (over) => (await call('POST', '/admin/shifts', { ...shift, ...over })).body.error;

  assert.equal(await error({ engineer_id: '' }), 'Pick an engineer');
  assert.equal(await error({ engineer_id: 99999 }), 'That engineer no longer exists');
  assert.equal(await error({ day: 7 }), 'Pick a day');
  assert.equal(await error({ day: null }), 'Pick a day'); // null is not Sunday
  assert.equal(await error({ day: '' }), 'Pick a day');
  assert.equal(await error({ start_hour: 24 }), 'Start hour must be 0–23');
  assert.equal(await error({ start_hour: 1.5 }), 'Start hour must be 0–23');
  assert.equal(await error({ start_hour: 22, length: 3 }), 'Shift must end by midnight');
  assert.equal(await error({ length: 0 }), 'Shift must end by midnight');

  assert.equal((await call('POST', '/admin/shifts', { ...shift, day: '6', start_hour: '9' })).status, 201); // form values are strings
  assert.equal((await call('POST', '/admin/shifts', shift)).status, 409); // same day and hour
});

test('a new shift becomes a bookable slot, and goes away with its engineer', async () => {
  const call = await admin();
  const { body: { id } } = await call('POST', '/admin/engineers', { name: 'Slot Tester', email: 't@b.co' });
  await call('POST', '/admin/shifts', { engineer_id: id, day: 6, start_hour: 7, length: 1 });

  const date = nextWeekday(14, 6); // a Saturday about two weeks out
  const slots = async () => (await call('GET', `/availability?date=${date}`)).body;

  assert.ok((await slots()).some((s) => s.start === `${date}T07:00` && s.manager === 'Slot Tester'));
  assert.equal((await call('DELETE', `/admin/engineers/${id}`)).status, 200);
  assert.ok(!(await slots()).some((s) => s.manager === 'Slot Tester'));
});

test('students cannot book past the cutoff; staff move it on the admin page', async () => {
  const call = await admin();
  const date = nextWeekday(8, 5); // Rafi's seeded Friday 3 pm shift
  const booking = { start: `${date}T15:00`, name: 'Student', email: 's@colby.edu', toAccomplish: 'Demo' };

  await call('PUT', '/admin/last-day', { lastDay: daysFromNow(1) });
  assert.deepEqual(await call('POST', '/bookings', booking), { status: 400, body: { error: 'Bookings are closed for that date' } });

  assert.equal((await call('PUT', '/admin/last-day', { lastDay: 'next week' })).status, 400);
  await call('PUT', '/admin/last-day', { lastDay: daysFromNow(60) });
  assert.equal((await call('POST', '/bookings', booking)).status, 201);
  assert.equal((await call('POST', '/bookings', booking)).status, 409);
});

test('staff bookings are validated, and can be off-schedule but never double-booked', async () => {
  const call = await admin();
  const b = { start_time: '2030-01-05T09:30', name: 'Walk-in', email: 'w@colby.edu', to_accomplish: 'Mix' };

  assert.equal((await call('POST', '/admin/sessions', { ...b, start_time: '2030-01-05' })).body.error, 'Pick a date and time');
  assert.equal((await call('POST', '/admin/sessions', { ...b, email: 'x' })).body.error, 'Please enter a valid email');
  assert.equal((await call('POST', '/admin/sessions', { ...b, to_accomplish: ' ' })).body.error, 'Please describe what you want to accomplish');

  const { status, body: { id } } = await call('POST', '/admin/sessions', { ...b, music_major: 'hacker' });
  assert.equal(status, 201);
  assert.equal((await call('GET', `/admin/sessions/${id}`)).body.music_major, 'undecided');
  assert.equal((await call('POST', '/admin/sessions', b)).status, 409);

  assert.equal((await call('PUT', `/admin/sessions/${id}`, { ...b, name: 'Edited' })).status, 200);
  assert.equal((await call('GET', `/admin/sessions/${id}`)).body.name, 'Edited');
  assert.equal((await call('PUT', '/admin/sessions/999999', b)).status, 404);
});

test('live-recording requests reject a bad start time or duration', async () => {
  const call = await visitor();
  const r = {
    request_date: daysFromNow(7), start_time: '19:00', duration: '2',
    name: 'Ensemble', email: 'e@colby.edu', group: 'Band', toAccomplish: 'Record the concert',
  };
  assert.equal((await call('POST', '/eventbookings', { ...r, start_time: '<a href=x>hi</a>' })).status, 400);
  assert.equal((await call('POST', '/eventbookings', { ...r, duration: '<b>' })).status, 400);
  assert.equal((await call('POST', '/eventbookings', { ...r, duration: '0' })).status, 400);
  assert.equal((await call('POST', '/eventbookings', r)).status, 201);
});

test('the contact form sends even with no secretary address set', async () => {
  const call = await visitor();
  assert.equal((await call('POST', '/contact', { name: 'A', email: 'a@colby.edu', message: 'Hi' })).status, 201);
});

// keep last: it uses up this IP's allowance for the email forms
test('the email forms stop one IP after 20 submissions an hour', async () => {
  const call = await visitor();
  let status;
  for (let i = 0; i < 25 && status !== 429; i++) {
    status = (await call('POST', '/contact', { name: 'A', email: 'a@colby.edu', message: 'Hi' })).status;
  }
  assert.equal(status, 429);
  assert.equal((await call('POST', '/eventbookings', {})).status, 429); // the limit covers both forms
});
