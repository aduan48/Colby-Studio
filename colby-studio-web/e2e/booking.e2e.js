import { test, expect, request } from '@playwright/test';
import { format, addDays, nextSaturday } from 'date-fns';
import { SITE_PASSWORD, ADMIN_PASSWORD } from '../playwright.config.js';

/**
 * The essential path through the site, in a real browser against the real API:
 * unlock the site -> book a studio session -> slot greys out -> admin sees the booking,
 * plus the live-recording request form and the contact form.
 * Emails go to a fake mailer (NODE_ENV=test), so a "sent" status means the email was built and accepted.
 */

const NAME = `E2E Tester ${Date.now()}`;

// The fresh test database starts with the old cutoff date; open bookings for the next 60 days, as staff would
test.beforeAll(async ({ baseURL }) => {
  const admin = await adminRequest(baseURL);
  const res = await admin.put('/api/admin/last-day', { data: { lastDay: format(addDays(new Date(), 60), 'yyyy-MM-dd') } });
  expect(res.ok()).toBeTruthy();
  await admin.dispose();
});

test('API stays locked without the site password', async ({ baseURL }) => {
  const anon = await request.newContext({ baseURL });
  expect((await anon.get('/api/availability?date=2026-12-01')).status()).toBe(401);
  expect((await anon.post('/api/bookings', { data: {} })).status()).toBe(401);
  await anon.dispose();
});

test('unlock, book a session, then find it in admin', async ({ page }) => {
  // 1. Site gate: wrong password is refused, right one lets you in
  await page.goto('/studio-booking');
  await page.getByLabel('Password').fill('wrong');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page.getByRole('alert')).toHaveText('Wrong password');
  await page.getByLabel('Password').fill(SITE_PASSWORD);
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page.getByRole('heading', { name: 'Book a session' })).toBeVisible();

  // 2. Find the first day after today, in the calendar, that has an open slot
  const day = await findBookableDay(page);
  expect(day, 'No bookable day left in the calendar').toBeTruthy();
  await day.button.click();
  await expect(page.getByRole('heading', { name: format(day.date, 'EEEE, MMMM d') })).toBeVisible();

  // 3. Pick a time and fill the form
  const slot = page.locator('.slot:not([disabled])').first();
  const time = (await slot.innerText()).slice(0, 5);
  await slot.click();
  await page.getByLabel('Name').fill(NAME);
  await page.getByLabel('Email').fill('e2e@example.com');
  await page.locator('label.chip', { hasText: 'Minor' }).click();
  await expect(page.getByLabel('Minor')).toBeChecked();
  await page.getByLabel('What would you like to accomplish').fill('Record a demo (e2e test)');
  await page.getByRole('button', { name: `Book ${format(day.date, 'MMM d')} at ${time}` }).click();
  await expect(page.getByText('Booked! Check your email.')).toBeVisible();

  // 4. The slot is now taken: greyed out in the UI, and the API refuses a second booking
  await page.getByRole('button', { name: format(day.date, 'PPPP') }).click();
  await expect(page.locator('.slot', { hasText: time })).toBeDisabled();
  const again = await page.request.post('/api/bookings', {
    data: {
      start: `${format(day.date, 'yyyy-MM-dd')}T${time}`,
      name: 'Someone else', email: 'x@example.com', toAccomplish: 'x',
    },
  });
  expect(again.status()).toBe(409);

  // 5. Admin: wrong password refused, right one shows the booking
  await page.goto('/admin');
  await page.locator('#admin-pw').fill('wrong');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page.getByText('Wrong password')).toBeVisible();
  await page.locator('#admin-pw').fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page.getByText('Booked hours', { exact: true })).toBeVisible(); // admin opens on the Overview
  await page.getByRole('button', { name: 'sessions' }).click();
  const row = page.getByRole('row', { name: new RegExp(NAME) });
  await expect(row).toBeVisible();
  await expect(row).toContainText(`${format(day.date, 'yyyy-MM-dd')}T${time}`);
});

