import express from 'express';
import db from '../db.js'; // your better-sqlite3 instance
import { requireAdmin } from '../middleware/adminAuth.js';
import { cleanBooking } from './bookings.js';
import { overview, todayAtStudio } from '../stats.js';

const clip = (s, max) => String(s ?? '').trim().slice(0, max);
/** A whole number in [min, max] from a number or numeric string, else null (blank and null are not 0) */
const int = (v, min, max) => {
  const n = typeof v === 'number' || (typeof v === 'string' && v.trim()) ? Number(v) : NaN;
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};

const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);
/** Only https links: these end up in href and iframe src on the public Archive page */
const isHttps = (s) => URL.canParse(s) && new URL(s).protocol === 'https:';
/** A Samply share link (samply.app/p/ID) has no player; the embeddable one is samply.app/embed/ID */
const samplyEmbed = (url) => url.replace(/^https:\/\/samply\.app\/p\/([\w-]+).*$/, 'https://samply.app/embed/$1');

/**
 * Tabs shown on the admin page -> real table, how the list is read, and how a create/edit is checked.
 * Only these tables can be reached; table and column names can't be SQL parameters,
 * so this allowlist (and the fixed column names clean() returns) is what keeps the queries safe.
 * clean(body) returns { row } (column -> value) or { error }.
 */
const TYPES = {
  sessions: {
    table: 'bookings',
    list: 'SELECT * FROM bookings ORDER BY start_time DESC',
    // staff may book any time, even off the schedule or in the past (e.g. logging a walk-in)
    clean: (b) => {
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(b.start_time ?? '')) return { error: 'Pick a date and time' };
      const { row, error } = cleanBooking({
        name: b.name, email: b.email, musicMajor: b.music_major, toAccomplish: b.to_accomplish,
        equipment: b.equipment, referenceTracks: b.reference_tracks,
      });
      if (error) return { error };
      // hours: as picked, else the shift's length at that weekday and hour, else 1 (a walk-in off the schedule)
      const shift = db.prepare('SELECT length FROM shifts WHERE day = ? AND start_hour = ?')
        .get(new Date(`${b.start_time.slice(0, 10)}T12:00`).getDay(), Number(b.start_time.slice(11, 13)));
      const length = int(b.length, 1, 24) ?? shift?.length ?? 1;
      return { row: { start_time: b.start_time, ...row, length } };
    },
  },
  engineers: {
    table: 'engineers',
    list: 'SELECT * FROM engineers ORDER BY id', // id order = About page order
    clean: (b) => {
      const row = { name: clip(b.name, 100), email: clip(b.email, 200), year: clip(b.year, 4), bio: clip(b.bio, 3000) };
      if (!row.name) return { error: 'Please enter a name' };
      if (!/^\S+@\S+\.\S+$/.test(row.email)) return { error: 'Please enter a valid email' };
      return { row };
    },
  },
  shifts: {
    table: 'shifts',
    list: `SELECT s.id, e.name AS engineer, substr('SunMonTueWedThuFriSat', s.day * 3 + 1, 3) AS weekday,
                  s.start_hour, s.length, s.engineer_id, s.day
           FROM shifts s JOIN engineers e ON e.id = s.engineer_id
           ORDER BY s.day, s.start_hour`,
    clean: (b) => {
      const row = {
        engineer_id: int(b.engineer_id, 1, Number.MAX_SAFE_INTEGER),
        day: int(b.day, 0, 6),
        start_hour: int(b.start_hour, 0, 23),
        length: int(b.length, 1, 24),
      };
      if (!row.engineer_id) return { error: 'Pick an engineer' };
      if (row.day === null) return { error: 'Pick a day' };
      if (row.start_hour === null) return { error: 'Start hour must be 0–23' };
      if (row.length === null || row.start_hour + row.length > 24) return { error: 'Shift must end by midnight' };
      return { row };
    },
  },
  news: {
    table: 'news',
    list: 'SELECT * FROM news ORDER BY date DESC, id DESC', // same order as the Archive page
    clean: (b) => {
      const row = {
        title: clip(b.title, 300), source: clip(b.source, 100), author: clip(b.author, 100),
        date: clip(b.date, 10), link: clip(b.link, 1000), summary: clip(b.summary, 5000),
      };
      if (!row.title) return { error: 'Please enter a title' };
      if (!row.source) return { error: 'Please enter where it was published' };
      if (!row.author) return { error: 'Please enter the author' };
      if (!isDate(row.date)) return { error: 'Pick a date' };
      if (!isHttps(row.link)) return { error: 'The link must start with https://' };
      if (!row.summary) return { error: 'Please enter a summary' };
      return { row };
    },
  },
  playlists: {
    table: 'playlists',
    list: 'SELECT * FROM playlists ORDER BY id DESC', // newest first, as on the Archive page
    clean: (b) => {
      const link = clip(b.link, 1000);
      // the player link is optional: for Samply it comes from the share link
      const row = { title: clip(b.title, 200), embed: samplyEmbed(clip(b.embed, 1000) || link), link };
      if (!row.title) return { error: 'Please enter a title' };
      if (!isHttps(row.link)) return { error: 'The link must start with https://' };
      if (!isHttps(row.embed)) return { error: 'The player link must start with https://' };
      return { row };
    },
  },
};

