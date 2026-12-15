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
    ['GET', '/admin/types'], ['GET', '/admin/engineers'], ['GET', '/admin/shifts/1'], ['POST', '/admin/news'], ['DELETE', '/admin/playlists/1'], ['GET', '/admin/stats'],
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

test('a fresh database starts with the archive that used to be hard-coded', async () => {
  const { body } = await (await visitor())('GET', '/archive');
  assert.deepEqual(body.playlists.map((p) => p.title), ['Studio Fall 2026', 'Studio Spring 2026', 'JanPlan 2026']);
  assert.deepEqual(body.news.map((n) => n.date), ['2026-10-22', '2025-02-14']);
});

test('staff add, edit and delete news and playlists, and the Archive page shows them', async () => {
  const call = await admin();
  const story = {
    title: 'Studio opens late', source: 'Colby Echo', author: 'A. Writer', date: '2030-01-01',
    link: 'https://colbyecho.news/x', summary: 'The studio is open late now.',
  };
  assert.equal((await call('POST', '/admin/news', { ...story, link: 'javascript:alert(1)' })).body.error, 'The link must start with https://');
  assert.equal((await call('POST', '/admin/news', { ...story, date: 'Jan 1' })).body.error, 'Pick a date');
  assert.equal((await call('POST', '/admin/news', { ...story, summary: ' ' })).body.error, 'Please enter a summary');
  const { body: { id: newsId } } = await call('POST', '/admin/news', story);
  assert.equal((await call('GET', '/archive')).body.news[0].title, 'Studio opens late'); // newest date first

  // a Samply share link is enough: the player link is made from it
  const share = 'https://samply.app/p/AbC123xyz?si=abc';
  assert.equal((await call('POST', '/admin/playlists', { title: 'X', link: 'http://samply.app/p/1' })).body.error, 'The link must start with https://');
  assert.equal((await call('POST', '/admin/playlists', { title: 'X', link: share, embed: 'javascript:x' })).body.error, 'The player link must start with https://');
  const { body: { id: playlistId } } = await call('POST', '/admin/playlists', { title: 'Winter 2027', link: share });
  const top = (await call('GET', '/archive')).body.playlists[0];
  assert.deepEqual([top.title, top.embed, top.link], ['Winter 2027', 'https://samply.app/embed/AbC123xyz', share]);

  assert.equal((await call('PUT', `/admin/playlists/${playlistId}`, { title: 'Winter 2027 (edited)', link: share })).status, 200);
  assert.equal((await call('GET', '/archive')).body.playlists[0].title, 'Winter 2027 (edited)');

  assert.equal((await call('DELETE', `/admin/news/${newsId}`)).status, 200);
  assert.equal((await call('DELETE', `/admin/playlists/${playlistId}`)).status, 200);
  const after = (await call('GET', '/archive')).body;
  assert.equal(after.news.length, 2);
  assert.equal(after.playlists.length, 3);
});

test('the overview adds up booked hours, students and schedule use for a date range', async () => {
  const call = await admin();
  const book = (start_time, name, email, length) =>
    call('POST', '/admin/sessions', { start_time, name, email, to_accomplish: 'x', music_major: 'minor', length });
  assert.equal((await book('2031-03-03T10:00', 'Ana', 'ana@colby.edu', '2')).status, 201); // Monday
  assert.equal((await book('2031-03-05T10:00', 'Ana', 'ANA@colby.edu', '3')).status, 201); // Wednesday, same student
  assert.equal((await book('2031-03-12T03:00', 'Ben', 'ben@colby.edu', '')).status, 201);   // no length, no shift at 3 am: 1 hour
  assert.equal((await book('2031-04-20T10:00', 'Out', 'out@colby.edu', '1')).status, 201);  // outside the range

  const march = async () => (await call('GET', '/admin/stats?from=2031-03-01&to=2031-03-31')).body;
  const s = await march();
  assert.deepEqual(s.totals, { sessions: 3, hours: 6, students: 2, returning: 1, offeredHours: 0 }); // cutoff is before March 2031
  assert.deepEqual(s.topStudents[0], { email: 'ana@colby.edu', name: 'Ana', sessions: 2, hours: 5 });
  assert.equal(s.byWeekday[1].hours, 2);
  assert.equal(s.byWeekday[3].hours, 4);
  assert.deepEqual(s.byWeek.map((w) => w.week), ['2031-02-24', '2031-03-03', '2031-03-10', '2031-03-17', '2031-03-24', '2031-03-31']);
  assert.deepEqual([s.byWeek[1].hours, s.byWeek[1].sessions, s.byWeek[2].hours], [5, 2, 1]);
  assert.deepEqual(s.byMajor, [{ major: 'minor', students: 2, hours: 6 }]);

  // with bookings open through March, every shift on every day of March is on offer
  const shifts = (await call('GET', '/admin/shifts')).body;
  const weekdayHours = [0, 1, 2, 3, 4, 5, 6].map((d) => shifts.filter((x) => x.day === d).reduce((n, x) => n + x.length, 0));
  let offered = 0;
  for (let day = 1; day <= 31; day++) offered += weekdayHours[new Date(Date.UTC(2031, 2, day)).getUTCDay()];
  await call('PUT', '/admin/last-day', { lastDay: '2031-12-31' });
  assert.equal((await march()).totals.offeredHours, offered);
  await call('PUT', '/admin/last-day', { lastDay: daysFromNow(60) });

  assert.equal((await call('GET', '/admin/stats?from=2031-03-31&to=2031-03-01')).status, 400);
  assert.equal((await call('GET', '/admin/stats?from=March&to=2031-03-01')).status, 400);
  assert.equal((await call('GET', '/admin/stats?from=2020-01-01&to=2031-03-01')).status, 400); // too long
});

test('page visits are counted per day and page, and only for public pages', async () => {
  const call = await admin();
  assert.equal((await call('POST', '/visits', { path: '/archive', first: true })).status, 204);
  assert.equal((await call('POST', '/visits', { path: '/archive', first: false })).status, 204);
  assert.equal((await call('POST', '/visits', { path: '/about', first: 'yes' })).status, 204); // only true counts as a visit
  assert.equal((await call('POST', '/visits', { path: '/admin' })).status, 400);
  assert.equal((await call('POST', '/visits', { path: '/x'.repeat(500) })).status, 400);

  const today = daysFromNow(0);
  const { traffic } = (await call('GET', `/admin/stats?from=${today}&to=${today}`)).body;
  assert.deepEqual(traffic, { views: 3, visits: 1, byPage: [{ path: '/archive', views: 2 }, { path: '/about', views: 1 }] });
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