test('request a live recording', async ({ page }) => {
  await unlock(page, '/special-request');
  await expect(page.getByRole('heading', { name: 'Request a live recording' })).toBeVisible();

  // first enabled day after today (the server rejects dates already started)
  let dayButton, date;
  for (const b of await page.locator('.rdp-day_button:not([disabled])').all()) {
    const label = await b.getAttribute('aria-label');
    if (label.startsWith('Today')) continue;
    [dayButton, date] = [b, new Date(label.replace(/(\d+)(st|nd|rd|th)/, '$1'))];
    break;
  }
  if (!dayButton) {
    await page.getByRole('button', { name: 'Go to the Next Month' }).click();
    dayButton = page.locator('.rdp-day_button:not([disabled])').first();
    date = new Date((await dayButton.getAttribute('aria-label')).replace(/(\d+)(st|nd|rd|th)/, '$1'));
  }
  await dayButton.click();

  await page.getByLabel('Start time').fill('19:00');
  await page.getByLabel('Duration (hrs)').fill('2');
  await page.getByLabel('Name').fill('E2E Event Tester');
  await page.getByLabel('Email').fill('e2e@example.com');
  await page.getByLabel('Your Group').fill('E2E Ensemble');
  await page.getByLabel('What would you like to accomplish').fill('Record our concert (e2e test)');

  const sent = page.waitForRequest('**/api/eventbookings');
  await page.getByRole('button', { name: `Request ${format(date, 'MMM d')} at 19:00` }).click();
  expect((await sent).postDataJSON()).toMatchObject({
    request_date: format(date, 'yyyy-MM-dd'),
    start_time: '19:00',
    duration: '2',
    group: 'E2E Ensemble',
  });
  await expect(page.getByText('Request sent! Check your email.')).toBeVisible();
});

test('send the contact form', async ({ page }) => {
  await unlock(page, '/booking');
  const form = page.locator('.contact__form');
  await form.getByLabel('Name').fill('E2E Contact Tester');
  await form.getByLabel('Email').fill('e2e@example.com');
  await form.getByLabel('Your Message').fill('Hello from the e2e test');
  await form.getByRole('button', { name: 'Send Message' }).click();
  await expect(form.getByText('Request sent! Check your email.')).toBeVisible();
});

