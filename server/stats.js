import db, { getLastDay } from './db.js';

/** Today in the studio's timezone, YYYY-MM-DD (the server clock is UTC) */
export const todayAtStudio = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/New_York' });

/** Every date from `from` to `to` (YYYY-MM-DD, inclusive), as UTC dates so no timezone shifts a day */
function* days(from, to) {
  for (const d = new Date(`${from}T00:00Z`); d <= new Date(`${to}T00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
    yield new Date(d);
  }
}

/** The Monday on or before a date, YYYY-MM-DD */
const mondayOf = (d) => {
  const m = new Date(d);
  m.setUTCDate(m.getUTCDate() - ((m.getUTCDay() + 6) % 7));
  return m.toISOString().slice(0, 10);
};

/**
 * The admin overview for sessions between two dates (inclusive): how much the studio is used,
 * by whom, when, and how many people visit the site.
 */
export function overview(from, to) {
  const range = { from, to };
  const inRange = 'substr(start_time, 1, 10) BETWEEN @from AND @to';

  const totals = db.prepare(`
    SELECT COUNT(*) AS sessions, COALESCE(SUM(length), 0) AS hours, COUNT(DISTINCT lower(email)) AS students
    FROM bookings WHERE ${inRange}`).get(range);

  const students = db.prepare(`
    SELECT lower(email) AS email, MAX(name) AS name, COUNT(*) AS sessions, SUM(length) AS hours
    FROM bookings WHERE ${inRange}
    GROUP BY lower(email) ORDER BY hours DESC, sessions DESC, name`).all(range);

  // hours on offer: the current weekly shifts, on every day of the range up to the booking cutoff
  const weekdayHours = Array(7).fill(0);
  for (const s of db.prepare('SELECT day, length FROM shifts').all()) weekdayHours[s.day] += s.length;
  const lastDay = getLastDay();
  let offeredHours = 0;
  for (const d of days(from, lastDay && lastDay < to ? lastDay : to)) offeredHours += weekdayHours[d.getUTCDay()];

  const byWeekday = Array.from({ length: 7 }, (_, day) => ({ day, hours: 0, sessions: 0 }));
  for (const r of db.prepare(`
    SELECT CAST(strftime('%w', substr(start_time, 1, 10)) AS INTEGER) AS day, SUM(length) AS hours, COUNT(*) AS sessions
    FROM bookings WHERE ${inRange} GROUP BY day`).all(range)) Object.assign(byWeekday[r.day], r);

  // one row per week (Monday) in the range, including empty weeks
  const weeks = new Map();
  for (const d of days(from, to)) {
    const week = mondayOf(d);
    if (!weeks.has(week)) weeks.set(week, { week, hours: 0, sessions: 0, visits: 0 });
  }
  for (const r of db.prepare(`
    SELECT substr(start_time, 1, 10) AS date, length FROM bookings WHERE ${inRange}`).all(range)) {
    const w = weeks.get(mondayOf(new Date(`${r.date}T00:00Z`)));
    w.hours += r.length;
    w.sessions += 1;
  }
  for (const r of db.prepare('SELECT day, visits FROM traffic WHERE day BETWEEN @from AND @to').all(range)) {
    weeks.get(mondayOf(new Date(`${r.day}T00:00Z`))).visits += r.visits;
  }

  const nowAtStudio = new Date().toLocaleString('sv-SE', { timeZone: 'America/New_York' }).replace(' ', 'T').slice(0, 16);

  return {
    from,
    to,
    totals: {
      ...totals,
      returning: students.filter((s) => s.sessions > 1).length,
      offeredHours,
    },
    upcoming: db.prepare(`SELECT COUNT(*) AS sessions, COALESCE(SUM(length), 0) AS hours
                          FROM bookings WHERE start_time >= ?`).get(nowAtStudio),
    topStudents: students.slice(0, 10),
    byMajor: db.prepare(`
      SELECT music_major AS major, COUNT(DISTINCT lower(email)) AS students, SUM(length) AS hours
      FROM bookings WHERE ${inRange} GROUP BY music_major ORDER BY hours DESC`).all(range),
    byWeekday,
    byWeek: [...weeks.values()],
    traffic: {
      ...db.prepare(`SELECT COALESCE(SUM(views), 0) AS views, COALESCE(SUM(visits), 0) AS visits
                     FROM traffic WHERE day BETWEEN @from AND @to`).get(range),
      byPage: db.prepare(`SELECT path, SUM(views) AS views FROM traffic WHERE day BETWEEN @from AND @to
                          GROUP BY path ORDER BY views DESC`).all(range),
    },
  };
}