const router = express.Router();
router.use(requireAdmin); // every route below needs an admin session

const typeFor = (req, res) => {
  const type = TYPES[req.params.type];
  if (!type) res.status(404).json({ error: 'Unknown type' });
  return type;
};

/** Turns a failed write into a message staff can act on */
const writeError = (res, e) => {
  if (e.code === 'SQLITE_CONSTRAINT_UNIQUE')
    return res.status(409).json({ error: 'That time is already taken' });
  if (e.code === 'SQLITE_CONSTRAINT_FOREIGNKEY')
    return res.status(400).json({ error: 'That engineer no longer exists' });
  console.error(e);
  res.status(500).json({ error: 'Server error' });
};

router.get('/types', (req, res) => res.json(Object.keys(TYPES)));

/** PUT /api/admin/last-day { lastDay: "YYYY-MM-DD" } sets the last date students can book */
router.put('/last-day', (req, res) => {
  const { lastDay } = req.body ?? {};
  if (!isDate(lastDay ?? '')) return res.status(400).json({ error: 'Pick a date' });
  db.prepare(`INSERT INTO settings (key, value) VALUES ('last_day', ?)
              ON CONFLICT (key) DO UPDATE SET value = excluded.value`).run(lastDay);
  res.json({ lastDay });
});

/** GET /api/admin/stats?from=YYYY-MM-DD&to=YYYY-MM-DD: the overview tab (defaults to the last 120 days) */
router.get('/stats', (req, res) => {
  const to = req.query.to ?? todayAtStudio();
  const from = req.query.from ?? new Date(Date.parse(`${to}T00:00Z`) - 119 * 864e5).toISOString().slice(0, 10);
  if (!isDate(from) || !isDate(to) || Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to))) {
    return res.status(400).json({ error: 'Pick a start and end date' });
  }
  const span = (Date.parse(to) - Date.parse(from)) / 864e5;
  if (span < 0) return res.status(400).json({ error: 'The start date must be before the end date' });
  if (span > 1100) return res.status(400).json({ error: 'Pick at most three years' });
  res.json(overview(from, to));
});

router.get('/:type', (req, res) => {
  const type = typeFor(req, res);
  if (!type) return;
  res.json(db.prepare(type.list).all());
});

router.get('/:type/:id', (req, res) => {
  const type = typeFor(req, res);
  if (!type) return;
  const row = db.prepare(`SELECT * FROM ${type.table} WHERE id = ?`).get(req.params.id);
  row ? res.json(row) : res.status(404).json({ error: 'Not found' });
});

router.post('/:type', (req, res) => {
  const type = typeFor(req, res);
  if (!type) return;
  const { row, error } = type.clean(req.body ?? {});
  if (error) return res.status(400).json({ error });
  const cols = Object.keys(row);
  try {
    const { lastInsertRowid } = db
      .prepare(`INSERT INTO ${type.table} (${cols}) VALUES (${cols.map(() => '?')})`)
      .run(...Object.values(row));
    res.status(201).json({ id: lastInsertRowid });
  } catch (e) {
    writeError(res, e);
  }
});

router.put('/:type/:id', (req, res) => {
  const type = typeFor(req, res);
  if (!type) return;
  const { row, error } = type.clean(req.body ?? {});
  if (error) return res.status(400).json({ error });
  try {
    const { changes } = db
      .prepare(`UPDATE ${type.table} SET ${Object.keys(row).map((c) => `${c} = ?`)} WHERE id = ?`)
      .run(...Object.values(row), req.params.id);
    changes ? res.json({ ok: true }) : res.status(404).json({ error: 'Not found' });
  } catch (e) {
    writeError(res, e);
  }
});

router.delete('/:type/:id', (req, res) => {
  const type = typeFor(req, res);
  if (!type) return;
  const { changes } = db.prepare(`DELETE FROM ${type.table} WHERE id = ?`).run(req.params.id);
  changes ? res.json({ ok: true }) : res.status(404).json({ error: 'Not found' });
});

export default router;