test('admin manages engineers, shifts and bookings', async ({ page }) => {
  const ENGINEER = `E2E Engineer ${Date.now()}`;
  const saturday = format(nextSaturday(new Date()), 'yyyy-MM-dd'); // the seeded schedule has no Saturday shifts
  const slotsOn = async (date) => (await page.request.get(`/api/availability?date=${date}`)).json();

  await unlock(page, '/admin');
  await page.locator('#admin-pw').fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: 'Enter' }).click();

  // 1. Add an engineer
  await page.getByRole('button', { name: 'engineers' }).click();
  await page.getByRole('button', { name: 'New engineer' }).click();
  await page.getByLabel('Name', { exact: true }).fill(ENGINEER);
  await page.getByLabel('Email', { exact: true }).fill('engineer@example.com');
  await page.getByLabel('Class year').fill('2028');
  await page.getByLabel('About page bio').fill('I record bands (e2e test).');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('row', { name: new RegExp(ENGINEER) })).toBeVisible();

  // ...and the link from admin opens their slide on the About page
  await page.getByRole('row', { name: new RegExp(ENGINEER) }).click();
  const [about] = await Promise.all([
    page.context().waitForEvent('page'),
    page.getByRole('link', { name: /View on the About page/ }).click(),
  ]);
  await expect(about.getByRole('heading', { name: ENGINEER })).toBeVisible();
  await expect(about.getByText('I record bands (e2e test).')).toBeVisible();
  await about.close();

  // 2. Click 10 am on Saturday in the calendar to give them a shift: it shows up on the booking page straight away
  await page.getByRole('button', { name: 'shifts' }).click();
  await page.getByRole('button', { name: 'Add a shift on Saturday at 10 am' }).click();
  await expect(page.getByLabel('Day', { exact: true })).toHaveValue('6');
  await expect(page.getByLabel('Start time')).toHaveValue('10');
  await page.getByLabel('Engineer').selectOption({ label: ENGINEER });
  await page.getByLabel('Length').selectOption({ label: '2 hours' });
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: `${ENGINEER} Saturday 10 am–12 pm` })).toBeVisible();
  expect(await slotsOn(saturday)).toContainEqual(expect.objectContaining({ start: `${saturday}T10:00`, manager: ENGINEER }));

  // 3. A second shift at the same time is refused
  await page.getByRole('button', { name: 'New shift' }).click();
  await page.getByLabel('Engineer').selectOption({ label: ENGINEER });
  await page.getByLabel('Day', { exact: true }).selectOption({ label: 'Saturday' });
  await page.getByLabel('Start time').selectOption({ label: '10 am' });
  await page.getByLabel('Length').selectOption({ label: '1 hour' });
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('That time is already taken');

  // 4. Book that slot for a student, then edit the booking
  await page.getByRole('button', { name: 'sessions' }).click();
  await page.getByRole('button', { name: 'New session' }).click();
  await page.getByLabel('Date and time').fill(`${saturday}T10:00`);
  await page.getByLabel('Name', { exact: true }).fill('Walk-in Student');
  await page.getByLabel('Email', { exact: true }).fill('walkin@example.com');
  await page.getByLabel('Goal').fill('Mix a track');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('row', { name: /Walk-in Student/ }).click();
  await page.getByLabel('Name', { exact: true }).fill('Walk-in Student (edited)');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('row', { name: /Walk-in Student \(edited\)/ })).toContainText(`${saturday}T10:00`);
  expect(await slotsOn(saturday)).toContainEqual(expect.objectContaining({ start: `${saturday}T10:00`, available: false }));

  // 5. Deleting the engineer (straight from the table) removes their shift and their About page bio
  await page.getByRole('button', { name: 'engineers' }).click();
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: `Delete ${ENGINEER}` }).click();
  await expect(page.getByRole('row', { name: new RegExp(ENGINEER) })).toHaveCount(0);
  expect((await slotsOn(saturday)).some((s) => s.manager === ENGINEER)).toBe(false);
  expect((await (await page.request.get('/api/engineers')).json()).some((e) => e.name === ENGINEER)).toBe(false);
});

test('admin edits the archive on its own page, and the Archive page shows it', async ({ page }) => {
  const STORY = `E2E Story ${Date.now()}`;
  const PLAYLIST = `E2E Playlist ${Date.now()}`;

  await unlock(page, '/admin/archive');
  await page.locator('#admin-pw').fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page.getByRole('button', { name: 'sessions' })).toHaveCount(0); // studio tabs stay on /admin
  await expect(page.getByLabel('Students can book up to')).toHaveCount(0);

  // 1. Add a news story
  await page.getByRole('button', { name: 'news' }).click();
  await page.getByRole('button', { name: 'New story' }).click();
  await page.getByLabel('Headline').fill(STORY);
  await page.getByLabel('Published in').fill('Colby Echo');
  await page.getByLabel('Author').fill('E2E Writer');
  await page.getByLabel('Date published').fill('2030-05-01');
  await page.getByLabel('Link to the story').fill('https://colbyecho.news/e2e');
  await page.getByLabel('Summary').fill('Written by the e2e test.');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('row', { name: new RegExp(STORY) })).toBeVisible();

  // 2. Add a playlist with only the Samply share link
  await page.getByRole('button', { name: 'playlists' }).click();
  await page.getByRole('button', { name: 'New playlist' }).click();
  await page.getByLabel('Title', { exact: true }).fill(PLAYLIST);
  await page.getByLabel('Samply link').fill('https://samply.app/p/e2eTest123?si=x');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('row', { name: new RegExp(PLAYLIST) })).toBeVisible();

  // 3. Both show on the public Archive page, newest first, with the playlist's player made from the share link
  await page.goto('/archive');
  await expect(page.locator('.news-item__title').first()).toHaveText(STORY);
  await expect(page.getByText('May 1, 2030')).toBeVisible();
  await expect(page.locator('.playlist__title').first()).toHaveText(PLAYLIST);
  await expect(page.getByTitle(`${PLAYLIST} playlist`)).toHaveAttribute('src', 'https://samply.app/embed/e2eTest123');

  // 4. Deleting them takes them off the Archive page
  await page.goto('/admin/archive');
  await page.getByRole('button', { name: 'news' }).click();
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: `Delete ${STORY}` }).click();
  await expect(page.getByRole('row', { name: new RegExp(STORY) })).toHaveCount(0);
  await page.getByRole('button', { name: 'playlists' }).click();
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: `Delete ${PLAYLIST}` }).click();
  await expect(page.getByRole('row', { name: new RegExp(PLAYLIST) })).toHaveCount(0);
  const { news, playlists } = await (await page.request.get('/api/archive')).json();
  expect(news.some((n) => n.title === STORY) || playlists.some((p) => p.title === PLAYLIST)).toBe(false);
});

test('the overview shows booked hours, who books the most, and site visits', async ({ page, baseURL }) => {
  const STUDENT = `E2E Regular ${Date.now()}`;
  const yesterday = format(addDays(new Date(), -1), 'yyyy-MM-dd');
  const admin = await adminRequest(baseURL);
  const res = await admin.post('/api/admin/sessions', {
    data: { start_time: `${yesterday}T03:00`, length: 3, name: STUDENT, email: `regular${Date.now()}@example.com`, to_accomplish: 'Mix' },
  });
  expect(res.ok()).toBeTruthy();
  const { id } = await res.json();

  await unlock(page, '/about'); // counts as a visit
  await page.goto('/admin');
  await page.locator('#admin-pw').fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: 'Enter' }).click();

  await expect(page.getByRole('row', { name: new RegExp(STUDENT) })).toContainText('3'); // the Overview is the first tab
  await expect(page.getByText('Booked hours', { exact: true })).toBeVisible();
  await expect(page.getByText('Site visits', { exact: true })).toBeVisible();
  await expect(page.getByText(/^\d+ page views$/)).not.toHaveText('0 page views');
  await expect(page.locator('.ov').getByText('About', { exact: true })).toBeVisible(); // in "Page views by page"

  // a range without the booking leaves it out
  await page.getByLabel('From', { exact: true }).fill('2020-01-01');
  await page.getByLabel('To', { exact: true }).fill('2020-01-31');
  await expect(page.getByRole('row', { name: new RegExp(STUDENT) })).toHaveCount(0);

  await admin.delete(`/api/admin/sessions/${id}`);
  await admin.dispose();
});

test('an unknown address shows the 404 page, with a way back home', async ({ page }) => {
  await unlock(page, '/no-such-page');
  await expect(page.getByRole('heading', { name: 'Wrong track' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to home' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'Wrong track' })).toHaveCount(0);
});

/** An API client that's past the site gate and signed in as admin */
async function adminRequest(baseURL) {
  const ctx = await request.newContext({ baseURL });
  await ctx.post('/api/unlock', { data: { password: SITE_PASSWORD } });
  await ctx.post('/api/admin/auth/login', { data: { password: ADMIN_PASSWORD } });
  return ctx;
}

/** Opens a page and gets past the site password gate */
async function unlock(page, path) {
  await page.goto(path);
  await page.getByLabel('Password').fill(SITE_PASSWORD);
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page.getByLabel('Password')).toBeHidden();
}

/** Walks the enabled days in the calendar (this month, then next) and returns the first with an open slot */
async function findBookableDay(page) {
  for (let month = 0; month < 2; month++) {
    const buttons = page.locator('.rdp-day_button:not([disabled])');
    for (const button of await buttons.all()) {
      const label = await button.getAttribute('aria-label');
      if (label.startsWith('Today')) continue; // today's slots may already be in the past
      const date = new Date(label.replace(/(\d+)(st|nd|rd|th)/, '$1'));
      const res = await page.request.get(`/api/availability?date=${format(date, 'yyyy-MM-dd')}`);
      if ((await res.json()).some((s) => s.available)) return { button, date };
    }
    const next = page.getByRole('button', { name: 'Go to the Next Month' });
    if (await next.isDisabled()) return null;
    await next.click();
  }
  return null;
}
